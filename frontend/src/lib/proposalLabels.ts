import { BallotFormat, ProposalCategory, ProposalOutcome } from './types/api';

export const CATEGORY_LABEL: Record<ProposalCategory, string> = {
  [ProposalCategory.PROJECT]: 'Project',
  [ProposalCategory.PROCUREMENT]: 'Procurement',
  [ProposalCategory.BUDGET]: 'Budget',
  [ProposalCategory.POLICY]: 'Policy',
  [ProposalCategory.OTHER]: 'Other',
};

export const FORMAT_LABEL: Record<BallotFormat, string> = {
  [BallotFormat.YES_NO_ABSTAIN]: 'Yes / No / Abstain',
  [BallotFormat.SINGLE_CHOICE]: 'Single choice',
  [BallotFormat.MULTI_SELECT]: 'Multi-select (approval)',
};

export const OUTCOME_LABEL: Record<ProposalOutcome, string> = {
  [ProposalOutcome.PASSED]: 'Passed',
  [ProposalOutcome.REJECTED]: 'Rejected',
  [ProposalOutcome.NO_QUORUM]: 'No quorum',
  [ProposalOutcome.TIE]: 'Tie',
};

/** Global status pill classes from globals.css */
export const OUTCOME_CLS: Record<ProposalOutcome, string> = {
  [ProposalOutcome.PASSED]: 'status-active',
  [ProposalOutcome.REJECTED]: 'status-ended',
  [ProposalOutcome.NO_QUORUM]: 'status-pending',
  [ProposalOutcome.TIE]: 'status-upcoming',
};

/** Hex SHA-256 of a File, computed locally in the browser (WebCrypto). */
export async function sha256OfFile(file: File): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
