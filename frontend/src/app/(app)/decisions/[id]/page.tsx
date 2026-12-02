'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useAuthStore } from '@/lib/store/useAuthStore';
import { proposalsApi } from '@/lib/api/proposals';
import {
  BallotFormat,
  ElectionStatus,
  EligibilityCheckResponse,
  ProposalResultsResponse,
  ProposalVerification,
  ProposalWithDetails,
  SystemRole,
} from '@/lib/types/api';
import { CATEGORY_LABEL, FORMAT_LABEL, OUTCOME_CLS, OUTCOME_LABEL } from '@/lib/proposalLabels';
import { CountdownTimer } from '@/components/CountdownTimer';
import {
  AlertTriangle,
  Award,
  Check,
  CheckCircle,
  Copy,
  FileText,
  Info,
  Lock,
  MinusCircle,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import styles from './decision-detail.module.css';

const STATUS_LABEL: Record<ElectionStatus, string> = {
  [ElectionStatus.DRAFT]: 'Draft',
  [ElectionStatus.REGISTRATION]: 'Preparing',
  [ElectionStatus.UPCOMING]: 'Voting soon',
  [ElectionStatus.ACTIVE]: 'Voting open',
  [ElectionStatus.ENDED]: 'Decided',
  [ElectionStatus.CANCELLED]: 'Cancelled',
};

const STATUS_CLS: Record<ElectionStatus, string> = {
  [ElectionStatus.DRAFT]: 'status-pending',
  [ElectionStatus.REGISTRATION]: 'status-registration',
  [ElectionStatus.UPCOMING]: 'status-upcoming',
  [ElectionStatus.ACTIVE]: 'status-active',
  [ElectionStatus.ENDED]: 'status-ended',
  [ElectionStatus.CANCELLED]: 'status-ended',
};

type Toast = { message: string; type: 'success' | 'error' | 'info' } | null;

function CheckLine({ ok, children }: { ok: boolean | null | undefined; children: React.ReactNode }) {
  return (
    <li className={styles.check}>
      {ok === true ? (
        <CheckCircle size={16} className={styles.checkOk} aria-label="Pass" />
      ) : ok === false ? (
        <XCircle size={16} className={styles.checkBad} aria-label="Fail" />
      ) : (
        <MinusCircle size={16} className={styles.checkNeutral} aria-label="Not applicable" />
      )}
      <span>{children}</span>
    </li>
  );
}

export default function DecisionDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const { isAuthenticated, hasRole, employee } = useAuthStore();

  const [proposal, setProposal] = useState<ProposalWithDetails | null>(null);
  const [eligibility, setEligibility] = useState<EligibilityCheckResponse | null>(null);
  const [results, setResults] = useState<ProposalResultsResponse | null>(null);
  const [verification, setVerification] = useState<ProposalVerification | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isManaging, setIsManaging] = useState(false);

  const [selected, setSelected] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [lastReceipt, setLastReceipt] = useState<string[] | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 7000);
    return () => clearTimeout(t);
  }, [toast]);

  const loadData = useCallback(async () => {
    try {
      const data = await proposalsApi.getProposal(id);
      setProposal(data);
      if (isAuthenticated) {
        const elig = await proposalsApi.checkMyEligibility(id).catch(() => null);
        setEligibility(elig);
        if (data.status === ElectionStatus.ACTIVE || data.status === ElectionStatus.ENDED) {
          setResults(await proposalsApi.getResults(id).catch(() => null));
        }
      }
    } catch (err: any) {
      setToast({ message: err.message || 'Failed to load decision', type: 'error' });
    } finally {
      setIsLoading(false);
    }
  }, [id, isAuthenticated]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (isLoading || !proposal) {
    return (
      <div className={styles.loaderContainer}>
        <div className="spinner" />
      </div>
    );
  }

  // ── Derived state ────────────────────────────────────────────────────────
  const now = Date.now();
  const startMs = new Date(proposal.startDate).getTime();
  const endMs = new Date(proposal.endDate).getTime();
  let status = proposal.status;
  if (status === ElectionStatus.ACTIVE && endMs <= now) status = ElectionStatus.ENDED;

  const format = proposal.ballotFormat ?? BallotFormat.SINGLE_CHOICE;
  const isMulti = format === BallotFormat.MULTI_SELECT;
  const maxSel = isMulti ? (proposal.maxSelections ?? 1) : 1;

  // Backend returns `eligible`; older type field is `isEligible`.
  const isEligible = eligibility?.eligible ?? eligibility?.isEligible ?? false;
  const hasVoted = eligibility?.hasVoted ?? false;
  const canVote = isAuthenticated && isEligible && !hasVoted && status === ElectionStatus.ACTIVE;
  const showResults = !!results && (status === ElectionStatus.ENDED || hasVoted);

  const canManage =
    isAuthenticated &&
    (hasRole(SystemRole.SYSTEM_ADMIN) ||
      hasRole(SystemRole.ELECTION_ADMIN) ||
      proposal.createdByEmployeeId === employee?.id);

  const finalOutcome = proposal.outcome;
  const outcomeDetails = results?.outcome ?? null;

  const fmtDate = (iso: string) =>
    new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });

  // ── Handlers ────────────────────────────────────────────────────────────
  const toggle = (optionId: string) => {
    if (!canVote) return;
    setConfirming(false);
    if (!isMulti) {
      setSelected([optionId]);
      return;
    }
    setSelected((prev) =>
      prev.includes(optionId)
        ? prev.filter((x) => x !== optionId)
        : prev.length >= maxSel
          ? prev
          : [...prev, optionId],
    );
  };

  const submitVote = async () => {
    setIsSubmitting(true);
    try {
      const res = await proposalsApi.castVote(id, selected);
      setLastReceipt(res.txHashes);
      setSelected([]);
      setConfirming(false);
      setToast(
        res.complete
          ? { message: 'Your ballot has been recorded on the blockchain.', type: 'success' }
          : { message: 'Your ballot was only partially recorded. An administrator has been notified.', type: 'error' },
      );
      await loadData();
    } catch (err: any) {
      setToast({ message: err.message || 'Failed to cast vote', type: 'error' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const runVerify = async () => {
    setIsVerifying(true);
    try {
      setVerification(await proposalsApi.verify(id));
    } catch (err: any) {
      setToast({ message: err.message || 'Verification failed', type: 'error' });
    } finally {
      setIsVerifying(false);
    }
  };

  const changeStatus = async (next: ElectionStatus, confirmText: string) => {
    if (!window.confirm(confirmText)) return;
    setIsManaging(true);
    try {
      await proposalsApi.patchStatus(id, next);
      setToast({ message: 'Status updated.', type: 'success' });
      await loadData();
    } catch (err: any) {
      setToast({ message: err.message || 'Failed to update status', type: 'error' });
    } finally {
      setIsManaging(false);
    }
  };

  const copy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(text);
    setTimeout(() => setCopied(null), 1500);
  };

  const receipt = lastReceipt ?? verification?.myBallot?.txHashes ?? null;
  const selectedLabels = proposal.options.filter((o) => selected.includes(o.id)).map((o) => o.label);
  const winning = new Set(outcomeDetails?.winningOptionIds ?? []);
  const sortedResults = results ? [...results.options].sort((a, b) => b.votes - a.votes) : [];

  const countdownTarget =
    status === ElectionStatus.ACTIVE ? endMs / 1000 : startMs > now && status !== ElectionStatus.CANCELLED ? startMs / 1000 : null;

  return (
    <div className={`container ${styles.page}`}>
      <Link href="/decisions" className={styles.backLink}>
        ← Back to Decisions
      </Link>

      {/* ── Header ── */}
      <header className={`panel panel-pad ${styles.header}`}>
        <div className={styles.headerContent}>
          <div className={styles.pills}>
            <span className={`status ${STATUS_CLS[status]}`}>{STATUS_LABEL[status]}</span>
            {proposal.proposalCategory && (
              <span className="badge">{CATEGORY_LABEL[proposal.proposalCategory]}</span>
            )}
            <span className="badge">{FORMAT_LABEL[format]}</span>
            {finalOutcome && (
              <span className={`status ${OUTCOME_CLS[finalOutcome]}`}>{OUTCOME_LABEL[finalOutcome]}</span>
            )}
          </div>
          <h1 className={styles.title}>{proposal.title}</h1>
          {proposal.description && <p className={styles.desc}>{proposal.description}</p>}
        </div>
        <div className={styles.aside}>
          {countdownTarget && (
            <>
              <span className={styles.asideLabel}>
                {status === ElectionStatus.ACTIVE ? 'Voting ends in' : 'Voting starts in'}
              </span>
              <CountdownTimer targetTimestamp={countdownTarget} onExpire={loadData} />
            </>
          )}
          {status === ElectionStatus.ENDED && <p className={styles.asideLabel}>Voting has closed.</p>}
          {status === ElectionStatus.CANCELLED && <p className={styles.asideLabel}>This vote was cancelled.</p>}
        </div>
      </header>

      <div className={styles.layout}>
        <div className={styles.col}>
          {/* ── Outcome & Results ── */}
          {showResults && results && outcomeDetails && (
            <section className="panel panel-pad" aria-labelledby="results-heading">
              <h2 id="results-heading" className={styles.sectionTitle}>
                {outcomeDetails.final ? 'Official result' : 'Live tally (provisional)'}
              </h2>

              <div className={styles.outcomeBanner}>
                <div className={styles.outcomeHead}>
                  {outcomeDetails.final ? <Award size={18} /> : <Info size={18} />}
                  <p className={styles.outcomeTitle}>
                    {outcomeDetails.final ? '' : 'If voting closed now: '}
                    <span className={`status ${OUTCOME_CLS[outcomeDetails.outcome]}`}>
                      {OUTCOME_LABEL[outcomeDetails.outcome]}
                    </span>
                  </p>
                </div>
                <p className={styles.outcomeReason}>{outcomeDetails.reason}</p>
              </div>

              <div className={styles.meter}>
                <div className={styles.meterHead}>
                  <span>
                    Turnout: {results.turnout} of {results.eligibleCount} eligible ({outcomeDetails.turnoutPercent}%)
                  </span>
                  <span>Quorum {results.quorumPercent}%</span>
                </div>
                <div className={styles.track} role="img" aria-label={`Turnout ${outcomeDetails.turnoutPercent}%, quorum ${results.quorumPercent}%`}>
                  <div
                    className={`${styles.fill} ${outcomeDetails.quorumMet ? styles.fillWin : ''}`}
                    style={{ width: `${Math.min(100, outcomeDetails.turnoutPercent)}%` }}
                  />
                  <div className={styles.marker} style={{ left: `${results.quorumPercent}%` }} />
                </div>
              </div>

              {sortedResults.map((o) => (
                <div key={o.optionId} className={styles.resultRow}>
                  <div className={styles.resultHead}>
                    <span className={styles.resultLabel}>
                      {winning.has(o.optionId) && <Check size={14} style={{ color: 'var(--color-success)' }} />}
                      {o.label}
                    </span>
                    <span className={styles.resultStats}>
                      {o.votes.toLocaleString()} · {o.percentOfVoters}%
                    </span>
                  </div>
                  <div className={styles.track}>
                    <div
                      className={`${styles.fill} ${winning.has(o.optionId) ? styles.fillWin : ''}`}
                      style={{ width: `${Math.min(100, o.percentOfVoters)}%` }}
                    />
                    {format !== BallotFormat.YES_NO_ABSTAIN && (
                      <div className={styles.marker} style={{ left: `${results.thresholdPercent}%` }} title={`Threshold ${results.thresholdPercent}%`} />
                    )}
                  </div>
                </div>
              ))}
              <p className={styles.sectionHint} style={{ margin: '0.5rem 0 0' }}>
                Percentages are of voters who cast a ballot{isMulti ? ' (each voter may approve several options)' : ''}.
                {format === BallotFormat.YES_NO_ABSTAIN && ` Passing needs ${results.thresholdPercent}% of Yes+No votes; abstentions only count toward quorum.`}
                {' '}Counts are read live from the blockchain.
              </p>
            </section>
          )}

          {/* ── Ballot ── */}
          {(status === ElectionStatus.ACTIVE || hasVoted) && (
            <section className="panel panel-pad" aria-labelledby="ballot-heading">
              <h2 id="ballot-heading" className={styles.sectionTitle}>Your ballot</h2>

              {hasVoted ? (
                <div className={`${styles.notice} ${styles.noticeSuccess}`}>
                  <CheckCircle size={18} style={{ color: 'var(--color-success)', flexShrink: 0 }} />
                  <div>
                    <strong>Your vote is recorded on-chain.</strong> Your choices are not stored anywhere linked to your
                    identity, so they can't be shown here, not even to you.
                    {receipt && receipt.length > 0 ? (
                      <ul className={styles.txList}>
                        {receipt.map((tx) => (
                          <li key={tx} className={styles.txItem}>
                            <span className={styles.hash}>{tx}</span>
                            <button type="button" className={styles.copyBtn} onClick={() => copy(tx)} aria-label="Copy transaction hash">
                              {copied === tx ? <Check size={14} /> : <Copy size={14} />}
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <div style={{ marginTop: '0.4rem' }}>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={runVerify} disabled={isVerifying}>
                          Show my transaction receipts
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ) : !isAuthenticated ? (
                <p className={styles.sectionHint}>Sign in to vote.</p>
              ) : !isEligible ? (
                <div className={`${styles.notice} ${styles.noticeWarn}`}>
                  <AlertTriangle size={18} style={{ color: 'var(--color-warning)', flexShrink: 0 }} />
                  <span>You are not on the voter roll for this decision.</span>
                </div>
              ) : (
                <>
                  <p className={styles.sectionHint}>
                    {isMulti
                      ? `Select up to ${maxSel} option${maxSel > 1 ? 's' : ''} you approve of.`
                      : 'Select one option.'}{' '}
                    Ballots are final once submitted.
                  </p>
                  <div className={styles.options} role={isMulti ? 'group' : 'radiogroup'} aria-labelledby="ballot-heading">
                    {proposal.options.map((o) => {
                      const isSel = selected.includes(o.id);
                      const atLimit = isMulti && !isSel && selected.length >= maxSel;
                      return (
                        <label
                          key={o.id}
                          className={`${styles.option} ${isSel ? styles.optionSelected : ''} ${atLimit ? styles.optionDisabled : ''}`}
                        >
                          <input
                            type={isMulti ? 'checkbox' : 'radio'}
                            name="ballot"
                            checked={isSel}
                            disabled={!canVote || atLimit || isSubmitting}
                            onChange={() => toggle(o.id)}
                          />
                          <span className={styles.optionText}>
                            <span className={styles.optionLabel}>{o.label}</span>
                            {o.description && <span className={styles.optionDesc}>{o.description}</span>}
                          </span>
                        </label>
                      );
                    })}
                  </div>

                  {!confirming ? (
                    <div className={styles.ballotFooter}>
                      <span className={styles.selectionCount}>
                        {isMulti ? `${selected.length} / ${maxSel} selected` : selected.length ? '1 selected' : 'Nothing selected'}
                      </span>
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={selected.length === 0}
                        onClick={() => setConfirming(true)}
                      >
                        Review ballot
                      </button>
                    </div>
                  ) : (
                    <div className={styles.confirmBox} role="alertdialog" aria-label="Confirm your ballot">
                      <strong>Submit this ballot?</strong>
                      <ul>
                        {selectedLabels.map((l) => (
                          <li key={l}>{l}</li>
                        ))}
                      </ul>
                      <div className={styles.confirmActions}>
                        <button type="button" className="btn btn-primary" onClick={submitVote} disabled={isSubmitting}>
                          {isSubmitting ? 'Recording on-chain…' : 'Confirm & submit'}
                        </button>
                        <button type="button" className="btn btn-ghost" onClick={() => setConfirming(false)} disabled={isSubmitting}>
                          Change
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </section>
          )}

          {/* ── Proposal document ── */}
          <section className="panel panel-pad" aria-labelledby="doc-heading">
            <h2 id="doc-heading" className={styles.sectionTitle}>
              <FileText size={16} style={{ verticalAlign: '-3px', marginRight: 6 }} />
              Proposal
            </h2>
            {proposal.onChainElectionId && (
              <p className={styles.sectionHint}>
                <Lock size={12} style={{ verticalAlign: '-1px' }} /> Frozen at publish. Its hash is anchored on-chain.
              </p>
            )}
            <p className={styles.body}>{proposal.body}</p>

            {status !== ElectionStatus.ACTIVE && !hasVoted && proposal.options.length > 0 && (
              <>
                <h3 className={styles.sectionTitle} style={{ marginTop: '1.25rem', fontSize: '0.9rem' }}>Options</h3>
                <div className={styles.options}>
                  {proposal.options.map((o) => (
                    <div key={o.id} className={`${styles.option} ${styles.optionDisabled}`}>
                      <span className={styles.optionText}>
                        <span className={styles.optionLabel}>{o.label}</span>
                        {o.description && <span className={styles.optionDesc}>{o.description}</span>}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}

            {proposal.attachments && proposal.attachments.length > 0 && (
              <ul className={styles.attachments}>
                {proposal.attachments.map((a) => (
                  <li key={a.sha256 + a.name} className={styles.attachment}>
                    <a href={a.url} target="_blank" rel="noopener noreferrer">{a.name}</a>
                    <span className={styles.hash}>sha256 {a.sha256}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className={styles.col}>
          {/* ── Rules ── */}
          <section className="panel panel-pad" aria-labelledby="rules-heading">
            <h2 id="rules-heading" className={styles.sectionTitle}>Decision rules</h2>
            <dl className={styles.dl}>
              <dt>Ballot</dt>
              <dd>{FORMAT_LABEL[format]}{isMulti ? ` (up to ${maxSel})` : ''}</dd>
              <dt>Quorum</dt>
              <dd>{proposal.quorumPercent ?? 0}% of eligible voters</dd>
              <dt>Threshold</dt>
              <dd>
                {proposal.thresholdPercent ?? 50}%
                {format === BallotFormat.YES_NO_ABSTAIN ? ' of Yes+No' : format === BallotFormat.MULTI_SELECT ? ' approval per option' : ' of ballots'}
              </dd>
              <dt>Opens</dt>
              <dd>{fmtDate(proposal.startDate)}</dd>
              <dt>Closes</dt>
              <dd>{fmtDate(proposal.endDate)}</dd>
              {proposal.eligibleCountAtPublish !== null && (
                <>
                  <dt>Eligible</dt>
                  <dd>{proposal.eligibleCountAtPublish} (frozen on-chain)</dd>
                </>
              )}
            </dl>
          </section>

          {/* ── Verification ── */}
          <section className="panel panel-pad" aria-labelledby="verify-heading">
            <h2 id="verify-heading" className={styles.sectionTitle}>
              <ShieldCheck size={16} style={{ verticalAlign: '-3px', marginRight: 6 }} />
              Integrity
            </h2>
            {!proposal.onChainElectionId ? (
              <p className={styles.sectionHint} style={{ margin: 0 }}>
                The document, options and rules will be anchored on-chain when voting opens.
              </p>
            ) : (
              <>
                <dl className={styles.dl}>
                  <dt>On-chain ID</dt>
                  <dd>#{proposal.onChainElectionId}</dd>
                  {proposal.documentHash && (
                    <>
                      <dt>Doc hash</dt>
                      <dd className={styles.hash}>{proposal.documentHash}</dd>
                    </>
                  )}
                </dl>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  style={{ marginTop: '0.85rem' }}
                  onClick={runVerify}
                  disabled={isVerifying}
                >
                  {isVerifying ? 'Checking the chain…' : verification ? 'Re-verify' : 'Verify against blockchain'}
                </button>
                {verification && verification.published && (
                  <ul className={styles.checks}>
                    <CheckLine ok={verification.documentHash.matches}>
                      Proposal document matches the hash anchored on-chain
                    </CheckLine>
                    <CheckLine ok={verification.rulesMatchDatabase}>
                      Quorum, threshold, format and eligible count match the on-chain manifest
                    </CheckLine>
                    <CheckLine ok={verification.allOptionsMatch}>
                      All {verification.options?.length ?? 0} options match their on-chain ballot slots
                    </CheckLine>
                    <CheckLine ok={verification.turnout?.matches}>
                      Turnout: {verification.turnout?.chain ?? 'n/a'} distinct voters on-chain vs{' '}
                      {verification.turnout?.database} in the voter roll
                    </CheckLine>
                  </ul>
                )}
              </>
            )}
          </section>

          {/* ── Management ── */}
          {canManage && (status === ElectionStatus.DRAFT || status === ElectionStatus.UPCOMING || status === ElectionStatus.ACTIVE) && (
            <section className="panel panel-pad" aria-labelledby="manage-heading">
              <h2 id="manage-heading" className={styles.sectionTitle}>Manage</h2>
              <p className={styles.sectionHint}>
                {status === ElectionStatus.ACTIVE
                  ? 'Ending early finalizes the result with the ballots cast so far.'
                  : 'Voting opens automatically at the scheduled time. Opening freezes the voter roll, document and rules on-chain.'}
              </p>
              <div className={styles.manageActions}>
                {status !== ElectionStatus.ACTIVE && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={isManaging}
                    onClick={() =>
                      changeStatus(ElectionStatus.ACTIVE, 'Open voting now? The proposal can no longer be edited afterwards.')
                    }
                  >
                    Open voting now
                  </button>
                )}
                {status === ElectionStatus.ACTIVE && (
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={isManaging}
                    onClick={() => changeStatus(ElectionStatus.ENDED, 'End voting now and finalize the result?')}
                  >
                    End voting now
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  disabled={isManaging}
                  onClick={() => changeStatus(ElectionStatus.CANCELLED, 'Cancel this decision vote? This cannot be undone.')}
                >
                  Cancel vote
                </button>
              </div>
            </section>
          )}
        </aside>
      </div>

      {toast && (
        <div className="toast-container">
          <div className={`toast toast-${toast.type}`} role="status">
            {toast.type === 'success' && <CheckCircle size={18} style={{ color: 'var(--color-success)' }} />}
            {toast.type === 'error' && <AlertTriangle size={18} style={{ color: 'var(--color-danger)' }} />}
            {toast.type === 'info' && <Info size={18} style={{ color: 'var(--color-accent)' }} />}
            <span>{toast.message}</span>
          </div>
        </div>
      )}
    </div>
  );
}
