import { describe, it, expect } from 'vitest';
import { computeOutcome, OutcomeInput } from './proposal-outcome.js';
import { BallotFormat, ProposalOutcome } from '../election/entities/election.entity.js';
import { OptionSystemKey } from './entities/proposal-option.entity.js';

const yna = (yes: number, no: number, abstain: number): OutcomeInput['options'] => [
  { optionId: 'yes', label: 'Yes', votes: yes, systemKey: OptionSystemKey.YES },
  { optionId: 'no', label: 'No', votes: no, systemKey: OptionSystemKey.NO },
  { optionId: 'abs', label: 'Abstain', votes: abstain, systemKey: OptionSystemKey.ABSTAIN },
];

const opts = (...votes: number[]): OutcomeInput['options'] =>
  votes.map((v, i) => ({ optionId: `o${i}`, label: `Option ${i}`, votes: v, systemKey: null }));

const base = {
  quorumPercent: 50,
  thresholdPercent: 50,
  maxSelections: 1,
  eligibleCount: 10,
};

describe('computeOutcome — quorum', () => {
  it('fails quorum just below the line', () => {
    const r = computeOutcome({ ...base, format: BallotFormat.YES_NO_ABSTAIN, turnout: 4, options: yna(4, 0, 0) });
    expect(r.outcome).toBe(ProposalOutcome.NO_QUORUM);
    expect(r.quorumMet).toBe(false);
  });

  it('meets quorum exactly on the line', () => {
    const r = computeOutcome({ ...base, format: BallotFormat.YES_NO_ABSTAIN, turnout: 5, options: yna(5, 0, 0) });
    expect(r.quorumMet).toBe(true);
    expect(r.outcome).toBe(ProposalOutcome.PASSED);
  });

  it('treats zero eligible or zero turnout as no quorum, even with 0% quorum', () => {
    expect(computeOutcome({ ...base, quorumPercent: 0, format: BallotFormat.SINGLE_CHOICE, turnout: 0, options: opts(0, 0) }).outcome)
      .toBe(ProposalOutcome.NO_QUORUM);
    expect(computeOutcome({ ...base, eligibleCount: 0, format: BallotFormat.SINGLE_CHOICE, turnout: 0, options: opts(0, 0) }).outcome)
      .toBe(ProposalOutcome.NO_QUORUM);
  });
});

describe('computeOutcome — YES_NO_ABSTAIN', () => {
  it('abstentions count toward quorum but not the decision', () => {
    // 6/10 turnout; yes 2, no 1, abstain 3 → yes = 66.7% of decisive votes
    const r = computeOutcome({ ...base, format: BallotFormat.YES_NO_ABSTAIN, turnout: 6, options: yna(2, 1, 3) });
    expect(r.outcome).toBe(ProposalOutcome.PASSED);
    expect(r.winningOptionIds).toEqual(['yes']);
  });

  it('all-abstain is rejected', () => {
    const r = computeOutcome({ ...base, format: BallotFormat.YES_NO_ABSTAIN, turnout: 6, options: yna(0, 0, 6) });
    expect(r.outcome).toBe(ProposalOutcome.REJECTED);
  });

  it('yes = no is a tie', () => {
    const r = computeOutcome({ ...base, format: BallotFormat.YES_NO_ABSTAIN, turnout: 6, options: yna(3, 3, 0) });
    expect(r.outcome).toBe(ProposalOutcome.TIE);
    expect(r.tiedOptionIds.sort()).toEqual(['no', 'yes']);
  });

  it('two-thirds threshold: 66% fails, 67% passes', () => {
    const t = { ...base, thresholdPercent: 67, eligibleCount: 100, format: BallotFormat.YES_NO_ABSTAIN };
    expect(computeOutcome({ ...t, turnout: 100, options: yna(66, 34, 0) }).outcome).toBe(ProposalOutcome.REJECTED);
    expect(computeOutcome({ ...t, turnout: 100, options: yna(67, 33, 0) }).outcome).toBe(ProposalOutcome.PASSED);
  });
});

describe('computeOutcome — SINGLE_CHOICE', () => {
  it('top option wins when it reaches the threshold', () => {
    const r = computeOutcome({ ...base, format: BallotFormat.SINGLE_CHOICE, turnout: 8, options: opts(5, 2, 1) });
    expect(r.outcome).toBe(ProposalOutcome.PASSED);
    expect(r.winningOptionIds).toEqual(['o0']);
  });

  it('plurality below threshold is rejected', () => {
    const r = computeOutcome({ ...base, format: BallotFormat.SINGLE_CHOICE, turnout: 9, options: opts(4, 3, 2) });
    expect(r.outcome).toBe(ProposalOutcome.REJECTED);
    expect(r.winningOptionIds).toEqual([]);
  });

  it('tied leaders produce TIE', () => {
    const r = computeOutcome({ ...base, format: BallotFormat.SINGLE_CHOICE, turnout: 8, options: opts(4, 4, 0) });
    expect(r.outcome).toBe(ProposalOutcome.TIE);
    expect(r.tiedOptionIds).toEqual(['o0', 'o1']);
  });
});

describe('computeOutcome — MULTI_SELECT', () => {
  const ms = { ...base, format: BallotFormat.MULTI_SELECT, maxSelections: 2 };

  it('picks the top qualifying options up to maxSelections', () => {
    // 10 voters; approvals 9, 7, 6, 2 → three qualify (≥50%), top 2 win
    const r = computeOutcome({ ...ms, turnout: 10, options: opts(9, 7, 6, 2) });
    expect(r.outcome).toBe(ProposalOutcome.PASSED);
    expect(r.winningOptionIds).toEqual(['o0', 'o1']);
  });

  it('a tie straddling the cut-off is TIE', () => {
    const r = computeOutcome({ ...ms, turnout: 10, options: opts(9, 6, 6, 1) });
    expect(r.outcome).toBe(ProposalOutcome.TIE);
    expect(r.winningOptionIds).toEqual(['o0']);
    expect(r.tiedOptionIds).toEqual(['o1', 'o2']);
  });

  it('nothing approved by threshold → REJECTED', () => {
    const r = computeOutcome({ ...ms, turnout: 10, options: opts(4, 3, 2) });
    expect(r.outcome).toBe(ProposalOutcome.REJECTED);
  });

  it('fewer qualifiers than seats still passes', () => {
    const r = computeOutcome({ ...ms, maxSelections: 3, turnout: 10, options: opts(8, 2, 1) });
    expect(r.outcome).toBe(ProposalOutcome.PASSED);
    expect(r.winningOptionIds).toEqual(['o0']);
  });
});
