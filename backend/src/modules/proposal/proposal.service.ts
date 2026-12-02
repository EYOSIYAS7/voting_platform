import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import { Repository, DataSource, In, IsNull, MoreThan } from 'typeorm';
import { keccak256, toBytes } from 'viem';

import {
  BallotFormat,
  Election,
  ElectionKind,
  ElectionStatus,
  ElectionType,
} from '../election/entities/election.entity.js';
import { ElectionVoter } from '../election/entities/election-voter.entity.js';
import { ElectionService, ELECTION_ENDED_EVENT } from '../election/election.service.js';
import { PatchElectionStatusDto } from '../election/dto/election.dto.js';
import { BlockchainService } from '../voting/blockchain.service.js';

import { OptionSystemKey, ProposalOption } from './entities/proposal-option.entity.js';
import {
  CastProposalVoteDto,
  CreateProposalDto,
  ProposalOptionInputDto,
  UpdateProposalDto,
} from './dto/proposal.dto.js';
import { computeOutcome, OutcomeResult } from './proposal-outcome.js';
import {
  buildProposalDocument,
  hashProposalDocument,
  parseManifest,
  OnChainManifest,
} from './proposal-manifest.js';

export const PROPOSAL_VOTE_PARTIAL_EVENT = 'proposal.vote.partial';

/** A vote whose txs are still in flight blocks finalization for at most this long. */
const IN_FLIGHT_GRACE_MS = 5 * 60 * 1000;

const YES_NO_ABSTAIN_OPTIONS: { label: string; systemKey: OptionSystemKey }[] = [
  { label: 'Yes', systemKey: OptionSystemKey.YES },
  { label: 'No', systemKey: OptionSystemKey.NO },
  { label: 'Abstain', systemKey: OptionSystemKey.ABSTAIN },
];

interface ChainTally {
  manifest: OnChainManifest | null;
  onChainDescription: string;
  slotVotes: Map<number, { votes: number; name: string }>;
  turnout: number;
  turnoutSource: 'chain' | 'database';
  totalSelections: number;
}

/**
 * Decision voting ("voting on things"): project decisions, procurement,
 * budgets, policies.
 *
 * A proposal is an Election row with kind = PROPOSAL, so eligibility rules,
 * the non-destructive voter roll, the 10s lifecycle scheduler and the on-chain
 * relay are all shared with people elections. Options are published as
 * VotingPlatform candidate slots. See docs/adr/0004.
 */
@Injectable()
export class ProposalService {
  private readonly logger = new Logger(ProposalService.name);

  constructor(
    @InjectRepository(Election)
    private readonly electionRepo: Repository<Election>,

    @InjectRepository(ProposalOption)
    private readonly optionRepo: Repository<ProposalOption>,

    @InjectRepository(ElectionVoter)
    private readonly voterRepo: Repository<ElectionVoter>,

    private readonly electionService: ElectionService,
    private readonly blockchain: BlockchainService,
    private readonly dataSource: DataSource,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  /* ─────────────────────────────── CRUD ─────────────────────────────── */

  async create(dto: CreateProposalDto, createdByEmployeeId: string) {
    this.assertDates(dto.startDate, dto.endDate);
    const options = this.resolveOptions(dto.ballotFormat, dto.options, dto.maxSelections);

    const id = await this.dataSource.transaction(async (manager) => {
      const election = manager.create(Election, {
        kind: ElectionKind.PROPOSAL,
        title: dto.title,
        description: dto.description ?? null,
        body: dto.body,
        organizationId: dto.organizationId,
        proposalCategory: dto.category,
        ballotFormat: dto.ballotFormat,
        maxSelections: dto.ballotFormat === BallotFormat.MULTI_SELECT ? dto.maxSelections! : null,
        attachments: dto.attachments ?? [],
        quorumPercent: dto.quorumPercent,
        thresholdPercent: dto.thresholdPercent,
        startDate: new Date(dto.startDate),
        endDate: new Date(dto.endDate),
        electionType: ElectionType.GENERAL,
        status: ElectionStatus.DRAFT,
        createdByEmployeeId,
      });
      const saved = await manager.save(election);
      await manager.save(
        options.map((o, position) =>
          manager.create(ProposalOption, { ...o, electionId: saved.id, position }),
        ),
      );
      return saved.id;
    });

    for (const rule of dto.eligibilityRules ?? []) {
      await this.electionService.addRule(id, rule);
    }

    return this.findOne(id);
  }

  async update(id: string, dto: UpdateProposalDto) {
    const election = await this.requireProposal(id);
    if (election.status !== ElectionStatus.DRAFT) {
      throw new BadRequestException(
        'Only DRAFT proposals can be edited — the document is frozen once published on-chain.',
      );
    }

    this.assertDates(
      dto.startDate ?? election.startDate.toISOString(),
      dto.endDate ?? election.endDate.toISOString(),
    );

    const format = dto.ballotFormat ?? election.ballotFormat!;
    const maxSelections = dto.maxSelections ?? election.maxSelections ?? undefined;
    const formatChanged = dto.ballotFormat !== undefined && dto.ballotFormat !== election.ballotFormat;

    await this.dataSource.transaction(async (manager) => {
      if (dto.options !== undefined || formatChanged) {
        const inputs =
          dto.options ??
          (await manager.find(ProposalOption, { where: { electionId: id }, order: { position: 'ASC' } }))
            .filter((o) => !o.systemKey)
            .map((o) => ({ label: o.label, description: o.description ?? undefined }));
        const options = this.resolveOptions(format, inputs, maxSelections);
        await manager.delete(ProposalOption, { electionId: id });
        await manager.save(
          options.map((o, position) => manager.create(ProposalOption, { ...o, electionId: id, position })),
        );
      } else if (format === BallotFormat.MULTI_SELECT) {
        const count = await manager.count(ProposalOption, { where: { electionId: id } });
        this.assertMaxSelections(maxSelections, count);
      }

      await manager.update(Election, { id }, {
        ...(dto.title !== undefined && { title: dto.title }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.body !== undefined && { body: dto.body }),
        ...(dto.category !== undefined && { proposalCategory: dto.category }),
        ...(dto.attachments !== undefined && { attachments: dto.attachments }),
        ...(dto.quorumPercent !== undefined && { quorumPercent: dto.quorumPercent }),
        ...(dto.thresholdPercent !== undefined && { thresholdPercent: dto.thresholdPercent }),
        ...(dto.startDate !== undefined && { startDate: new Date(dto.startDate) }),
        ...(dto.endDate !== undefined && { endDate: new Date(dto.endDate) }),
        ballotFormat: format,
        maxSelections: format === BallotFormat.MULTI_SELECT ? maxSelections! : null,
      });
    });

    return this.findOne(id);
  }

  async patchStatus(id: string, dto: PatchElectionStatusDto) {
    await this.requireProposal(id);
    await this.electionService.patchStatus(id, dto);
    return this.findOne(id);
  }

  findAll(organizationId?: string, status?: ElectionStatus) {
    return this.electionService.findAll(organizationId, status, ElectionKind.PROPOSAL);
  }

  findMine(employeeId: string) {
    return this.electionService.getMyElections(employeeId, ElectionKind.PROPOSAL);
  }

  findCreatedByMe(employeeId: string) {
    return this.electionService.getElectionsCreatedByMe(employeeId, ElectionKind.PROPOSAL);
  }

  async findOne(id: string) {
    let election = await this.requireProposal(id);
    if (election.status === ElectionStatus.ENDED && !election.outcome) {
      await this.finalizeOutcome(id).catch(() => {});
      election = await this.requireProposal(id);
    }
    const [options, eligibilityRules] = await Promise.all([
      this.getOptions(id),
      this.electionService.getRules(id),
    ]);
    return { ...election, options, eligibilityRules };
  }

  /* ─────────────────────────────── VOTING ───────────────────────────── */

  /**
   * Relays a ballot on-chain. One vote() tx per selected option, all sharing
   * voterRef = keccak256(employeeId). The DB records only that the employee
   * voted (+ tx hashes) — never which options they chose.
   */
  async castVote(id: string, dto: CastProposalVoteDto, employeeId: string) {
    const election = await this.requireProposal(id);

    if (election.status !== ElectionStatus.ACTIVE) {
      throw new BadRequestException(`Voting is only open while the proposal is ACTIVE. Current: ${election.status}`);
    }
    if (!election.onChainElectionId) {
      throw new BadRequestException('This proposal has not been published on-chain yet.');
    }
    const now = new Date();
    if (now < election.startDate) throw new BadRequestException('Voting has not started yet.');
    if (now > election.endDate) throw new BadRequestException('Voting has already ended.');

    const options = await this.optionRepo.find({ where: { electionId: id, id: In(dto.optionIds) } });
    if (options.length !== dto.optionIds.length) {
      throw new BadRequestException('One or more selected options do not belong to this proposal.');
    }
    if (election.ballotFormat === BallotFormat.MULTI_SELECT) {
      if (options.length > (election.maxSelections ?? 1)) {
        throw new BadRequestException(`You may select at most ${election.maxSelections} option(s).`);
      }
    } else if (options.length !== 1) {
      throw new BadRequestException('Select exactly one option.');
    }
    if (options.some((o) => o.onChainSlotId === null)) {
      throw new BadRequestException('Some options are not yet published on-chain. Try again shortly.');
    }

    const voterRow = await this.voterRepo.findOne({ where: { electionId: id, employeeId } });
    if (!voterRow || !voterRow.isEligible) {
      throw new ForbiddenException('You are not eligible to vote on this proposal.');
    }

    // Atomically claim the ballot so concurrent requests can't double-vote.
    const votedAt = new Date();
    const claim = await this.voterRepo.update(
      { id: voterRow.id, hasVoted: false },
      { hasVoted: true, votedAt },
    );
    if (!claim.affected) {
      throw new ConflictException('You have already voted on this proposal.');
    }
    const releaseClaim = () =>
      this.voterRepo.update({ id: voterRow.id, txHash: IsNull() }, { hasVoted: false, votedAt: null });

    const voterRef = keccak256(toBytes(employeeId)) as `0x${string}`;

    let result: Awaited<ReturnType<BlockchainService['castMultiVoteOnChain']>>;
    try {
      result = await this.blockchain.castMultiVoteOnChain({
        onChainElectionId: BigInt(election.onChainElectionId),
        onChainSlotIds: options.map((o) => BigInt(o.onChainSlotId!)),
        voterRef,
      });
    } catch (err: any) {
      // Simulation failed → nothing was sent; the voter may retry.
      await releaseClaim();
      throw new BadRequestException(`Vote rejected by the contract: ${err?.shortMessage ?? err?.message}`);
    }

    if (result.submitted.length === 0) {
      await releaseClaim();
      throw new InternalServerErrorException(`Vote could not be submitted: ${result.error}`);
    }

    await this.voterRepo.update(
      { id: voterRow.id },
      { txHash: result.submitted[0], txHashes: result.submitted },
    );

    if (!result.allSucceeded) {
      // Part of the ballot is on-chain and must not be re-sent. Keep hasVoted
      // and flag for an administrator. No option IDs in the payload.
      this.logger.error(
        `Partial ballot for proposal ${id}: ${result.submitted.length}/${options.length} txs submitted — ${result.error}`,
      );
      this.eventEmitter.emit(PROPOSAL_VOTE_PARTIAL_EVENT, {
        electionId: id,
        voterRowId: voterRow.id,
        submitted: result.submitted.length,
        expected: options.length,
      });
    }

    this.logger.log(`Proposal ballot cast in ${id} → ${result.submitted.join(', ')}`);
    return {
      txHashes: result.submitted,
      votedAt,
      complete: result.allSucceeded,
    };
  }

  /* ─────────────────────────── RESULTS & OUTCOME ────────────────────── */

  async getResults(id: string) {
    let election = await this.requireProposal(id);
    if (!election.onChainElectionId) {
      throw new BadRequestException('This proposal has not been published on-chain yet.');
    }
    if (election.status === ElectionStatus.ENDED && !election.outcome) {
      await this.finalizeOutcome(id).catch(() => {});
      election = await this.requireProposal(id);
    }

    const options = await this.getOptions(id);
    const tally = await this.tallyFromChain(election);
    const outcome = this.evaluate(election, options, tally);

    return {
      proposalId: id,
      onChainElectionId: election.onChainElectionId,
      title: election.title,
      status: election.status,
      ballotFormat: election.ballotFormat,
      quorumPercent: tally.manifest?.q ?? election.quorumPercent,
      thresholdPercent: tally.manifest?.t ?? election.thresholdPercent,
      maxSelections: tally.manifest?.max ?? election.maxSelections,
      turnout: tally.turnout,
      turnoutSource: tally.turnoutSource,
      eligibleCount: outcome.eligibleCount,
      totalSelections: tally.totalSelections,
      options: options.map((o) => {
        const votes = o.onChainSlotId !== null ? (tally.slotVotes.get(o.onChainSlotId)?.votes ?? 0) : 0;
        return {
          optionId: o.id,
          label: o.label,
          description: o.description,
          systemKey: o.systemKey,
          onChainSlotId: o.onChainSlotId,
          votes,
          percentOfVoters: tally.turnout > 0 ? Math.round((votes / tally.turnout) * 10000) / 100 : 0,
        };
      }),
      // While ACTIVE the outcome is provisional; once ENDED it is final.
      outcome: { ...outcome, final: election.status === ElectionStatus.ENDED },
    };
  }

  /**
   * Computes and caches the official outcome. Idempotent. Skips (to be retried
   * lazily on the next read) if any ballot is still in flight, so the tally
   * can't miss a vote that was accepted just before close.
   */
  async finalizeOutcome(id: string): Promise<void> {
    const election = await this.requireProposal(id);
    if (election.status !== ElectionStatus.ENDED || election.outcome || !election.onChainElectionId) return;

    const inFlight = await this.voterRepo.count({
      where: {
        electionId: id,
        hasVoted: true,
        txHash: IsNull(),
        votedAt: MoreThan(new Date(Date.now() - IN_FLIGHT_GRACE_MS)),
      },
    });
    if (inFlight > 0) {
      this.logger.warn(`Deferring outcome for proposal ${id}: ${inFlight} ballot(s) in flight`);
      return;
    }

    const options = await this.getOptions(id);
    const tally = await this.tallyFromChain(election);
    const result = this.evaluate(election, options, tally);

    await this.electionRepo.update(
      { id, outcome: IsNull() },
      {
        outcome: result.outcome,
        outcomeComputedAt: new Date(),
        outcomeDetails: {
          turnout: result.turnout,
          eligibleCount: result.eligibleCount,
          turnoutPercent: result.turnoutPercent,
          quorumMet: result.quorumMet,
          winningOptionIds: result.winningOptionIds,
          tiedOptionIds: result.tiedOptionIds,
          reason: result.reason,
          turnoutSource: tally.turnoutSource,
        },
      },
    );
    this.logger.log(`Proposal ${id} finalized: ${result.outcome} — ${result.reason}`);
  }

  @OnEvent(ELECTION_ENDED_EVENT, { async: true })
  async onElectionEnded(payload: { electionId: string; kind: ElectionKind }) {
    if (payload.kind !== ElectionKind.PROPOSAL) return;
    await this.finalizeOutcome(payload.electionId).catch((err: any) =>
      this.logger.error(`Finalizing proposal ${payload.electionId} failed (will retry on read): ${err.message}`),
    );
  }

  /* ───────────────────────────── VERIFICATION ───────────────────────── */

  /**
   * Independent integrity check: re-hashes the stored proposal document and
   * compares it with the hash anchored on-chain, checks every option against
   * its on-chain slot, and cross-checks turnout chain vs. database.
   */
  async verify(id: string, employeeId?: string) {
    const election = await this.requireProposal(id);
    const options = await this.getOptions(id);
    const computedHash = hashProposalDocument(buildProposalDocument(election, options));

    if (!election.onChainElectionId) {
      return {
        published: false,
        documentHash: { computed: computedHash, onChain: null, matches: null },
      };
    }

    const tally = await this.tallyFromChain(election);
    const dbTurnout = await this.voterRepo.count({ where: { electionId: id, hasVoted: true } });
    const onChainHash = tally.manifest?.doc ?? null;

    const optionChecks = options.map((o) => {
      const slot = o.onChainSlotId !== null ? tally.slotVotes.get(o.onChainSlotId) : undefined;
      return {
        optionId: o.id,
        label: o.label,
        onChainSlotId: o.onChainSlotId,
        onChainName: slot?.name ?? null,
        matches: !!slot && slot.name === o.label,
      };
    });

    const rulesMatch =
      !!tally.manifest &&
      tally.manifest.fmt === election.ballotFormat &&
      tally.manifest.q === election.quorumPercent &&
      tally.manifest.t === election.thresholdPercent &&
      tally.manifest.elig === election.eligibleCountAtPublish;

    let myBallot: { voted: boolean; txHashes: string[]; votedAt: Date | null } | undefined;
    if (employeeId) {
      const row = await this.voterRepo.findOne({ where: { electionId: id, employeeId } });
      myBallot = {
        voted: row?.hasVoted ?? false,
        txHashes: row?.txHashes ?? (row?.txHash ? [row.txHash] : []),
        votedAt: row?.votedAt ?? null,
      };
    }

    return {
      published: true,
      onChainElectionId: election.onChainElectionId,
      onChainPublishBlock: election.onChainPublishBlock,
      onChainManifest: tally.manifest,
      onChainDescriptionRaw: tally.onChainDescription,
      documentHash: {
        computed: computedHash,
        onChain: onChainHash,
        recordedAtPublish: election.documentHash,
        matches: onChainHash === computedHash,
      },
      rulesMatchDatabase: rulesMatch,
      options: optionChecks,
      allOptionsMatch: optionChecks.every((o) => o.matches),
      turnout: {
        chain: tally.turnoutSource === 'chain' ? tally.turnout : null,
        database: dbTurnout,
        matches: tally.turnoutSource === 'chain' ? tally.turnout === dbTurnout : null,
      },
      myBallot,
    };
  }

  /* ─────────────────────────────── HELPERS ──────────────────────────── */

  private async tallyFromChain(election: Election): Promise<ChainTally> {
    const onChainId = BigInt(election.onChainElectionId!);

    const [onChainElection, onChainResults] = await Promise.all([
      this.blockchain.getElectionOnChain(onChainId) as Promise<{ description: string }>,
      this.blockchain.getResultsOnChain(onChainId) as Promise<
        readonly { id: bigint; name: string; voteCount: bigint }[]
      >,
    ]);

    const slotVotes = new Map<number, { votes: number; name: string }>();
    let totalSelections = 0;
    for (const c of onChainResults) {
      const votes = Number(c.voteCount);
      slotVotes.set(Number(c.id), { votes, name: c.name });
      totalSelections += votes;
    }

    let turnout: number;
    let turnoutSource: 'chain' | 'database';
    try {
      const logs = await this.blockchain.getVoteCastLogs(
        onChainId,
        BigInt(election.onChainPublishBlock ?? 0),
      );
      turnout = new Set(logs.map((l) => l.voterRef)).size;
      turnoutSource = 'chain';
    } catch (err: any) {
      // Some public RPCs cap getLogs ranges; fall back to the DB roll.
      this.logger.warn(`VoteCast log scan failed for ${election.id}, using DB turnout: ${err.message}`);
      turnout = await this.voterRepo.count({ where: { electionId: election.id, hasVoted: true } });
      turnoutSource = 'database';
    }

    return {
      manifest: parseManifest(onChainElection.description),
      onChainDescription: onChainElection.description,
      slotVotes,
      turnout,
      turnoutSource,
      totalSelections,
    };
  }

  /** Rules come from the on-chain manifest when available, not the (mutable) DB. */
  private evaluate(election: Election, options: ProposalOption[], tally: ChainTally): OutcomeResult {
    const m = tally.manifest;
    return computeOutcome({
      format: (m?.fmt as BallotFormat) ?? election.ballotFormat!,
      quorumPercent: m?.q ?? election.quorumPercent ?? 0,
      thresholdPercent: m?.t ?? election.thresholdPercent ?? 50,
      maxSelections: m?.max ?? election.maxSelections ?? 1,
      eligibleCount: m?.elig ?? election.eligibleCountAtPublish ?? 0,
      turnout: tally.turnout,
      options: options.map((o) => ({
        optionId: o.id,
        label: o.label,
        systemKey: o.systemKey,
        votes: o.onChainSlotId !== null ? (tally.slotVotes.get(o.onChainSlotId)?.votes ?? 0) : 0,
      })),
    });
  }

  private getOptions(electionId: string) {
    return this.optionRepo.find({ where: { electionId }, order: { position: 'ASC' } });
  }

  private async requireProposal(id: string): Promise<Election> {
    const election = await this.electionRepo.findOne({ where: { id, kind: ElectionKind.PROPOSAL } });
    if (!election) throw new NotFoundException(`Proposal ${id} not found`);
    return election;
  }

  private assertDates(start: string, end: string) {
    if (new Date(start) >= new Date(end)) {
      throw new BadRequestException('startDate must be before endDate');
    }
  }

  private assertMaxSelections(maxSelections: number | undefined, optionCount: number) {
    if (!maxSelections || maxSelections < 1 || maxSelections > optionCount) {
      throw new BadRequestException(`maxSelections must be between 1 and the number of options (${optionCount}).`);
    }
  }

  private resolveOptions(
    format: BallotFormat,
    inputs: ProposalOptionInputDto[] | undefined,
    maxSelections: number | undefined,
  ): { label: string; description: string | null; systemKey: OptionSystemKey | null }[] {
    if (format === BallotFormat.YES_NO_ABSTAIN) {
      return YES_NO_ABSTAIN_OPTIONS.map((o) => ({ ...o, description: null }));
    }

    const options = (inputs ?? []).map((o) => ({
      label: o.label.trim(),
      description: o.description?.trim() || null,
      systemKey: null,
    }));
    if (options.length < 2) {
      throw new BadRequestException('Provide at least 2 options.');
    }
    const labels = new Set(options.map((o) => o.label.toLowerCase()));
    if (labels.size !== options.length || labels.has('')) {
      throw new BadRequestException('Option labels must be non-empty and unique.');
    }
    if (format === BallotFormat.MULTI_SELECT) {
      this.assertMaxSelections(maxSelections, options.length);
    }
    return options;
  }
}
