import { BallotFormat, ProposalOutcome } from '../election/entities/election.entity.js';
import { OptionSystemKey } from './entities/proposal-option.entity.js';

/**
 * Pure outcome computation for decision votes.
 *
 * Every input can be read from the chain (slot vote counts, distinct voterRefs
 * in VoteCast logs, and the manifest in the election description), so any
 * third party can recompute the outcome independently.
 *
 * Semantics:
 *  - Quorum: turnout / eligible ≥ quorumPercent, else NO_QUORUM.
 *  - YES_NO_ABSTAIN: abstain counts toward quorum only. PASSED when
 *    yes / (yes + no) ≥ threshold AND yes > no. yes = no → TIE.
 *  - SINGLE_CHOICE: the top option wins when its share of turnout ≥ threshold.
 *    Equal top counts → TIE. Otherwise REJECTED (no option reached threshold).
 *  - MULTI_SELECT: options approved by ≥ threshold % of voters qualify. The top
 *    `maxSelections` qualifiers win. A tie straddling the cut-off → TIE.
 */

export interface OutcomeOptionInput {
  optionId: string;
  label: string;
  votes: number;
  systemKey: OptionSystemKey | null;
}

export interface OutcomeInput {
  format: BallotFormat;
  quorumPercent: number;
  thresholdPercent: number;
  maxSelections: number;
  eligibleCount: number;
  /** Distinct voters who cast a ballot */
  turnout: number;
  options: OutcomeOptionInput[];
}

export interface OutcomeResult {
  outcome: ProposalOutcome;
  turnout: number;
  eligibleCount: number;
  turnoutPercent: number;
  quorumMet: boolean;
  winningOptionIds: string[];
  tiedOptionIds: string[];
  /** Human-readable reason, shown in the UI */
  reason: string;
}

const pct = (part: number, whole: number) =>
  whole > 0 ? Math.round((part / whole) * 10000) / 100 : 0;

export function computeOutcome(input: OutcomeInput): OutcomeResult {
  const { format, quorumPercent, thresholdPercent, eligibleCount, turnout, options } = input;

  const base = {
    turnout,
    eligibleCount,
    turnoutPercent: pct(turnout, eligibleCount),
  };

  // Integer cross-multiplication avoids floating point edge cases at the boundary.
  const quorumMet = eligibleCount > 0 && turnout > 0 && turnout * 100 >= quorumPercent * eligibleCount;
  if (!quorumMet) {
    return {
      ...base,
      outcome: ProposalOutcome.NO_QUORUM,
      quorumMet: false,
      winningOptionIds: [],
      tiedOptionIds: [],
      reason: `Turnout ${base.turnoutPercent}% did not reach the ${quorumPercent}% quorum.`,
    };
  }

  const done = (
    outcome: ProposalOutcome,
    reason: string,
    winningOptionIds: string[] = [],
    tiedOptionIds: string[] = [],
  ): OutcomeResult => ({ ...base, outcome, quorumMet: true, winningOptionIds, tiedOptionIds, reason });

  if (format === BallotFormat.YES_NO_ABSTAIN) {
    const yes = options.find((o) => o.systemKey === OptionSystemKey.YES);
    const no = options.find((o) => o.systemKey === OptionSystemKey.NO);
    const yesVotes = yes?.votes ?? 0;
    const noVotes = no?.votes ?? 0;
    const decisive = yesVotes + noVotes;

    if (decisive === 0) {
      return done(ProposalOutcome.REJECTED, 'All voters abstained.');
    }
    if (yesVotes === noVotes) {
      return done(
        ProposalOutcome.TIE,
        `Yes and No tied at ${yesVotes} votes each.`,
        [],
        [yes?.optionId, no?.optionId].filter((x): x is string => !!x),
      );
    }
    const yesShare = pct(yesVotes, decisive);
    const passed = yesVotes > noVotes && yesVotes * 100 >= thresholdPercent * decisive;
    return passed
      ? done(ProposalOutcome.PASSED, `Yes received ${yesShare}% of decisive votes (needed ${thresholdPercent}%).`, yes ? [yes.optionId] : [])
      : done(ProposalOutcome.REJECTED, `Yes received ${yesShare}% of decisive votes (needed ${thresholdPercent}%).`, no ? [no.optionId] : []);
  }

  const sorted = [...options].sort((a, b) => b.votes - a.votes);

  if (format === BallotFormat.SINGLE_CHOICE) {
    const top = sorted[0];
    if (!top || top.votes === 0) {
      return done(ProposalOutcome.REJECTED, 'No votes were cast for any option.');
    }
    const tied = sorted.filter((o) => o.votes === top.votes);
    if (tied.length > 1) {
      return done(
        ProposalOutcome.TIE,
        `${tied.length} options tied with ${top.votes} votes each.`,
        [],
        tied.map((o) => o.optionId),
      );
    }
    const share = pct(top.votes, turnout);
    return top.votes * 100 >= thresholdPercent * turnout
      ? done(ProposalOutcome.PASSED, `"${top.label}" won with ${share}% of the vote (needed ${thresholdPercent}%).`, [top.optionId])
      : done(ProposalOutcome.REJECTED, `Leading option "${top.label}" had ${share}%, below the ${thresholdPercent}% threshold.`);
  }

  // MULTI_SELECT (approval voting)
  const max = Math.max(1, input.maxSelections);
  const qualifying = sorted.filter((o) => o.votes > 0 && o.votes * 100 >= thresholdPercent * turnout);
  if (qualifying.length === 0) {
    return done(ProposalOutcome.REJECTED, `No option was approved by ${thresholdPercent}% of voters.`);
  }
  if (qualifying.length > max) {
    const cutoff = qualifying[max - 1].votes;
    if (qualifying[max].votes === cutoff) {
      const tied = qualifying.filter((o) => o.votes === cutoff);
      const winners = qualifying.filter((o) => o.votes > cutoff);
      return done(
        ProposalOutcome.TIE,
        `${tied.length} options tied at ${cutoff} approvals for the remaining ${max - winners.length} place(s).`,
        winners.map((o) => o.optionId),
        tied.map((o) => o.optionId),
      );
    }
  }
  const winners = qualifying.slice(0, max);
  return done(
    ProposalOutcome.PASSED,
    `${winners.length} option(s) approved by at least ${thresholdPercent}% of voters.`,
    winners.map((o) => o.optionId),
  );
}
