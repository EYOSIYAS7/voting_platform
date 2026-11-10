'use client';

import { ShieldCheck, FileCheck, Search, Calculator, Check, ArrowRight, ExternalLink } from 'lucide-react';

export function VerificationHierarchy() {
  const tiers = [
    {
      tier: 'Tier 1',
      title: 'Voter Receipt Proof',
      target: 'Individual Voter',
      input: 'txHash receipt held by voter',
      check: 'Inspect Block Explorer / JSON-RPC receipt',
      assertion: 'Status == 0x1 (Mined Successfully)',
      guarantee: 'Proof of inclusion in immutable EVM block without revealing candidate choice.',
      icon: Search,
      badge: 'border-blue-500/30 bg-blue-950/20 text-blue-400',
    },
    {
      tier: 'Tier 2',
      title: 'Mathematical Reconciliation',
      target: 'Auditor & Public',
      input: 'getElection(id) & getCandidate(id, slot)',
      check: 'Sum individual candidate voteCount tallies',
      assertion: '∑ candidateVotes == totalVotes',
      guarantee: 'Zero mathematical variance across on-chain slots; no uncounted or phantom ballots.',
      icon: Calculator,
      badge: 'border-purple-500/30 bg-purple-950/20 text-purple-400',
    },
    {
      tier: 'Tier 3',
      title: 'Sybil & Double-Voting Audit',
      target: 'External Compliance Auditor',
      input: 'VoteCast event logs with voterRef topics',
      check: 'Count unique voterRef hashes from event topics',
      assertion: 'Unique Hashes == Total Ballots Cast',
      guarantee: 'Cryptographic proof that no employee voted more than once and all tallies are valid.',
      icon: ShieldCheck,
      badge: 'border-emerald-500/40 bg-emerald-950/30 text-emerald-400',
      featured: true,
    },
  ];

  return (
    <div className="my-8 rounded-2xl border border-fd-border bg-fd-card/70 p-6 md:p-8 shadow-sm">
      <div className="flex items-center justify-between pb-5 border-b border-fd-border mb-6">
        <div>
          <h3 className="text-base font-semibold text-fd-foreground flex items-center gap-2">
            <ShieldCheck className="size-4 text-sky-400" />
            Three-Tier Verification Hierarchy
          </h3>
          <p className="text-xs text-fd-muted-foreground mt-0.5">
            Zero-trust cryptographic audit architecture from individual receipts to boardroom compliance.
          </p>
        </div>

        <span className="px-2.5 py-1 rounded-md text-xs font-mono font-medium bg-sky-500/10 text-sky-400 border border-sky-500/20">
          Zero-Trust Auditing
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {tiers.map((t) => {
          const Icon = t.icon;
          return (
            <div
              key={t.tier}
              className={`flex flex-col justify-between p-5 rounded-xl border ${t.badge}`}
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-mono font-bold tracking-wider">{t.tier}</span>
                  <div className="p-1.5 rounded-lg bg-fd-background/50 border border-fd-border/30">
                    <Icon className="size-4" />
                  </div>
                </div>

                <h4 className="text-sm font-bold text-fd-foreground">{t.title}</h4>
                <p className="text-xs text-fd-muted-foreground mt-0.5 mb-3">Audience: {t.target}</p>

                <div className="space-y-2 text-xs mb-4">
                  <div className="p-2 rounded-lg bg-fd-background/60 border border-fd-border/40 font-mono text-[11px] text-fd-foreground">
                    <span className="text-fd-muted-foreground">Input: </span>{t.input}
                  </div>
                  <div className="p-2 rounded-lg bg-fd-background/60 border border-fd-border/40 font-mono text-[11px] text-emerald-400">
                    <span className="text-fd-muted-foreground">Check: </span>{t.assertion}
                  </div>
                </div>

                <p className="text-xs text-fd-muted-foreground leading-relaxed">
                  {t.guarantee}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

