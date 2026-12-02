import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Organization } from '../../organization/organization.entity.js';
// No back-relation from OrganizationalUnit to avoid ESM circular import.
// unitScopeId is stored as a plain varchar and resolved via ElectionService.

export enum ElectionType {
  GENERAL          = 'GENERAL',          // All employees in the organization
  UNIT_SCOPED      = 'UNIT_SCOPED',      // Employees in a specific unit + descendants
  POSITION_SCOPED  = 'POSITION_SCOPED',  // Employees holding specific positions
}

export enum ElectionStatus {
  DRAFT         = 'DRAFT',
  REGISTRATION  = 'REGISTRATION',
  UPCOMING      = 'UPCOMING',
  ACTIVE        = 'ACTIVE',
  ENDED         = 'ENDED',
  CANCELLED     = 'CANCELLED',
}

/** What is being voted on: people (candidates) or a decision (proposal options). */
export enum ElectionKind {
  ELECTION = 'ELECTION',
  PROPOSAL = 'PROPOSAL',
}

export enum ProposalCategory {
  PROJECT     = 'PROJECT',
  PROCUREMENT = 'PROCUREMENT',
  BUDGET      = 'BUDGET',
  POLICY      = 'POLICY',
  OTHER       = 'OTHER',
}

export enum BallotFormat {
  YES_NO_ABSTAIN = 'YES_NO_ABSTAIN',
  SINGLE_CHOICE  = 'SINGLE_CHOICE',
  MULTI_SELECT   = 'MULTI_SELECT',
}

export enum ProposalOutcome {
  PASSED    = 'PASSED',
  REJECTED  = 'REJECTED',
  NO_QUORUM = 'NO_QUORUM',
  TIE       = 'TIE',
}

export interface ProposalAttachment {
  name: string;
  url: string;
  /** Hex SHA-256 of the file contents, computed by the uploader's browser */
  sha256: string;
}

/** Snapshot of the computed outcome (see proposal/proposal-outcome.ts) */
export interface ProposalOutcomeDetails {
  turnout: number;
  eligibleCount: number;
  turnoutPercent: number;
  quorumMet: boolean;
  winningOptionIds: string[];
  tiedOptionIds: string[];
  reason: string;
  turnoutSource: 'chain' | 'database';
}

@Entity('elections')
export class Election {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE', eager: false })
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column()
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'enum', enum: ElectionType, default: ElectionType.GENERAL })
  electionType: ElectionType;

  @Column({ type: 'enum', enum: ElectionStatus, default: ElectionStatus.DRAFT })
  status: ElectionStatus;

  /** For UNIT_SCOPED elections — the root unit whose entire subtree participates */
  @Column({ type: 'varchar', nullable: true })
  unitScopeId: string | null;

  /** ISO timestamp: when voter registration opens */
  @Column({ type: 'timestamptz', nullable: true })
  registrationDeadline: Date | null;

  /** ISO timestamp: when voting starts */
  @Column({ type: 'timestamptz' })
  startDate: Date;

  /** ISO timestamp: when voting closes */
  @Column({ type: 'timestamptz' })
  endDate: Date;

  /**
   * On-chain election ID (uint256 from VotingPlatform.sol).
   * Stored as varchar because JS BigInt > Number.MAX_SAFE_INTEGER.
   * Null until the election is published to the blockchain.
   */
  @Column({ type: 'varchar', nullable: true })
  onChainElectionId: string | null;

  /** Number of max candidates allowed (0 = unlimited) */
  @Column({ default: 0 })
  maxCandidates: number;

  /** Whether eligible voters have been pre-computed */
  @Column({ default: false })
  votersComputed: boolean;

  /* ───────────── Decision voting (kind = PROPOSAL) ───────────── */

  @Column({ type: 'enum', enum: ElectionKind, default: ElectionKind.ELECTION })
  kind: ElectionKind;

  @Column({ type: 'enum', enum: ProposalCategory, nullable: true })
  proposalCategory: ProposalCategory | null;

  @Column({ type: 'enum', enum: BallotFormat, nullable: true })
  ballotFormat: BallotFormat | null;

  /** MULTI_SELECT only: max options a voter may pick */
  @Column({ type: 'int', nullable: true })
  maxSelections: number | null;

  /** Full proposal text (markdown) */
  @Column({ type: 'text', nullable: true })
  body: string | null;

  @Column({ type: 'simple-json', nullable: true })
  attachments: ProposalAttachment[] | null;

  /** % of eligible voters that must vote for the result to count */
  @Column({ type: 'int', nullable: true })
  quorumPercent: number | null;

  /** % needed to pass (see proposal-outcome.ts for per-format semantics) */
  @Column({ type: 'int', nullable: true })
  thresholdPercent: number | null;

  /** sha256 of the canonical proposal document, anchored on-chain at publish */
  @Column({ type: 'varchar', nullable: true })
  documentHash: string | null;

  /** Eligible voter count frozen into the on-chain manifest at publish */
  @Column({ type: 'int', nullable: true })
  eligibleCountAtPublish: number | null;

  /** Block number of the createElection tx (lower bound for VoteCast log scans) */
  @Column({ type: 'varchar', nullable: true })
  onChainPublishBlock: string | null;

  /** Cached outcome — always recomputable from chain data + manifest */
  @Column({ type: 'enum', enum: ProposalOutcome, nullable: true })
  outcome: ProposalOutcome | null;

  @Column({ type: 'simple-json', nullable: true })
  outcomeDetails: ProposalOutcomeDetails | null;

  @Column({ type: 'timestamptz', nullable: true })
  outcomeComputedAt: Date | null;

  /** Employee ID of the creator */
  @Column({ type: 'varchar', nullable: true })
  createdByEmployeeId: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
