'use client';

import { Server, Database, Blocks, Laptop, ArrowRight, ArrowDown, ArrowUp, ShieldCheck, Check } from 'lucide-react';

export function ArchitectureTopology() {
  return (
    <div className="my-8 rounded-2xl border border-fd-border bg-fd-card/70 p-6 md:p-8 shadow-sm">
      {/* Topology Canvas */}
      <div className="flex flex-col items-center gap-8">
        
        {/* Top Row: Blockchain, Backend Relayer, Database */}
        <div className="grid w-full grid-cols-1 md:grid-cols-3 gap-4 lg:gap-6 items-stretch">
          
          {/* Card 1: EVM Blockchain */}
          <div className="relative flex flex-col justify-between rounded-xl border border-sky-500/30 bg-sky-950/20 dark:bg-sky-950/30 p-5 backdrop-blur-sm">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-sky-500/10 text-sky-400">
                  <Blocks className="size-5" />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-fd-foreground">EVM Blockchain</h4>
                  <p className="text-xs text-fd-muted-foreground">Besu (1337) / Sepolia</p>
                </div>
              </div>
              <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono font-medium bg-sky-500/10 text-sky-400 border border-sky-500/20">
                Ledger
              </span>
            </div>
            
            <div className="space-y-1.5 text-xs text-fd-muted-foreground my-2">
              <div className="flex items-center gap-1.5">
                <span className="size-1.5 rounded-full bg-sky-400"></span>
                <span>VotingPlatform.sol</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="size-1.5 rounded-full bg-sky-400"></span>
                <span>Opaque voterRef logs</span>
              </div>
            </div>

            <div className="pt-2 border-t border-sky-500/20 flex items-center justify-between text-[11px] text-sky-400 font-mono">
              <span>0xf9fb...EC83</span>
              <span className="text-[10px] text-fd-muted-foreground">Immutable</span>
            </div>
          </div>

          {/* Card 2: Central Backend Relayer (Featured) */}
          <div className="relative flex flex-col justify-between rounded-xl border-2 border-indigo-500/40 bg-indigo-950/25 dark:bg-indigo-950/40 p-5 shadow-md">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-indigo-500/20 text-indigo-400">
                  <Server className="size-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-fd-foreground">NestJS API & Relayer</h4>
                  <p className="text-xs text-fd-muted-foreground">Port 3001 • REST Gateway</p>
                </div>
              </div>
              <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono font-medium bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                Core
              </span>
            </div>

            <div className="space-y-1.5 text-xs text-fd-muted-foreground my-2">
              <div className="flex items-center gap-1.5">
                <span className="size-1.5 rounded-full bg-indigo-400"></span>
                <span>Nonce Mutex Serialization</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="size-1.5 rounded-full bg-indigo-400"></span>
                <span>10s Autonomous Cron Engine</span>
              </div>
            </div>

            <div className="pt-2 border-t border-indigo-500/20 flex items-center justify-between text-[11px] text-indigo-300 font-mono">
              <span>Zero-Gas Relayer</span>
              <span className="text-[10px] text-fd-muted-foreground">CASL RBAC</span>
            </div>
          </div>

          {/* Card 3: PostgreSQL Database */}
          <div className="relative flex flex-col justify-between rounded-xl border border-emerald-500/30 bg-emerald-950/20 dark:bg-emerald-950/30 p-5 backdrop-blur-sm">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400">
                  <Database className="size-5" />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-fd-foreground">PostgreSQL 16</h4>
                  <p className="text-xs text-fd-muted-foreground">Port 5435 • Relational DB</p>
                </div>
              </div>
              <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                Off-Chain
              </span>
            </div>

            <div className="space-y-1.5 text-xs text-fd-muted-foreground my-2">
              <div className="flex items-center gap-1.5">
                <span className="size-1.5 rounded-full bg-emerald-400"></span>
                <span>Employee PII & Auth Hashes</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="size-1.5 rounded-full bg-emerald-400"></span>
                <span>Roster hasVoted flags & txHash</span>
              </div>
            </div>

            <div className="pt-2 border-t border-emerald-500/20 flex items-center justify-between text-[11px] text-emerald-400 font-mono">
              <span>GDPR Boundary</span>
              <span className="text-[10px] text-fd-muted-foreground">TypeORM</span>
            </div>
          </div>

        </div>

        {/* Middle Connector Badges */}
        <div className="w-full grid grid-cols-1 md:grid-cols-3 gap-2 text-center text-[11px] font-mono text-fd-muted-foreground">
          <div className="flex items-center justify-center gap-2 py-1 px-3 rounded-full bg-fd-muted/40 border border-fd-border/50">
            <span>Signed Tx & Event Logs</span>
          </div>
          <div className="flex items-center justify-center gap-2 py-1 px-3 rounded-full bg-fd-muted/40 border border-fd-border/50">
            <ArrowUp className="size-3 text-indigo-400" />
            <span>HTTPS & JWT Auth</span>
            <ArrowDown className="size-3 text-indigo-400" />
          </div>
          <div className="flex items-center justify-center gap-2 py-1 px-3 rounded-full bg-fd-muted/40 border border-fd-border/50">
            <span>TypeORM Queries</span>
          </div>
        </div>

        {/* Bottom Row: Client Web Applications */}
        <div className="w-full max-w-xl">
          <div className="flex items-center justify-between rounded-xl border border-fd-border bg-fd-muted/30 p-5 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-fd-primary/10 text-fd-primary">
                <Laptop className="size-5" />
              </div>
              <div>
                <h4 className="text-sm font-semibold text-fd-foreground">Client Web Applications</h4>
                <p className="text-xs text-fd-muted-foreground">Next.js 16 • React 19 • Port 3000</p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-md text-xs font-medium bg-fd-background border border-fd-border text-fd-foreground">
                Voter Portal
              </span>
              <span className="px-2.5 py-1 rounded-md text-xs font-medium bg-fd-background border border-fd-border text-fd-foreground">
                Admin Workspace
              </span>
            </div>
          </div>
        </div>

        {/* Footnote Cards (Matching Stacks API Reference Image) */}
        <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-3 pt-4 border-t border-fd-border/60">
          <div className="p-3 rounded-lg bg-fd-muted/20 border border-fd-border/50 text-[11px] text-fd-muted-foreground leading-relaxed">
            <strong className="text-fd-foreground">*Off-Chain GDPR Boundary:</strong> Employee PII, names, emails, and credentials never cross onto the blockchain. The database tracks participation (<code className="text-xs font-mono">hasVoted: true</code>) with zero link to candidate choice.
          </div>
          <div className="p-3 rounded-lg bg-fd-muted/20 border border-fd-border/50 text-[11px] text-fd-muted-foreground leading-relaxed">
            <strong className="text-fd-foreground">**Zero-Gas Relayer Pattern:</strong> The server relayer wallet signs and serializes all on-chain transactions via in-memory mutex locks. End users never connect Web3 wallets or pay gas fees.
          </div>
        </div>

      </div>
    </div>
  );
}

