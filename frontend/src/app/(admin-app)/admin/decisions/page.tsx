'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { proposalsApi } from '@/lib/api/proposals';
import { ElectionStatus, Proposal } from '@/lib/types/api';
import { CATEGORY_LABEL, FORMAT_LABEL, OUTCOME_CLS, OUTCOME_LABEL } from '@/lib/proposalLabels';
import { Search } from 'lucide-react';
import styles from '../elections/admin-elections.module.css';

const STATUS_LABELS: Record<ElectionStatus, string> = {
  [ElectionStatus.DRAFT]: 'Draft',
  [ElectionStatus.REGISTRATION]: 'Registration',
  [ElectionStatus.UPCOMING]: 'Upcoming',
  [ElectionStatus.ACTIVE]: 'Open',
  [ElectionStatus.ENDED]: 'Closed',
  [ElectionStatus.CANCELLED]: 'Cancelled',
};

const STATUS_CLASSES: Record<ElectionStatus, string> = {
  [ElectionStatus.DRAFT]: 'status-pending',
  [ElectionStatus.REGISTRATION]: 'status-registration',
  [ElectionStatus.UPCOMING]: 'status-upcoming',
  [ElectionStatus.ACTIVE]: 'status-active',
  [ElectionStatus.ENDED]: 'status-ended',
  [ElectionStatus.CANCELLED]: 'status-ended',
};

type StatusFilter = 'All' | ElectionStatus;

export default function AdminDecisionsAuditPage() {
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<StatusFilter>('All');

  useEffect(() => {
    async function loadProposals() {
      try {
        setIsLoading(true);
        const data = await proposalsApi.getProposals();
        setProposals(data);
      } finally {
        setIsLoading(false);
      }
    }
    loadProposals();
  }, []);

  const filteredProposals = useMemo(() => {
    return proposals.filter((e) => {
      const matchesSearch =
        e.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (e.description || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (e.id || '').toLowerCase().includes(searchQuery.toLowerCase());
      const matchesFilter = activeFilter === 'All' || e.status === activeFilter;
      return matchesSearch && matchesFilter;
    });
  }, [proposals, searchQuery, activeFilter]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { All: proposals.length };
    Object.values(ElectionStatus).forEach((st) => {
      c[st] = proposals.filter((e) => e.status === st).length;
    });
    return c;
  }, [proposals]);

  const FILTERS: { value: StatusFilter; label: string }[] = [
    { value: 'All', label: `All (${counts.All || 0})` },
    { value: ElectionStatus.ACTIVE, label: `Open (${counts[ElectionStatus.ACTIVE] || 0})` },
    { value: ElectionStatus.REGISTRATION, label: `Registration (${counts[ElectionStatus.REGISTRATION] || 0})` },
    { value: ElectionStatus.UPCOMING, label: `Upcoming (${counts[ElectionStatus.UPCOMING] || 0})` },
    { value: ElectionStatus.ENDED, label: `Closed (${counts[ElectionStatus.ENDED] || 0})` },
  ];

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <h1 className={styles.title}>Decision Ledger Audit</h1>
        <p className={styles.subtitle}>
          Project, procurement, budget and policy votes across the organization. Each decision&apos;s document, rules and tally are verifiable on-chain.
        </p>
      </header>

      {/* Toolbar */}
      <div className={styles.toolbar}>
        <div className={styles.filterTabs}>
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              className={`${styles.filterBtn} ${activeFilter === f.value ? styles.filterBtnActive : ''}`}
              onClick={() => setActiveFilter(f.value)}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className={styles.searchWrap}>
          <Search size={16} className={styles.searchIcon} />
          <input
            type="search"
            className={`form-input ${styles.searchInput}`}
            placeholder="Search by title, description or ID..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      {/* Table Panel */}
      <div className={styles.tablePanel}>
        <div className={styles.tableWrapper}>
          {isLoading ? (
            <div style={{ padding: '3.5rem', display: 'flex', justifyContent: 'center' }}>
              <div className="spinner" />
            </div>
          ) : filteredProposals.length === 0 ? (
            <div className={styles.emptyState}>
              <p>No decision votes found matching the selected filters.</p>
            </div>
          ) : (
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Decision</th>
                  <th>Category / Ballot</th>
                  <th>Lifecycle Status</th>
                  <th>Voting Window</th>
                  <th>Outcome</th>
                  <th>Ledger Record</th>
                  <th style={{ textAlign: 'right' }}>Audit</th>
                </tr>
              </thead>
              <tbody>
                {filteredProposals.map((proposal) => (
                  <tr key={proposal.id}>
                    <td>
                      <span className={styles.electionTitle}>{proposal.title}</span>
                      {proposal.description && (
                        <span style={{ fontSize: '0.75rem', color: 'var(--color-text-3)', display: 'block' }}>
                          {proposal.description.slice(0, 65)}...
                        </span>
                      )}
                    </td>
                    <td>
                      <span className={styles.typeBadge}>
                        {proposal.proposalCategory ? CATEGORY_LABEL[proposal.proposalCategory] : '—'}
                      </span>
                      {proposal.ballotFormat && (
                        <span style={{ fontSize: '0.72rem', color: 'var(--color-text-3)', display: 'block', marginTop: 2 }}>
                          {FORMAT_LABEL[proposal.ballotFormat]}
                        </span>
                      )}
                    </td>
                    <td>
                      <span className={`status ${STATUS_CLASSES[proposal.status]}`}>
                        {STATUS_LABELS[proposal.status]}
                      </span>
                    </td>
                    <td style={{ fontSize: '0.8rem' }}>
                      {new Date(proposal.startDate).toLocaleDateString()} –{' '}
                      {new Date(proposal.endDate).toLocaleDateString()}
                    </td>
                    <td>
                      {proposal.outcome ? (
                        <span className={`status ${OUTCOME_CLS[proposal.outcome]}`}>
                          {OUTCOME_LABEL[proposal.outcome]}
                        </span>
                      ) : (
                        <span style={{ fontSize: '0.8rem', color: 'var(--color-text-3)' }}>—</span>
                      )}
                    </td>
                    <td>
                      {proposal.onChainElectionId ? (
                        <span className={styles.onChainBadge}>
                          On-Chain #{proposal.onChainElectionId}
                        </span>
                      ) : (
                        <span className={styles.offChainBadge}>Off-Chain (Draft)</span>
                      )}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <Link
                        href={`/decisions/${proposal.id}`}
                        className="btn btn-ghost btn-sm"
                        title="Open decision and integrity checks"
                      >
                        Inspect
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

