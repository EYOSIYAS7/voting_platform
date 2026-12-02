import {
  Injectable,
  OnModuleInit,
  Logger,
  InternalServerErrorException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  createPublicClient,
  createWalletClient,
  http,
  getContract,
  parseAbi,
  defineChain,
  type PublicClient,
  type WalletClient,
  type GetContractReturnType,
  type Chain,
  type Address,
} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';

// ── Minimal ABI — only functions we call from the server ─────────────────────
const VOTING_ABI = parseAbi([
  // Election management
  'function createElection(string title, string description, string imageUrl, uint256 registrationStart, uint256 registrationEnd, uint256 votingStart, uint256 votingEnd) returns (uint256)',
  // Candidate management
  'function addCandidate(uint256 electionId, string name, string description, string imageUrl, address walletAddress) returns (uint256)',
  // Voting — voterRef is keccak256(employeeId) for on-chain audit trail
  'function vote(uint256 electionId, uint256 candidateId, bytes32 voterRef) external',
  // Read
  'function getResults(uint256 electionId) view returns ((uint256 id, uint256 electionId, string name, string description, string imageUrl, address walletAddress, uint256 voteCount, bool approved, bool exists)[])',
  'function getElection(uint256 electionId) view returns ((uint256 id, string title, string description, string imageUrl, uint256 registrationStart, uint256 registrationEnd, uint256 votingStart, uint256 votingEnd, uint256 totalVotes, bool exists))',
  'function getElectionStatus(uint256 electionId) view returns (string)',
  'function currentTime() view returns (uint256)',
  // Events
  'event VoteCast(uint256 indexed electionId, uint256 indexed candidateId, bytes32 indexed voterRef)',
  'event ElectionCreated(uint256 indexed electionId, string title, uint256 votingStart, uint256 votingEnd)',
  'event CandidateAdded(uint256 indexed electionId, uint256 indexed candidateId, string name, address walletAddress, bool approved)',
]);

export type VotingContract = GetContractReturnType<
  typeof VOTING_ABI,
  WalletClient | PublicClient
>;

/**
 * BlockchainService — viem wrapper around the deployed VotingPlatform contract.
 *
 * Architecture:
 *  - publicClient  → read-only calls (getResults, hasVoted, currentTime)
 *  - walletClient  → write calls signed by the server relay wallet
 *  - contractAddress → from CONTRACT_ADDRESS env var
 *  - serverAccount → from SERVER_WALLET_PRIVATE_KEY env var (the superAdmin)
 */
@Injectable()
export class BlockchainService implements OnModuleInit {
  private readonly logger = new Logger(BlockchainService.name);

  private publicClient!: PublicClient;
  private walletClient!: WalletClient;
  private contractAddress!: Address;
  private besuChain!: Chain;

  /**
   * Relayer mutex. Every state-changing tx is *submitted* through this queue so
   * nonces are assigned serially (AGENTS.md invariant #3). Receipts are awaited
   * outside the lock so throughput isn't bound by block time.
   */
  private txQueue: Promise<void> = Promise.resolve();

  constructor(private readonly config: ConfigService) {}

  onModuleInit() {
    const rpcUrl =
      this.config.get<string>('SEPOLIA_RPC_URL') ||
      this.config.get<string>('BESU_RPC_URL') ||
      this.config.get<string>('RPC_URL');
    const chainId = parseInt(
      this.config.get<string>('CHAIN_ID') ??
        this.config.get<string>('SEPOLIA_CHAIN_ID') ??
        this.config.get<string>('BESU_CHAIN_ID') ??
        '11155111',
      10,
    );
    const contractAddress = this.config.get<string>('CONTRACT_ADDRESS');
    const privateKey = this.config.get<string>('SERVER_WALLET_PRIVATE_KEY');

    if (!rpcUrl || !contractAddress || !privateKey) {
      this.logger.error(
        'Missing blockchain config: RPC_URL/SEPOLIA_RPC_URL/BESU_RPC_URL, CONTRACT_ADDRESS, SERVER_WALLET_PRIVATE_KEY must all be set.',
      );
      return;
    }

    const chainName = chainId === 11155111 ? 'Ethereum Sepolia' : 'Hyperledger Besu';

    // Define chain definition for viem
    this.besuChain = defineChain({
      id: chainId,
      name: chainName,
      nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
      rpcUrls: {
        default: { http: [rpcUrl] },
      },
    });

    this.contractAddress = contractAddress as Address;

    const account = privateKeyToAccount(privateKey as `0x${string}`);

    this.publicClient = createPublicClient({
      chain: this.besuChain,
      transport: http(rpcUrl),
    });

    this.walletClient = createWalletClient({
      account,
      chain: this.besuChain,
      transport: http(rpcUrl),
    });

    this.logger.log(`✅ BlockchainService initialized`);
    this.logger.log(`   Contract : ${contractAddress}`);
    this.logger.log(`   Relay     : ${account.address}`);
    this.logger.log(`   Chain ID  : ${chainId}`);
    this.logger.log(`   RPC       : ${rpcUrl}`);
  }

  private withTxLock<T>(fn: () => Promise<T>): Promise<T> {
    const result = this.txQueue.then(fn);
    this.txQueue = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  // ─────────────────── Elections ────────────────────────────────────────────

  /**
   * Publish an election to the blockchain.
   * Returns the on-chain election ID (uint256 as bigint).
   */
  async createElectionOnChain(params: {
    title: string;
    description: string;
    imageUrl: string;
    registrationStart: bigint;
    registrationEnd: bigint;
    votingStart: bigint;
    votingEnd: bigint;
  }): Promise<{ electionId: bigint; blockNumber: bigint }> {
    const { request } = await this.publicClient.simulateContract({
      address: this.contractAddress,
      abi: VOTING_ABI,
      functionName: 'createElection',
      args: [
        params.title,
        params.description,
        params.imageUrl,
        params.registrationStart,
        params.registrationEnd,
        params.votingStart,
        params.votingEnd,
      ],
      account: this.walletClient.account,
    });

    const txHash = await this.withTxLock(() => this.walletClient.writeContract(request));
    this.logger.log(`createElection tx: ${txHash}`);

    const receipt = await this.publicClient.waitForTransactionReceipt({
      hash: txHash,
    });
    if (receipt.status !== 'success') {
      throw new InternalServerErrorException(
        `createElection tx reverted: ${txHash}`,
      );
    }

    // Decode the ElectionCreated event to extract the electionId
    const log = receipt.logs.find(
      (l) => l.address.toLowerCase() === this.contractAddress.toLowerCase(),
    );
    if (!log)
      throw new InternalServerErrorException(
        'ElectionCreated event not found in receipt',
      );

    // The first indexed topic (topic[1]) is the electionId as a bytes32 padded uint256
    const electionId = BigInt(log.topics[1] as string);
    return { electionId, blockNumber: receipt.blockNumber };
  }

  // ─────────────────── Candidates ───────────────────────────────────────────

  /**
   * Register a pre-approved candidate on-chain.
   * Returns the on-chain candidate ID (uint256 as bigint).
   */
  async addCandidateOnChain(params: {
    onChainElectionId: bigint;
    name: string;
    description: string;
    imageUrl: string;
    walletAddress: Address;
  }): Promise<bigint> {
    const { request } = await this.publicClient.simulateContract({
      address: this.contractAddress,
      abi: VOTING_ABI,
      functionName: 'addCandidate',
      args: [
        params.onChainElectionId,
        params.name,
        params.description,
        params.imageUrl,
        params.walletAddress,
      ],
      account: this.walletClient.account,
    });

    const txHash = await this.withTxLock(() => this.walletClient.writeContract(request));
    this.logger.log(`addCandidate tx: ${txHash}`);

    const receipt = await this.publicClient.waitForTransactionReceipt({
      hash: txHash,
    });
    if (receipt.status !== 'success') {
      throw new InternalServerErrorException(
        `addCandidate tx reverted: ${txHash}`,
      );
    }

    const log = receipt.logs.find(
      (l) => l.address.toLowerCase() === this.contractAddress.toLowerCase(),
    );
    if (!log)
      throw new InternalServerErrorException(
        'CandidateAdded event not found in receipt',
      );

    // topic[2] = candidateId
    const candidateId = BigInt(log.topics[2] as string);
    return candidateId;
  }

  // ─────────────────── Voting ───────────────────────────────────────────────

  /**
   * Cast a vote on-chain via the server relay wallet (msg.sender).
   *
   * @param voterRef  keccak256 hash of the employee's UUID — stored on-chain for
   *                  audit purposes without exposing PII. One-vote enforcement is
   *                  the backend DB's responsibility (election_voters.hasVoted).
   * @returns transaction hash
   */
  async castVoteOnChain(params: {
    onChainElectionId: bigint;
    onChainCandidateId: bigint;
    voterRef: `0x${string}`;
  }): Promise<`0x${string}`> {
    const { request } = await this.publicClient.simulateContract({
      address: this.contractAddress,
      abi: VOTING_ABI,
      functionName: 'vote',
      args: [params.onChainElectionId, params.onChainCandidateId, params.voterRef],
      account: this.walletClient.account,
    });

    const txHash = await this.withTxLock(() => this.walletClient.writeContract(request));
    this.logger.log(`vote tx: ${txHash}`);

    const receipt = await this.publicClient.waitForTransactionReceipt({
      hash: txHash,
    });
    if (receipt.status !== 'success') {
      throw new InternalServerErrorException(`vote tx reverted: ${txHash}`);
    }

    return txHash;
  }

  /**
   * Cast one vote() per selected slot for the same voterRef (MULTI_SELECT
   * decision votes). The contract has no per-voter state, so each call simply
   * increments its slot and emits VoteCast.
   *
   * To make a partial ballot practically impossible, ALL calls are simulated
   * before any is sent, then all are submitted back-to-back with consecutive
   * nonces while holding the relayer lock.
   *
   * Returns every submitted hash plus whether all of them succeeded. When
   * `submitted` is empty nothing reached the chain and the ballot may be retried.
   */
  async castMultiVoteOnChain(params: {
    onChainElectionId: bigint;
    onChainSlotIds: bigint[];
    voterRef: `0x${string}`;
  }): Promise<{ submitted: `0x${string}`[]; allSucceeded: boolean; error?: string }> {
    const requests = await Promise.all(
      params.onChainSlotIds.map(async (slotId) => {
        const { request } = await this.publicClient.simulateContract({
          address: this.contractAddress,
          abi: VOTING_ABI,
          functionName: 'vote',
          args: [params.onChainElectionId, slotId, params.voterRef],
          account: this.walletClient.account,
        });
        return request;
      }),
    );

    const submitted: `0x${string}`[] = [];
    let error: string | undefined;

    await this.withTxLock(async () => {
      let nonce = await this.publicClient.getTransactionCount({
        address: this.walletClient.account!.address,
        blockTag: 'pending',
      });
      for (const request of requests) {
        try {
          submitted.push(await this.walletClient.writeContract({ ...request, nonce }));
          nonce++;
        } catch (err: any) {
          error = err?.shortMessage ?? err?.message ?? String(err);
          break;
        }
      }
    });

    this.logger.log(`multi-vote txs: ${submitted.join(', ')}`);

    const receipts = await Promise.allSettled(
      submitted.map((hash) => this.publicClient.waitForTransactionReceipt({ hash })),
    );
    const failed = receipts.filter(
      (r) => r.status === 'rejected' || r.value.status !== 'success',
    ).length;
    if (failed > 0) error ??= `${failed} vote tx(s) failed or reverted`;

    return {
      submitted,
      allSucceeded: !error && submitted.length === requests.length,
      error,
    };
  }

  // ─────────────────── Read-only ────────────────────────────────────────────

  /**
   * All VoteCast events for an election. Turnout = distinct voterRefs.
   * Reading turnout from the chain (not the DB) keeps quorum verifiable.
   */
  async getVoteCastLogs(onChainElectionId: bigint, fromBlock: bigint) {
    const logs = await this.publicClient.getLogs({
      address: this.contractAddress,
      event: VOTING_ABI.find(
        (x): x is Extract<(typeof VOTING_ABI)[number], { type: 'event'; name: 'VoteCast' }> =>
          x.type === 'event' && x.name === 'VoteCast',
      )!,
      args: { electionId: onChainElectionId },
      fromBlock,
      toBlock: 'latest',
    });
    return logs.map((l) => ({
      candidateId: l.args.candidateId as bigint,
      voterRef: l.args.voterRef as `0x${string}`,
      txHash: l.transactionHash,
      blockNumber: l.blockNumber,
    }));
  }

  async getResultsOnChain(onChainElectionId: bigint) {
    return this.publicClient.readContract({
      address: this.contractAddress,
      abi: VOTING_ABI,
      functionName: 'getResults',
      args: [onChainElectionId],
    });
  }

  async getElectionOnChain(onChainElectionId: bigint) {
    return this.publicClient.readContract({
      address: this.contractAddress,
      abi: VOTING_ABI,
      functionName: 'getElection',
      args: [onChainElectionId],
    });
  }

  async getElectionStatusOnChain(onChainElectionId: bigint): Promise<string> {
    return this.publicClient.readContract({
      address: this.contractAddress,
      abi: VOTING_ABI,
      functionName: 'getElectionStatus',
      args: [onChainElectionId],
    }) as Promise<string>;
  }

  async currentTime(): Promise<bigint> {
    return this.publicClient.readContract({
      address: this.contractAddress,
      abi: VOTING_ABI,
      functionName: 'currentTime',
    }) as Promise<bigint>;
  }

  async getServerWalletAddress(): Promise<Address> {
    return this.walletClient.account!.address as Address;
  }
}
