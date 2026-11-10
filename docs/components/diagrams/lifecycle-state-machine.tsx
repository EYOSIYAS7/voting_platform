'use client';

import { Play, CheckCircle2, XCircle, Clock, Lock, Sparkles, RefreshCw, AlertCircle } from 'lucide-react';

export function LifecycleStateMachine() {
  const states = [
    {
      id: 'DRAFT',
      title: '1. Draft',
      desc: 'Admin configures title, scope rules & dates.',
      edit: 'Admin',
      canVote: 'No',
      badge: 'bg-zinc-500/10 text-zinc-400 border-zinc-500/30',
      activeDot: 'bg-zinc-400',
    },
    {
      id: 'REGISTRATION',
      title: '2. Registration',
      desc: 'Nomination & employee self-registration window.',
      edit: 'Admin',
      canVote: 'No',
      badge: 'bg-amber-500/10 text-amber-400 border-amber-500/30',
      activeDot: 'bg-amber-400',
    },
    {
      id: 'UPCOMING',
      title: '3. Upcoming',
      desc: 'Nominations closed; voter roll sealed.',
      edit: 'Admin',
      canVote: 'No',
      badge: 'bg-sky-500/10 text-sky-400 border-sky-500/30',
      activeDot: 'bg-sky-400',
    },
    {
      id: 'ACTIVE',
      title: '4. Active (Live)',
      desc: 'Deployed on-chain; live voting open.',
      edit: 'None (Immutable)',
      canVote: 'Yes',
      badge: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30 ring-1 ring-emerald-500/30',
      activeDot: 'bg-emerald-400 animate-pulse',
      featured: true,
    },
    {
      id: 'ENDED',
      title: '5. Ended',
      desc: 'Voting closed; tallies finalized and sealed on-chain.',
      edit: 'None',
      canVote: 'No',
      badge: 'bg-purple-500/10 text-purple-400 border-purple-500/30',
      activeDot: 'bg-purple-400',
    },
    {
      id: 'CANCELLED',
      title: '6. Cancelled',
      desc: 'Administrative veto before or during voting.',
      edit: 'Admin',
      canVote: 'No',
      badge: 'bg-rose-500/10 text-rose-400 border-rose-500/30',
      activeDot: 'bg-rose-400',
    },
  ];

  return (
    <div className="my-8 rounded-2xl border border-fd-border bg-fd-card/70 p-6 md:p-8 shadow-sm">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-6 border-b border-fd-border gap-4">
        <div>
          <h3 className="text-base font-semibold text-fd-foreground flex items-center gap-2">
            <RefreshCw className="size-4 text-sky-400" />
            Election State Machine & Lifecycle Transitions
          </h3>
          <p className="text-xs text-fd-muted-foreground mt-0.5">
            Synchronized via dual background cron (10s) and synchronous client read normalization.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono">
          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <span className="size-2 rounded-full bg-emerald-400 animate-pulse"></span>
            10s Autonomous Cron
          </span>
          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
            <Lock className="size-3" />
            Relayer Mutex
          </span>
        </div>
      </div>

      {/* Main State Flow Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 my-6">
        {states.map((s) => (
          <div
            key={s.id}
            className={`flex flex-col justify-between p-4 rounded-xl border transition-all ${
              s.featured
                ? 'border-emerald-500/40 bg-emerald-950/20 shadow-sm'
                : 'border-fd-border bg-fd-muted/20 hover:bg-fd-muted/30'
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-fd-foreground flex items-center gap-1.5">
                  <span className={`size-2 rounded-full ${s.activeDot}`}></span>
                  {s.title}
                </span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-medium border ${s.badge}`}>
                  {s.id}
                </span>
              </div>
              <p className="text-xs text-fd-muted-foreground leading-relaxed">
                {s.desc}
              </p>
            </div>

            <div className="mt-4 pt-3 border-t border-fd-border/50 flex items-center justify-between text-[11px] text-fd-muted-foreground">
              <span>Can Vote: <strong className={s.canVote === 'Yes' ? 'text-emerald-400' : 'text-fd-foreground'}>{s.canVote}</strong></span>
              <span>Edit: <strong className="text-fd-foreground">{s.edit}</strong></span>
            </div>
          </div>
        ))}
      </div>

      {/* Synchronization Architecture Callouts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
        <div className="p-3.5 rounded-xl border border-sky-500/20 bg-sky-950/20 flex items-start gap-3">
          <Clock className="size-4 text-sky-400 shrink-0 mt-0.5" />
          <div className="text-xs">
            <h4 className="font-semibold text-fd-foreground mb-1">Layer A: 10s Autonomous Cron Scheduler</h4>
            <p className="text-fd-muted-foreground leading-relaxed text-[11px]">
              Every 10 seconds, the backend queries <code className="font-mono">UPCOMING</code> elections where <code className="font-mono">now &gt;= startDate</code>. It acquires an in-memory Mutex lock, relays <code className="font-mono">createElection</code> on-chain, and transitions state to <code className="font-mono">ACTIVE</code>.
            </p>
          </div>
        </div>

        <div className="p-3.5 rounded-xl border border-indigo-500/20 bg-indigo-950/20 flex items-start gap-3">
          <Sparkles className="size-4 text-indigo-400 shrink-0 mt-0.5" />
          <div className="text-xs">
            <h4 className="font-semibold text-fd-foreground mb-1">Layer B: Fast Synchronous Read Normalization</h4>
            <p className="text-fd-muted-foreground leading-relaxed text-[11px]">
              Client reads (<code className="font-mono">GET /elections</code>) execute a fast wall-clock time evaluation. If time passed <code className="font-mono">endDate</code>, the database normalizes to <code className="font-mono">ENDED</code> immediately before responding to the user.
            </p>
          </div>
        </div>
      </div>

    </div>
  );
}

