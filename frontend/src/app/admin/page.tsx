'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/lib/store/useAuthStore';
import { SystemRole } from '@/lib/types/api';
import { LoginModal } from '@/components/LoginModal';
import styles from './admin-landing.module.css';

const DOCS_URL = process.env.NEXT_PUBLIC_DOCS_URL || 'http://localhost:3002';

export default function AdminLandingPage() {
  const router = useRouter();
  const { isAuthenticated, isInitialized, hasRole, logout } = useAuthStore();
  const [isLoginOpen, setIsLoginOpen] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // If already logged in as SYSTEM_ADMIN, redirect to /admin/dashboard
  useEffect(() => {
    if (isInitialized && isAuthenticated) {
      if (hasRole(SystemRole.SYSTEM_ADMIN)) {
        router.replace('/admin/dashboard');
      }
    }
  }, [isInitialized, isAuthenticated, hasRole, router]);

  const handleLoginSuccess = () => {
    const currentRoles = useAuthStore.getState().roles;
    const isSysAdmin = currentRoles.some((r) => r.role === SystemRole.SYSTEM_ADMIN);

    if (isSysAdmin) {
      router.push('/admin/dashboard');
    } else {
      logout();
      setAuthError(
        'Access Denied: Your account does not have System Administrator privileges. Employee accounts must access the internal Voter Portal.'
      );
    }
  };

  return (
    <div className={styles.page}>
      {/* Top Header */}
      <header className={styles.topbar}>
        <div className={styles.brand}>
          <img src="/LOGO.png" alt="INSA Logo" className={styles.brandLogo} />
          <span className={styles.brandDivider}>/</span>
          <span className={styles.brandSubtitle}>System Administration</span>
        </div>

        <div className={styles.topbarRight}>
          <span className={styles.networkStatus}>
            <span className={styles.statusDot} />
            <span className={styles.statusLabel}>Ledger Node: Active</span>
          </span>
          <a
            href={DOCS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.voterLink}
          >
            Documentation ↗
          </a>
          <Link href="/" className={styles.voterLink}>
            Voter Portal →
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className={styles.main}>
        <div className={styles.contentWrap}>
          <h1 className={styles.title}>
            Internal Electoral Governance &<br />
            Cryptographic Ledger Console
          </h1>

          <p className={styles.subtitle}>
            Administrative command center for the Information Network Security Administration (INSA).
            Enforce organizational unit eligibility, provision employee identities, and anchor
            provably fair digital elections directly to an immutable enterprise blockchain.
          </p>

          {/* Authentication Error Banner */}
          {authError && (
            <div className={styles.errorAlert} role="alert">
              <div>
                <strong className={styles.errorTitle}>Access Restricted</strong>
                <p className={styles.errorDesc}>{authError}</p>
              </div>
            </div>
          )}

          {/* Sign In CTA */}
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.loginBtn}
              onClick={() => {
                setAuthError(null);
                setIsLoginOpen(true);
              }}
            >
              Sign In with Administrative Credentials
            </button>
            <p className={styles.loginHint}>
              Access is strictly restricted to designated SYSTEM_ADMIN credentials. All administrative sessions are cryptographically audited.
            </p>
          </div>

          {/* Architecture & Governance Pillars (Textured, restrained cards, no icon clutter) */}
          <div className={styles.grid}>
            <div className={styles.card}>
              <span className={styles.cardIndex}>01</span>
              <h2 className={styles.cardTitle}>Organizational Scoping</h2>
              <p className={styles.cardDesc}>
                Maintain directorates, divisions, departments, and position ranks in the secure PostgreSQL registry. Dynamically evaluate voter and candidate eligibility based on organizational hierarchy.
              </p>
            </div>

            <div className={styles.card}>
              <span className={styles.cardIndex}>02</span>
              <h2 className={styles.cardTitle}>Identity & Zero-Gas Relaying</h2>
              <p className={styles.cardDesc}>
                Manage employee authentication with enterprise RBAC. Cast votes via a secure server relayer wallet, decoupling employee identity from on-chain ballots to guarantee absolute secrecy.
              </p>
            </div>

            <div className={styles.card}>
              <span className={styles.cardIndex}>03</span>
              <h2 className={styles.cardTitle}>Immutable Blockchain Ledger</h2>
              <p className={styles.cardDesc}>
                Audit real-time tallies and voter participation commitments on Hyperledger Besu. Ballots cannot be modified, re-ordered, or forged by any administrator once signed.
              </p>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className={styles.footer}>
        <div className={styles.footerContent}>
          <span className={styles.footerBrand}>
            Information Network Security Administration · Institutional Election Security
          </span>
          <span className={styles.footerNotice}>
            Notice: Internal system only. Unauthorized access attempts are monitored and recorded.
          </span>
        </div>
      </footer>

      {/* Login Modal */}
      <LoginModal
        isOpen={isLoginOpen}
        onClose={() => setIsLoginOpen(false)}
        onSuccess={handleLoginSuccess}
      />
    </div>
  );
}
