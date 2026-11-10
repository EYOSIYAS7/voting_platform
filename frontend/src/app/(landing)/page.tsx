"use client";

import Link from "next/link";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/lib/store/useAuthStore";
import { LoginModal } from "@/components/LoginModal";
import styles from "./landing.module.css";

const INVARIANTS = [
  {
    code: "INV-01",
    title: "Decoupled Identity & Absolute Secrecy",
    body: "Database records store only participation flags (hasVoted: true, votedAt). Zero foreign keys or logs connect an employee to their candidate selection.",
  },
  {
    code: "INV-02",
    title: "Immutable EVM Blockchain Ledger",
    body: "Every ballot cast is signed into an immutable block on Hyperledger Besu. Once written, tallies cannot be altered, forged, deleted, or backdated.",
  },
  {
    code: "INV-03",
    title: "Zero-Gas Relayer Pattern",
    body: "Employees sign in with enterprise credentials without browser wallets or gas tokens. Server relayer wallets sign transactions with in-memory mutex nonce serialization.",
  },
  {
    code: "INV-04",
    title: "Hierarchical Eligibility Engine",
    body: "Dynamic directorates, divisions, and rank positions govern voter rolls. Non-destructive upsert ensures eligible participants are verified without risking active ballots.",
  },
];

const STEPS = [
  {
    num: "01",
    label: "Institutional Authentication",
    desc: "Sign in with verified INSA credentials. The authorization engine validates your active organizational unit and assigned position rank.",
  },
  {
    num: "02",
    label: "Eligibility Verification",
    desc: "The system matches your profile against election rules (unit scope, tenure requirements, rank thresholds) to unlock eligible ballots.",
  },
  {
    num: "03",
    label: "Zero-Gas Ledger Commit",
    desc: "Your candidate choice is sealed on Hyperledger Besu via our relayer. An opaque cryptographic voterRef is emitted without linking your identity to your vote.",
  },
];

const DOCS_URL = process.env.NEXT_PUBLIC_DOCS_URL || "http://localhost:3002";

export default function LandingPage() {
  const router = useRouter();
  const { isAuthenticated, logout } = useAuthStore();
  const [mounted, setMounted] = useState(false);
  const [loginModalOpen, setLoginModalOpen] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const handleStartVoting = () => {
    if (isAuthenticated) {
      router.push("/dashboard");
    } else {
      setLoginModalOpen(true);
    }
  };

  return (
    <div className={styles.root}>
      {/* ── Top bar ── */}
      <header className={styles.topbar}>
        <div className={styles.brand}>
          <img src="/LOGO.png" alt="INSA Logo" className={styles.brandLogo} />
        </div>
        <nav className={styles.topNav} aria-label="Portal Navigation">
          <a
            href={DOCS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.topLink}
          >
            Documentation
          </a>
          {isAuthenticated ? (
            <>
              <Link href="/dashboard" className={styles.topLink}>
                Dashboard
              </Link>
              <button
                type="button"
                onClick={logout}
                className={styles.signOutBtn}
              >
                Sign Out
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setLoginModalOpen(true)}
              className={styles.signInBtn}
            >
              Employee Sign In
            </button>
          )}
        </nav>
      </header>

      <main id="main">
        {/* ── Hero Section ── */}
        <section
          className={`${styles.hero} ${mounted ? styles.heroVisible : ""}`}
          aria-labelledby="hero-heading"
        >
          <div className={styles.heroContentGrid}>
            {/* Left Column: Text & Actions */}
            <div className={styles.heroTextCol}>
              <h1 id="hero-heading" className={styles.heroTitle}>
                Internal Institutional Elections,
                <br />
                <em>Anchored by Blockchain.</em>
              </h1>

              <p className={styles.heroSub}>
                Cryptographically secured digital voting engineered for the Information
                Network Security Administration (INSA). Pairing enterprise zero-gas credentials
                with an immutable EVM-compatible ledger—guaranteeing provable fairness, absolute
                ballot secrecy, and mathematical auditability.
              </p>

              <div className={styles.heroCtas}>
                <button
                  type="button"
                  id="cta-start-voting"
                  className={styles.ctaPrimary}
                  onClick={handleStartVoting}
                >
                  Enter Voter Portal
                </button>
              </div>

              <div
                className={styles.heroStats}
                role="list"
                aria-label="Platform specifications"
              >
                {[
                  { val: "Besu 1337", label: "Ledger Network" },
                  { val: "Zero-Gas", label: "Server Relayer" },
                  { val: "Zero PII", label: "On-Chain Boundary" },
                  { val: "100%", label: "Tamper-Evident" },
                ].map(({ val, label }) => (
                  <div key={label} className={styles.heroStat} role="listitem">
                    <strong>{val}</strong>
                    <span>{label}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Column: Ledger Proof Stage */}
            <div className={styles.heroVisualStage} aria-hidden="true">
              <div className={styles.stageCardPrimary}>
                <div className={styles.stageCardHeader}>
                  <div className={styles.stageLedgerBadge}>
                    <span className={styles.stageLedgerDot} />
                    Besu Node Consensus Online
                  </div>
                  <span className={styles.stageBlockNum}>Block #519,420</span>
                </div>

                <div className={styles.stageImageWrap}>
                  <img
                    src="/voting2.jpg"
                    alt="Cryptographic ballot submission on the Besu blockchain"
                    className={styles.stageImage}
                  />
                  <div className={styles.stageImageOverlay} />
                </div>

                <div className={styles.stageCardFooter}>
                  <div className={styles.stageMeta}>
                    <span className={styles.stageMetaTitle}>
                      Ballot Secrecy Protocol
                    </span>
                    <span className={styles.stageMetaHash}>
                      voterRef = keccak256(employeeId)
                    </span>
                  </div>
                  <div className={styles.stageVerifyTag}>
                    Cryptographically Sealed
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── Architecture & Security Invariants ── */}
        <section className={styles.features} aria-labelledby="features-heading">
          <div className={styles.sectionHeader}>
            <span className={styles.sectionTag}>Core System Architecture</span>
            <h2 id="features-heading">Engineered for Sovereign Integrity</h2>
            <p>
              Dual-layer architecture isolates employee PII in secure PostgreSQL storage
              while committing immutable tallies to private blockchain consensus.
            </p>
          </div>

          <div className={styles.featureGrid} role="list">
            {INVARIANTS.map((inv) => (
              <article
                key={inv.code}
                className={styles.featureCard}
                role="listitem"
              >
                <span className={styles.invariantCode}>{inv.code}</span>
                <h3>{inv.title}</h3>
                <p>{inv.body}</p>
              </article>
            ))}
          </div>
        </section>

        {/* ── How It Works ── */}
        <section className={styles.howItWorks} aria-labelledby="how-heading">
          <div className={styles.howInner}>
            <div className={styles.howText}>
              <span className={styles.sectionTag}>Voting Workflow</span>
              <h2 id="how-heading">
                From Enterprise Identity
                <br />
                to Immutable Ballot
              </h2>
              <p>
                Participation takes three verified steps. Employees vote seamlessly
                without managing private keys or purchasing gas, while the ledger guarantees
                their ballot is mathematically tamper-proof.
              </p>
              <button
                type="button"
                className={styles.ctaPrimary}
                onClick={handleStartVoting}
                style={{ marginTop: "1.5rem" }}
              >
                Access Ballots
              </button>
            </div>
            <ol className={styles.stepsList} aria-label="How institutional voting works">
              {STEPS.map((s) => (
                <li key={s.num} className={styles.stepItem}>
                  <span className={styles.stepNum} aria-hidden="true">
                    {s.num}
                  </span>
                  <div>
                    <strong>{s.label}</strong>
                    <p>{s.desc}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ── Access Portal ── */}
        <section className={styles.dualCta} aria-labelledby="cta-heading">
          <div className={styles.singleGrid}>
            <div className={styles.dualCard}>
              <span className={styles.portalTag}>Employee Portal</span>
              <h3 id="cta-heading">Voter Dashboard</h3>
              <p>
                Browse active elections, review vetted candidate nominations,
                and cast verified on-chain ballots within your organizational unit.
              </p>
              <button
                type="button"
                onClick={handleStartVoting}
                className={styles.portalActionBtn}
              >
                Sign In to Vote →
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* ── Footer ── */}
      <footer className={styles.footer}>
        <div className={styles.footerContent}>
          <span>
            <strong>Information Network Security Administration (INSA)</strong> ·
            Internal Blockchain Voting Platform
          </span>
          <span className={styles.footerTech}>
            Hyperledger Besu Consortium · PostgreSQL 16 · Zero-Gas Relayer
          </span>
        </div>
      </footer>

      {/* Login Modal */}
      <LoginModal
        isOpen={loginModalOpen}
        onClose={() => setLoginModalOpen(false)}
        onSuccess={() => router.push("/dashboard")}
      />
    </div>
  );
}
