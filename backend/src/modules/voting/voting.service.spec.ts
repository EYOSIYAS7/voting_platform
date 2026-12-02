import { describe, it, expect, vi } from 'vitest';
import { VotingService } from './voting.service.js';
import { ElectionKind } from '../election/entities/election.entity.js';

/**
 * Regression: startElection() and the 10s self-healing loop both publish
 * ballot entries. On Sepolia they overlapped and every option was added
 * on-chain twice. Concurrent calls must publish each entry exactly once.
 */
function setup() {
    const options = [
      { id: 'a', label: 'A', description: null, position: 0, onChainSlotId: null as number | null },
      { id: 'b', label: 'B', description: null, position: 1, onChainSlotId: null as number | null },
    ];
    let slot = 100;
    const blockchain = {
      getServerWalletAddress: vi.fn(async () => '0x0000000000000000000000000000000000000001'),
      // Slow like a real chain, so the two calls overlap
      addCandidateOnChain: vi.fn(async () => {
        await new Promise((r) => setTimeout(r, 20));
        return BigInt(++slot);
      }),
    };
    const electionRepo = {
      findOne: vi.fn(async () => ({ id: 'e1', kind: ElectionKind.PROPOSAL, onChainElectionId: '7' })),
    };
    const optionRepo = {
      // Return copies of the current DB state, like a real repository would
      find: vi.fn(async () => options.map((o) => ({ ...o }))),
      save: vi.fn(async (o: any) => {
        options.find((x) => x.id === o.id)!.onChainSlotId = o.onChainSlotId;
        return o;
      }),
    };
    const service = new VotingService(
      electionRepo as any,
      {} as any,
      {} as any,
      optionRepo as any,
      blockchain as any,
      {} as any,
    );

  return { service, blockchain, options };
}

describe('VotingService.publishBallotEntries', () => {
  it('publishes each proposal option once under concurrent calls', async () => {
    const { service, blockchain, options } = setup();
    await Promise.all([service.publishBallotEntries('e1'), service.publishBallotEntries('e1')]);

    expect(blockchain.addCandidateOnChain).toHaveBeenCalledTimes(2);
    expect(options.map((o) => o.onChainSlotId)).toEqual([101, 102]);
  });

  it('control: without the queue the same overlap duplicates every option', async () => {
    const { service, blockchain } = setup();
    const unqueued = (service as any).publishBallotEntriesNow.bind(service);
    await Promise.all([unqueued('e1'), unqueued('e1')]);
    expect(blockchain.addCandidateOnChain).toHaveBeenCalledTimes(4);
  });
});
