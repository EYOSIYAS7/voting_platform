'use client';

import { Users, Filter, ShieldCheck, ArrowRight, Database, CheckCircle2 } from 'lucide-react';

export function VoterRollPipeline() {
  const steps = [
    {
      num: '01',
      title: 'Scoping Rules',
      subtitle: 'Admin Definition',
      desc: 'Unit tree (Department & children) or Position criteria configured.',
      icon: Filter,
      color: 'border-blue-500/30 bg-blue-950/20 text-blue-400',
    },
    {
      num: '02',
      title: 'Roster Query',
      subtitle: 'Employee Evaluation',
      desc: 'Backend filters active employee directory against rule predicates.',
      icon: Users,
      color: 'border-purple-500/30 bg-purple-950/20 text-purple-400',
    },
    {
      num: '03',
      title: 'Non-Destructive Upsert',
      subtitle: 'Invariant 4 Preservation',
      desc: 'Merges records. Strictly preserves hasVoted: true, txHash, and votedAt.',
      icon: ShieldCheck,
      color: 'border-emerald-500/40 bg-emerald-950/30 text-emerald-400 ring-1 ring-emerald-500/20',
      featured: true,
    },
    {
      num: '04',
      title: 'Sealed Roll',
      subtitle: 'Live Readiness',
      desc: 'Audit-ready voter roll locked with participation eligibility flags.',
      icon: CheckCircle2,
      color: 'border-sky-500/30 bg-sky-950/20 text-sky-400',
    },
  ];

  return (
    <div className="my-8 rounded-2xl border border-fd-border bg-fd-card/70 p-6 md:p-8 shadow-sm">
      <div className="flex items-center justify-between pb-5 border-b border-fd-border mb-6">
        <div>
          <h3 className="text-base font-semibold text-fd-foreground flex items-center gap-2">
            <ShieldCheck className="size-4 text-emerald-400" />
            Voter Roll Calculation Pipeline
          </h3>
          <p className="text-xs text-fd-muted-foreground mt-0.5">
            Non-destructive rule execution guaranteeing past participation proofs are never overwritten.
          </p>
        </div>

        <span className="px-2.5 py-1 rounded-md text-xs font-mono font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
          Invariant 4 Compliant
        </span>
      </div>

      {/* 4 Pipeline Stages */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {steps.map((s, idx) => {
          const Icon = s.icon;
          return (
            <div
              key={s.num}
              className={`relative flex flex-col justify-between p-4 rounded-xl border ${s.color}`}
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-mono font-bold opacity-60">STAGE {s.num}</span>
                  <div className="p-1.5 rounded-lg bg-fd-background/50 border border-fd-border/30">
                    <Icon className="size-4" />
                  </div>
                </div>

                <h4 className="text-sm font-semibold text-fd-foreground">{s.title}</h4>
                <p className="text-[11px] font-mono text-fd-muted-foreground mb-2">{s.subtitle}</p>
                <p className="text-xs text-fd-muted-foreground leading-relaxed">{s.desc}</p>
              </div>

              {s.featured && (
                <div className="mt-3 pt-2 border-t border-emerald-500/20 text-[10px] font-mono text-emerald-400">
                  Zero Double-Voting Risk
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Bottom Rule Guarantee */}
      <div className="mt-5 p-3 rounded-xl bg-fd-muted/30 border border-fd-border text-xs text-fd-muted-foreground flex items-center gap-2.5">
        <Database className="size-4 text-fd-foreground shrink-0" />
        <span>
          <strong className="text-fd-foreground">Double-Voting Prevention:</strong> Re-computing voter rolls after adding departments or onboarding new hires uses an upsert strategy. It will never reset or clear a voter who has already cast a ballot.
        </span>
      </div>
    </div>
  );
}

