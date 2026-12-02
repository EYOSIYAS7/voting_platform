import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { ProposalService } from './proposal.service.js';
import {
  BallotFormat,
  ElectionKind,
  ElectionStatus,
} from '../election/entities/election.entity.js';

/**
 * castVote validation + ballot-secrecy behaviour with in-memory stubs.
 * (Outcome maths and hashing are covered by the pure-function specs.)
 */
function setup(overrides: { format?: BallotFormat; maxSelections?: number; hasVoted?: boolean } = {}) {
  const election = {
    id: 'p1',
    kind: ElectionKind.PROPOSAL,
    status: ElectionStatus.ACTIVE,
    onChainElectionId: '7',
    startDate: new Date(Date.now() - 60_000),
    endDate: new Date(Date.now() + 60_000),
    ballotFormat: overrides.format ?? BallotFormat.SINGLE_CHOICE,
    maxSelections: overrides.maxSelections ?? null,
  };
  const allOptions = [
    { id: 'a', electionId: 'p1', onChainSlotId: 11 },
    { id: 'b', electionId: 'p1', onChainSlotId: 12 },
    { id: 'c', electionId: 'p1', onChainSlotId: 13 },
  ];
  const voterRow = { id: 'v1', electionId: 'p1', employeeId: 'emp-1', isEligible: true, hasVoted: !!overrides.hasVoted };

  const voterUpdates: unknown[][] = [];
  const voterRepo = {
    findOne: vi.fn(async () => voterRow),
    update: vi.fn(async (criteria: any, patch: any) => {
      voterUpdates.push([criteria, patch]);
      if ('hasVoted' in criteria && criteria.hasVoted === false) {
        if (voterRow.hasVoted) return { affected: 0 };
        voterRow.hasVoted = true;
      }
      return { affected: 1 };
    }),
  };
  const optionRepo = {
    find: vi.fn(async ({ where }: any) =>
      allOptions.filter((o) => (where.id.value as string[]).includes(o.id)),
    ),
  };
  const electionRepo = { findOne: vi.fn(async () => election) };
  const blockchain = {
    castMultiVoteOnChain: vi.fn(async ({ onChainSlotIds }: any) => ({
      submitted: onChainSlotIds.map((_: bigint, i: number) => `0xhash${i}`),
      allSucceeded: true,
    })),
  };
  const eventEmitter = { emit: vi.fn() };

  const service = new ProposalService(
    electionRepo as any,
    optionRepo as any,
    voterRepo as any,
    {} as any,
    blockchain as any,
    {} as any,
    eventEmitter as any,
  );
  return { service, blockchain, voterUpdates, voterRow };
}

describe('ProposalService.castVote', () => {
  let ctx: ReturnType<typeof setup>;
  beforeEach(() => {
    ctx = setup();
  });

  it('relays a single-choice ballot and records only tx hashes', async () => {
    const res = await ctx.service.castVote('p1', { optionIds: ['b'] }, 'emp-1');
    expect(res.txHashes).toEqual(['0xhash0']);
    expect(ctx.blockchain.castMultiVoteOnChain).toHaveBeenCalledWith(
      expect.objectContaining({ onChainElectionId: 7n, onChainSlotIds: [12n] }),
    );
    // Ballot secrecy: nothing written to the voter row mentions an option.
    const written = JSON.stringify(ctx.voterUpdates);
    expect(written).not.toMatch(/"b"|optionId|slot/i);
  });

  it('rejects more than one option for SINGLE_CHOICE', async () => {
    await expect(ctx.service.castVote('p1', { optionIds: ['a', 'b'] }, 'emp-1')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('rejects options from another proposal', async () => {
    await expect(ctx.service.castVote('p1', { optionIds: ['zzz'] }, 'emp-1')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('enforces maxSelections for MULTI_SELECT', async () => {
    const c = setup({ format: BallotFormat.MULTI_SELECT, maxSelections: 2 });
    await expect(c.service.castVote('p1', { optionIds: ['a', 'b', 'c'] }, 'emp-1')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    const ok = await c.service.castVote('p1', { optionIds: ['a', 'c'] }, 'emp-1');
    expect(ok.txHashes).toHaveLength(2);
  });

  it('blocks a second ballot', async () => {
    const c = setup({ hasVoted: true });
    await expect(c.service.castVote('p1', { optionIds: ['a'] }, 'emp-1')).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(c.blockchain.castMultiVoteOnChain).not.toHaveBeenCalled();
  });

  it('releases the claim when the contract rejects the vote, so the voter can retry', async () => {
    ctx.blockchain.castMultiVoteOnChain.mockRejectedValueOnce(new Error('voting has ended'));
    await expect(ctx.service.castVote('p1', { optionIds: ['a'] }, 'emp-1')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    const last = ctx.voterUpdates.at(-1) as [any, any];
    expect(last[1]).toEqual({ hasVoted: false, votedAt: null });
  });
});
