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
import { Repository, DataSource } from 'typeorm';
import { keccak256, toBytes } from 'viem';

import {
  Election,
  ElectionKind,
  ElectionStatus,
} from '../election/entities/election.entity.js';
import { ProposalOption } from '../proposal/entities/proposal-option.entity.js';
import {
  buildOnChainManifest,
  buildProposalDocument,
  hashProposalDocument,
  serializeManifest,
} from '../proposal/proposal-manifest.js';
import { ElectionVoter } from '../election/entities/election-voter.entity.js';
import {
  Candidate,
  CandidateStatus,
} from '../candidate/entities/candidate.entity.js';

import { BlockchainService } from './blockchain.service.js';
import { CastVoteDto, PublishElectionDto } from './dto/voting.dto.js';

@Injectable()
export class VotingService {
  private readonly logger = new Logger(VotingService.name);

  /**
   * Per-election publish queue. startElection() and the 10s self-healing loop
   * both call publishBallotEntries(); on a slow chain (Sepolia ~12s blocks)
   * they overlap and would each add every entry, creating duplicate on-chain
   * slots. Serialising per election makes the second caller see the slots the
   * first one recorded. In-process only — the backend runs a single replica
   * (docs/adr/0002).
   */
  private readonly ballotPublishQueue = new Map<string, Promise<void>>();

  constructor(
    @InjectRepository(Election)
    private readonly electionRepo: Repository<Election>,

    @InjectRepository(ElectionVoter)
    private readonly voterRepo: Repository<ElectionVoter>,

    @InjectRepository(Candidate)
    private readonly candidateRepo: Repository<Candidate>,

    @InjectRepository(ProposalOption)
    private readonly optionRepo: Repository<ProposalOption>,

    private readonly blockchain: BlockchainService,
    private readonly dataSource: DataSource,
  ) {}

  // ─────────────────── Publish election on-chain ─────────────────────────────

  /**
   * Publishes a UPCOMING or ACTIVE election to the blockchain.
   * Stores the returned on-chain ID in election.onChainElectionId.
   * Must be called before any votes can be cast.
   */
  async publishElectionOnChain(
    electionId: string,
    dto: PublishElectionDto,
  ): Promise<{ election: Election; onChainElectionId: string }> {
    const election = await this.requireElection(electionId);

    if (election.onChainElectionId) {
      throw new ConflictException(
        `Election is already published on-chain (ID: ${election.onChainElectionId})`,
      );
    }

    if (
      ![
        ElectionStatus.DRAFT,
        ElectionStatus.REGISTRATION,
        ElectionStatus.UPCOMING,
        ElectionStatus.ACTIVE,
      ].includes(election.status)
    ) {
      throw new BadRequestException(
        `Election must be in DRAFT, REGISTRATION, UPCOMING, or ACTIVE status to publish. Current: ${election.status}`,
      );
    }

    const nowSec = Math.floor(Date.now() / 1000);
    let vStart = Math.floor(new Date(election.startDate).getTime() / 1000);
    if (vStart > nowSec) {
      vStart = nowSec;
    }
    let vEnd = Math.floor(new Date(election.endDate).getTime() / 1000);
    if (vEnd <= vStart) {
      vEnd = vStart + 3600;
    }

    let regEnd = election.registrationDeadline
      ? Math.floor(new Date(election.registrationDeadline).getTime() / 1000)
      : vStart;
    if (regEnd > vStart) {
      regEnd = vStart;
    }
    let regStart = regEnd - 86400;
    if (regStart >= regEnd) {
      regStart = regEnd - 3600;
    }

    const registrationStart = BigInt(regStart);
    const registrationEnd = BigInt(regEnd);
    const votingStart = BigInt(vStart);
    const votingEnd = BigInt(vEnd);

    let onChainDescription = election.description ?? '';
    if (election.kind === ElectionKind.PROPOSAL) {
      onChainDescription = await this.prepareProposalManifest(election);
    }

    const { electionId: onChainId, blockNumber } =
      await this.blockchain.createElectionOnChain({
        title: election.title,
        description: onChainDescription,
        imageUrl: dto.imageUrl ?? '',
        registrationStart,
        registrationEnd,
        votingStart,
        votingEnd,
      });

    election.onChainElectionId = onChainId.toString();
    election.onChainPublishBlock = blockNumber.toString();
    await this.electionRepo.save(election);

    this.logger.log(
      `Election ${electionId} published on-chain as ID ${onChainId}`,
    );
    return { election, onChainElectionId: onChainId.toString() };
  }

  /**
   * Freezes a proposal's document hash + decision rules + eligible count into
   * the string that becomes the on-chain election description.
   * Requires the voter roll to be computed (ElectionService.startElection
   * does this before publishing).
   */
  private async prepareProposalManifest(election: Election): Promise<string> {
    if (!election.votersComputed) {
      throw new BadRequestException(
        'Compute the voter roll before publishing a proposal (its eligible count is anchored on-chain).',
      );
    }
    const options = await this.optionRepo.find({
      where: { electionId: election.id },
      order: { position: 'ASC' },
    });
    if (options.length < 2) {
      throw new BadRequestException('A proposal needs at least 2 options.');
    }

    const eligibleCount = await this.voterRepo.count({
      where: { electionId: election.id, isEligible: true },
    });
    const documentHash = hashProposalDocument(buildProposalDocument(election, options));

    election.documentHash = documentHash;
    election.eligibleCountAtPublish = eligibleCount;

    return serializeManifest(
      buildOnChainManifest({
        format: election.ballotFormat!,
        maxSelections: election.maxSelections,
        quorumPercent: election.quorumPercent ?? 0,
        thresholdPercent: election.thresholdPercent ?? 50,
        eligibleCount,
        documentHash,
      }),
    );
  }

  /**
   * Publishes every not-yet-published ballot entry for an election:
   * APPROVED candidates for elections, all options for proposals.
   * Idempotent and serialised per election; individual failures are logged
   * and retried by the lifecycle self-healing loop.
   */
  async publishBallotEntries(electionId: string): Promise<void> {
    const prev = this.ballotPublishQueue.get(electionId) ?? Promise.resolve();
    const run = prev.then(() => this.publishBallotEntriesNow(electionId));
    const tail = run.catch(() => undefined);
    this.ballotPublishQueue.set(electionId, tail);
    try {
      await run;
    } finally {
      if (this.ballotPublishQueue.get(electionId) === tail) {
        this.ballotPublishQueue.delete(electionId);
      }
    }
  }

  /** Re-reads state on every run, so a queued second call publishes nothing new. */
  private async publishBallotEntriesNow(electionId: string): Promise<void> {
    const election = await this.requireElection(electionId);
    if (!election.onChainElectionId) return;

    if (election.kind === ElectionKind.PROPOSAL) {
      const options = await this.optionRepo.find({
        where: { electionId },
        order: { position: 'ASC' },
      });
      const walletAddress = await this.blockchain.getServerWalletAddress();
      for (const opt of options) {
        if (opt.onChainSlotId !== null) continue;
        try {
          const slotId = await this.blockchain.addCandidateOnChain({
            onChainElectionId: BigInt(election.onChainElectionId),
            name: opt.label,
            description: opt.description ?? '',
            imageUrl: '',
            walletAddress,
          });
          opt.onChainSlotId = Number(slotId);
          await this.optionRepo.save(opt);
          this.logger.log(`Proposal option ${opt.id} published on-chain as slot ${slotId}`);
        } catch (err: any) {
          this.logger.error(`Publishing proposal option ${opt.id} failed: ${err.message}`);
        }
      }
      return;
    }

    const approved = await this.candidateRepo.find({
      where: { electionId, status: CandidateStatus.APPROVED },
    });
    for (const cand of approved) {
      if (cand.onChainCandidateIndex !== null && cand.onChainCandidateIndex !== undefined) continue;
      try {
        await this.publishCandidateOnChain(electionId, cand.id);
      } catch (err: any) {
        this.logger.error(`Publishing candidate ${cand.id} on-chain failed: ${err.message}`);
      }
    }
  }

  // ─────────────────── Publish candidate on-chain ────────────────────────────

  /**
   * Publishes a single APPROVED candidate to the blockchain.
   * The candidate's bound wallet address is used as their on-chain identity.
   * Stores the returned on-chain candidate index in candidate.onChainCandidateIndex.
   */
  async publishCandidateOnChain(
    electionId: string,
    candidateId: string,
  ): Promise<{ candidate: Candidate; onChainCandidateIndex: number }> {
    const election = await this.requireElection(electionId);

    if (!election.onChainElectionId) {
      throw new BadRequestException(
        'Publish the election on-chain first before publishing candidates.',
      );
    }

    const candidate = await this.candidateRepo.findOne({
      where: { id: candidateId, electionId },
      relations: ['employee'],
    });
    if (!candidate)
      throw new NotFoundException(`Candidate ${candidateId} not found`);

    if (candidate.status !== CandidateStatus.APPROVED) {
      throw new BadRequestException(
        `Only APPROVED candidates can be published. Current status: ${candidate.status}`,
      );
    }

    if (candidate.onChainCandidateIndex !== null) {
      throw new ConflictException(
        `Candidate is already published on-chain (index: ${candidate.onChainCandidateIndex})`,
      );
    }

    // Always use the server relay wallet as the on-chain address for candidates.
    // No user wallet binding needed — architecture decision: server-relay only.
    const walletAddress = await this.blockchain.getServerWalletAddress();

    const onChainId = await this.blockchain.addCandidateOnChain({
      onChainElectionId: BigInt(election.onChainElectionId),
      name: `${candidate.employee.firstName} ${candidate.employee.lastName}`,
      description: candidate.statement ?? '',
      imageUrl: candidate.photoUrl ?? '',
      walletAddress,
    });

    candidate.onChainCandidateIndex = Number(onChainId);
    await this.candidateRepo.save(candidate);

    this.logger.log(
      `Candidate ${candidateId} published on-chain as index ${onChainId}`,
    );
    return { candidate, onChainCandidateIndex: Number(onChainId) };
  }

  // ─────────────────── Cast vote ─────────────────────────────────────────────

  /**
   * Server-relay vote casting pipeline:
   *
   * 1. Verify election is ACTIVE and has an on-chain ID
   * 2. Verify candidate is APPROVED and has an on-chain index
   * 3. Verify employee is eligible (election_voters lookup)
   * 4. Verify employee has not already voted (DB + on-chain double check)
   * 5. Call vote() on-chain using server relay wallet
   * 6. Record txHash, hasVoted=true, votedAt in election_voters
   */
  async castVote(
    electionId: string,
    dto: CastVoteDto,
    employeeId: string,
  ): Promise<{ txHash: string; candidateId: string; votedAt: Date }> {
    // ── 1. Election checks ──────────────────────────────────────────────────
    const election = await this.requireElection(electionId);

    if (election.kind === ElectionKind.PROPOSAL) {
      throw new BadRequestException('This is a decision vote. Use POST /proposals/:id/vote.');
    }

    if (election.status !== ElectionStatus.ACTIVE) {
      throw new BadRequestException(
        `Voting is only allowed when election status is ACTIVE. Current: ${election.status}`,
      );
    }

    if (!election.onChainElectionId) {
      throw new BadRequestException(
        'This election has not been published on-chain yet. Contact an administrator.',
      );
    }

    const now = new Date();
    if (now < new Date(election.startDate)) {
      throw new BadRequestException('Voting has not started yet.');
    }
    if (now > new Date(election.endDate)) {
      throw new BadRequestException('Voting has already ended.');
    }

    // ── 2. Candidate checks ─────────────────────────────────────────────────
    const candidate = await this.candidateRepo.findOne({
      where: { id: dto.candidateId, electionId },
    });
    if (!candidate)
      throw new NotFoundException(`Candidate ${dto.candidateId} not found`);

    if (candidate.status !== CandidateStatus.APPROVED) {
      throw new BadRequestException(
        'You can only vote for an APPROVED candidate.',
      );
    }

    if (candidate.onChainCandidateIndex === null) {
      throw new BadRequestException(
        'This candidate has not been published on-chain yet. Contact an administrator.',
      );
    }

    // ── 3. Eligibility check ────────────────────────────────────────────────
    const voterRow = await this.voterRepo.findOne({
      where: { electionId, employeeId },
    });

    if (!voterRow || !voterRow.isEligible) {
      throw new ForbiddenException(
        'You are not eligible to vote in this election. Contact an administrator if you believe this is an error.',
      );
    }

    // ── 4. Double-vote prevention (DB) ──────────────────────────────────────
    if (voterRow.hasVoted) {
      throw new ConflictException(
        'You have already cast your vote in this election.',
      );
    }

    // ── 5. Submit on-chain ──────────────────────────────────────────────────
    // Derive a deterministic bytes32 voter reference from the employee UUID.
    // Stored on-chain for tamper-evident audit without exposing PII.
    const voterRef = keccak256(toBytes(employeeId)) as `0x${string}`;

    const txHash = await this.blockchain.castVoteOnChain({
      onChainElectionId: BigInt(election.onChainElectionId),
      onChainCandidateId: BigInt(candidate.onChainCandidateIndex),
      voterRef,
    });

    // ── 6. Record in DB ─────────────────────────────────────────────────────
    const votedAt = new Date();
    await this.voterRepo.update(
      { id: voterRow.id },
      { hasVoted: true, txHash, votedAt },
    );

    this.logger.log(
      `Vote cast by employee ${employeeId} in election ${electionId} → tx ${txHash}`,
    );

    return { txHash, candidateId: dto.candidateId, votedAt };
  }

  // ─────────────────── Results ───────────────────────────────────────────────

  /**
   * Fetches live vote counts from the blockchain and enriches them with DB candidate info.
   */
  async getResults(electionId: string) {
    const election = await this.requireElection(electionId);

    if (election.kind === ElectionKind.PROPOSAL) {
      throw new BadRequestException('This is a decision vote. Use GET /proposals/:id/results.');
    }

    if (!election.onChainElectionId) {
      throw new BadRequestException(
        'Election has not been published on-chain yet.',
      );
    }

    const onChainResults = (await this.blockchain.getResultsOnChain(
      BigInt(election.onChainElectionId),
    )) as any[];

    // Enrich with DB candidate data (name, statement, photoUrl already in DB)
    const dbCandidates = await this.candidateRepo.find({
      where: { electionId, status: CandidateStatus.APPROVED },
      relations: ['employee'],
    });

    const candidateMap = new Map(
      dbCandidates.map((c) => [c.onChainCandidateIndex, c]),
    );

    const totalVotes = onChainResults.reduce(
      (sum: bigint, c: any) => sum + (c.voteCount as bigint),
      0n,
    );

    return {
      electionId,
      onChainElectionId: election.onChainElectionId,
      title: election.title,
      status: election.status,
      totalVotes: Number(totalVotes),
      candidates: onChainResults.map((c: any) => {
        const dbCandidate = candidateMap.get(Number(c.id));
        return {
          onChainCandidateIndex: Number(c.id),
          candidateId: dbCandidate?.id ?? null,
          name: c.name,
          voteCount: Number(c.voteCount),
          percentage:
            totalVotes > 0n
              ? ((Number(c.voteCount) / Number(totalVotes)) * 100).toFixed(2)
              : '0.00',
          statement: dbCandidate?.statement ?? null,
          photoUrl: dbCandidate?.photoUrl ?? null,
          employee: dbCandidate?.employee
            ? {
                id: dbCandidate.employee.id,
                firstName: dbCandidate.employee.firstName,
                lastName: dbCandidate.employee.lastName,
                email: dbCandidate.employee.email,
              }
            : null,
        };
      }),
    };
  }

  // ─────────────────── Verify own vote ──────────────────────────────────────

  /**
   * Returns the employee's vote proof: their txHash and the candidate they voted for.
   * Only the employee who voted can retrieve this.
   */
  async verifyMyVote(electionId: string, employeeId: string) {
    await this.requireElection(electionId);

    const voterRow = await this.voterRepo.findOne({
      where: { electionId, employeeId },
    });

    if (!voterRow) {
      return { voted: false, txHash: null, votedAt: null, candidateId: null };
    }

    return {
      voted: voterRow.hasVoted,
      txHash: voterRow.txHash,
      votedAt: voterRow.votedAt,
      candidateId: null, // We intentionally do NOT expose which candidate they voted for
    };
  }

  // ─────────────────── Private helpers ───────────────────────────────────────

  private async requireElection(electionId: string): Promise<Election> {
    const election = await this.electionRepo.findOne({
      where: { id: electionId },
    });
    if (!election)
      throw new NotFoundException(`Election ${electionId} not found`);
    return election;
  }
}
