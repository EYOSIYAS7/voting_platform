import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  Index,
} from 'typeorm';
import { Election } from '../../election/entities/election.entity.js';

/** Fixed options auto-created for YES_NO_ABSTAIN proposals */
export enum OptionSystemKey {
  YES     = 'YES',
  NO      = 'NO',
  ABSTAIN = 'ABSTAIN',
}

/**
 * A ballot option on a decision vote (an Election with kind = PROPOSAL).
 *
 * Published on-chain as a VotingPlatform "candidate" slot.
 *
 * INVARIANT: this table must never reference a voter. Ballot secrecy depends
 * on no link existing between employeeId and the option chosen.
 */
@Entity('proposal_options')
@Index(['electionId'])
export class ProposalOption {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar' })
  electionId: string;

  @ManyToOne(() => Election, { onDelete: 'CASCADE', eager: false })
  @JoinColumn({ name: 'electionId' })
  election: Election;

  @Column({ type: 'varchar', length: 200 })
  label: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  /** Display order (0-based) — also the order used in the document hash */
  @Column({ type: 'int' })
  position: number;

  @Column({ type: 'enum', enum: OptionSystemKey, nullable: true })
  systemKey: OptionSystemKey | null;

  /** On-chain candidate slot ID. Null until published. */
  @Column({ type: 'int', nullable: true })
  onChainSlotId: number | null;

  @CreateDateColumn()
  createdAt: Date;
}
