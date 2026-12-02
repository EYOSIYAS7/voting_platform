'use client';

import { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import { proposalsApi } from '@/lib/api/proposals';
import { ElectionStatus, Proposal, ProposalCategory, SystemRole } from '@/lib/types/api';
import { useAuthStore } from '@/lib/store/useAuthStore';
import { ElectionCard } from '@/components/ElectionCard';
import { LoginModal } from '@/components/LoginModal';
import { CATEGORY_LABEL } from '@/lib/proposalLabels';
import { Gavel, LogIn, AlertCircle, Plus } from 'lucide-react';
import styles from '../elections/elections.module.css';

type StatusFilter = 'All' | 'ACTIVE' | 'UPCOMING' | 'DRAFT' | 'ENDED';
type CategoryFilter = 'All' | ProposalCategory;

export default function DecisionsPage() {
  const { isAuthenticated, isInitialized, hasRole } = useAuthStore();
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('All');
  const [loginModalOpen, setLoginModalOpen] = useState(false);

  const canCreate = hasRole(SystemRole.ELECTION_ADMIN) || hasRole(SystemRole.SYSTEM_ADMIN);

  useEffect(() => {
    if (!isInitialized) return;
    if (!isAuthenticated) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError(null);
    proposalsApi
      .getMyProposals()
      .then(setProposals)
      .catch((err) => setError(err.message || 'Failed to load decision votes'))
      .finally(() => setIsLoading(false));
  }, [isAuthenticated, isInitialized]);

  // Same client-side time normalization as the elections list
  const normalized = useMemo(() => {
    const now = new Date();
    return proposals.map((p) => {
      const end = new Date(p.endDate);
      const start = new Date(p.startDate);
      if (p.status === ElectionStatus.ACTIVE && now >= end) return { ...p, status: ElectionStatus.ENDED };
      if (p.status === ElectionStatus.UPCOMING && now >= start && now < end) return { ...p, status: ElectionStatus.ACTIVE };
      return p;
    });
  }, [proposals]);

  const filtered = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return normalized.filter((p) => {
      const matchesSearch =
        p.title.toLowerCase().includes(q) || (p.description || '').toLowerCase().includes(q);
      const matchesStatus = statusFilter === 'All' || p.status === (statusFilter as ElectionStatus);
      const matchesCategory = categoryFilter === 'All' || p.proposalCategory === categoryFilter;
      return matchesSearch && matchesStatus && matchesCategory;
    });
  }, [normalized, searchQuery, statusFilter, categoryFilter]);

  const counts = useMemo(() => {
    const c = { ACTIVE: 0, UPCOMING: 0, DRAFT: 0, ENDED: 0, PASSED: 0 };
    normalized.forEach((p) => {
      if (p.status in c) c[p.status as keyof typeof c] += 1;
      if (p.outcome === 'PASSED') c.PASSED += 1;
    });
    return c;
  }, [normalized]);

  const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
    { value: 'All', label: 'All' },
    { value: 'ACTIVE', label: 'Open' },
    { value: 'UPCOMING', label: 'Upcoming' },
    { value: 'DRAFT', label: 'Draft' },
    { value: 'ENDED', label: 'Decided' },
  ];

  return (
    <div className="container">
      <div className="page-head">
        <div>
          <h1>Decision Votes</h1>
          <p>Project, procurement, budget and policy decisions you are eligible to vote on.</p>
        </div>
        {canCreate && (
          <Link
            href="/create-decision"
            className="btn btn-primary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
          >
            <Plus size={16} /> New decision
          </Link>
        )}
      </div>

      {!isAuthenticated && isInitialized ? (
        <div className="empty-state" style={{ maxWidth: 460, margin: '3rem auto', textAlign: 'center' }}>
          <div style={{ marginBottom: '1rem', color: 'var(--color-primary)' }}>
            <Gavel size={48} />
          </div>
          <h3>Authentication Required</h3>
          <p>Sign in with your employee credentials to see the decisions you can vote on.</p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setLoginModalOpen(true)}
            style={{ marginTop: '1.25rem', display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}
          >
            <LogIn size={16} /> Sign In
          </button>
        </div>
      ) : (
        <>
          <div className="stat-row">
            <div className="stat">
              <span>Eligible</span>
              <strong>{isLoading ? '—' : proposals.length}</strong>
            </div>
            <div className="stat">
              <span>Open</span>
              <strong>{isLoading ? '—' : counts.ACTIVE}</strong>
            </div>
            <div className="stat">
              <span>Upcoming / Draft</span>
              <strong>{isLoading ? '—' : counts.UPCOMING + counts.DRAFT}</strong>
            </div>
            <div className="stat">
              <span>Decided</span>
              <strong>{isLoading ? '—' : counts.ENDED}</strong>
            </div>
            <div className="stat">
              <span>Passed</span>
              <strong>{isLoading ? '—' : counts.PASSED}</strong>
            </div>
          </div>

          <div className={styles.toolbar}>
            <div className={styles.filters} role="tablist" aria-label="Filter by status">
              {STATUS_FILTERS.map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  className={`${styles.filterBtn} ${statusFilter === value ? styles.filterBtnActive : ''}`}
                  onClick={() => setStatusFilter(value)}
                >
                  {label}
                </button>
              ))}
            </div>

            <select
              aria-label="Filter by category"
              className="form-input"
              style={{ maxWidth: 170, fontSize: '0.85rem' }}
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as CategoryFilter)}
            >
              <option value="All">All categories</option>
              {Object.values(ProposalCategory).map((c) => (
                <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>
              ))}
            </select>

            <div className={styles.searchWrapper}>
              <input
                type="search"
                aria-label="Search decisions"
                placeholder="Search decisions..."
                className={`form-input ${styles.searchInput}`}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          {isLoading ? (
            <div className={styles.loaderContainer}>
              <div className="spinner" />
            </div>
          ) : error ? (
            <div className="empty-state">
              <AlertCircle size={32} style={{ color: 'var(--color-danger)', marginBottom: '0.5rem' }} />
              <h3>Failed to load decisions</h3>
              <p>{error}</p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="empty-state">
              {proposals.length === 0 ? (
                <>
                  <h3>No decision votes yet</h3>
                  <p>When a decision is put to a vote that you are eligible for, it will appear here.</p>
                </>
              ) : (
                <>
                  <h3>No matching decisions</h3>
                  <p>Try clearing your search or choosing a different filter.</p>
                </>
              )}
            </div>
          ) : (
            <div className={styles.list}>
              {filtered.map((p) => (
                <ElectionCard key={p.id} election={p} href={`/decisions/${p.id}`} />
              ))}
            </div>
          )}
        </>
      )}

      <LoginModal isOpen={loginModalOpen} onClose={() => setLoginModalOpen(false)} />
    </div>
  );
}
