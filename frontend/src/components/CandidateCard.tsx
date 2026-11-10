'use client';

import { Check, User, Award } from 'lucide-react';
import styles from './CandidateCard.module.css';

// Minimal shape the card needs — works with both ABI type and our mapped API type
export interface CandidateCardItem {
  id: bigint;
  dbId: string;
  name: string;
  description: string;
  imageUrl: string;
  voteCount: bigint;
  approved: boolean;
  exists: boolean;
}

interface Props {
  candidate: CandidateCardItem;
  isVotingActive: boolean;
  hasVoted: boolean;
  isVotedFor: boolean;
  onVote?: (candidateDbId: string) => void;
  isLoadingVote?: boolean;
  isAnyVoting?: boolean;
  totalVotes?: bigint;
  showResults?: boolean;
  isWinner?: boolean;
}

export function CandidateCard({
  candidate,
  isVotingActive,
  hasVoted,
  isVotedFor,
  onVote,
  isLoadingVote = false,
  isAnyVoting = false,
  totalVotes = 0n,
  showResults = false,
  isWinner = false,
}: Props) {
  const voteCount = Number(candidate.voteCount);
  const total = Number(totalVotes);
  const percentage = total > 0 ? (voteCount / total) * 100 : 0;
  const isConcluded = showResults || !isVotingActive;

  return (
    <article
      className={`${styles.option} ${!isConcluded ? styles.hasMark : styles.noMark} ${
        isVotedFor ? styles.selected : ''
      } ${isWinner && showResults ? styles.winner : ''}`}
      aria-current={isVotedFor ? 'true' : undefined}
    >
      {!isConcluded && isVotingActive && (
        <div className={styles.mark} aria-hidden="true">
          {isVotedFor ? <Check size={14} strokeWidth={2.5} /> : null}
        </div>
      )}

      <div className={styles.body}>
        <div className={styles.header}>
          <div className={styles.avatarRow}>
            <div className={styles.avatar}>
              {candidate.imageUrl ? (
                <img src={candidate.imageUrl} alt={candidate.name} className={styles.avatarImg} />
              ) : (
                <User size={18} />
              )}
            </div>
            <div className={styles.nameWrap}>
              <h3 className={styles.name}>{candidate.name}</h3>
              {isWinner && showResults && (
                <span className={styles.winnerBadge}>
                  <Award size={12} />
                  <span>Winner</span>
                </span>
              )}
            </div>
          </div>
        </div>

        {candidate.description && (
          <p className={styles.desc}>{candidate.description}</p>
        )}

        {showResults && (
          <div className={styles.results}>
            <div className={styles.resultsLabel}>
              <span className={styles.voteTally}>
                {voteCount.toLocaleString()} {voteCount === 1 ? 'vote' : 'votes'}
              </span>
              <span className={styles.percentageBadge}>{percentage.toFixed(1)}%</span>
            </div>
            <div className={styles.progressBar}>
              <div
                className={`${styles.progressFill} ${isWinner ? styles.winnerFill : ''}`}
                style={{ width: `${percentage}%` }}
              />
            </div>
            {isVotedFor && (
              <p className={styles.votedNote}>Your verified ballot was cast for this candidate.</p>
            )}
          </div>
        )}

        {isVotingActive && (
          <div className={styles.actions}>
            {isVotedFor ? (
              <p className={styles.votedNote}>Your ballot is recorded for this choice.</p>
            ) : (
              <button
                className="btn btn-primary btn-sm"
                disabled={hasVoted || isAnyVoting || !candidate.approved}
                onClick={() => onVote?.(candidate.dbId)}
              >
                {isLoadingVote ? 'Voting…' : hasVoted ? 'Vote recorded' : 'Select this candidate'}
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
