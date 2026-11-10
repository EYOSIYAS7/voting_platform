'use client';

import { KeyRound, ListFilter, Vote, ShieldCheck, ArrowRight } from 'lucide-react';

export function ApiFlow() {
  const steps = [
    {
      num: '1',
      title: 'Authentication',
      method: 'POST',
      path: '/api/auth/login',
      desc: 'Submit employee email & password to obtain JWT Bearer Token.',
      icon: KeyRound,
      badge: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
    },
    {
      num: '2',
      title: 'Query Elections',
      method: 'GET',
      path: '/api/elections',
      desc: 'Browse active and upcoming elections filtered by unit eligibility.',
      icon: ListFilter,
      badge: 'bg-purple-500/10 text-purple-400 border-purple-500/20',
    },
    {
      num: '3',
      title: 'Cast Secret Ballot',
      method: 'POST',
      path: '/api/voting/cast',
      desc: 'Submit choice. Server relayer signs on-chain tx with zero user gas.',
      icon: Vote,
      badge: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
      featured: true,
    },
    {
      num: '4',
      title: 'Verify Receipt',
      method: 'GET',
      path: '/api/elections/:id/verify-vote',
      desc: 'Retrieve cryptographic txHash receipt and participation timestamp.',
      icon: ShieldCheck,
      badge: 'bg-sky-500/10 text-sky-400 border-sky-500/20',
    },
  ];

  return (
    <div className="my-8 rounded-2xl border border-fd-border bg-fd-card/70 p-6 md:p-8 shadow-sm">
      <div className="flex items-center justify-between pb-5 border-b border-fd-border mb-6">
        <div>
          <h3 className="text-base font-semibold text-fd-foreground flex items-center gap-2">
            <Vote className="size-4 text-emerald-400" />
            End-to-End API Integration Lifecycle
          </h3>
          <p className="text-xs text-fd-muted-foreground mt-0.5">
            Standard 4-step programmatic voting and cryptographic audit integration.
          </p>
        </div>

        <span className="px-2.5 py-1 rounded-md text-xs font-mono font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
          Zero-Gas Relayer
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {steps.map((s) => {
          const Icon = s.icon;
          return (
            <div
              key={s.num}
              className={`flex flex-col justify-between p-4 rounded-xl border ${
                s.featured
                  ? 'border-emerald-500/40 bg-emerald-950/20'
                  : 'border-fd-border bg-fd-muted/20 hover:bg-fd-muted/30'
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-mono font-bold text-fd-muted-foreground">STEP 0{s.num}</span>
                  <div className="p-1.5 rounded-lg bg-fd-background/50 border border-fd-border/30">
                    <Icon className="size-4 text-fd-foreground" />
                  </div>
                </div>

                <h4 className="text-sm font-semibold text-fd-foreground mb-1">{s.title}</h4>
                <div className="flex items-center gap-1.5 font-mono text-[11px] mb-2">
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${s.badge}`}>
                    {s.method}
                  </span>
                  <span className="text-fd-muted-foreground truncate">{s.path}</span>
                </div>

                <p className="text-xs text-fd-muted-foreground leading-relaxed">{s.desc}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

