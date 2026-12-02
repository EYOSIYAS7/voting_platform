# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

The six architectural invariants in AGENTS.md (ballot secrecy, PII off-chain, zero-gas relayer, non-destructive voter-roll upsert, dual lifecycle sync, chain isolation) are non-negotiable. Note: the `.agents/rules/*.md` files AGENTS.md references do not exist in this checkout; only `.agents/skills/design-skill/SKILL.md` does.

## Repository layout

Four independent pnpm projects (no root workspace — run `pnpm install` inside each):

| Dir | Stack | Port |
|---|---|---|
| `backend/` | NestJS 10, TypeORM/PostgreSQL, viem, CASL, ESM (`.js` import suffixes required) | 3001 (`/api`, Swagger at `/api/docs`) |
| `frontend/` | Next.js 16, wagmi/RainbowKit, zustand | 3000 |
| `docs/` | Fumadocs (MDX in `docs/content/docs`, ADRs in `docs/adr`) | 3002 |
| `contracts/` | Hardhat, Solidity 0.8.24 (`VotingPlatform.sol`) | — |

`frontend/AGENTS.md`: this Next.js version has breaking changes vs. training data — read `frontend/node_modules/next/dist/docs/` before writing frontend code.

## Commands

```bash
# backend
cd backend
pnpm start:dev                 # watch mode
pnpm lint                      # oxlint --type-aware
pnpm format                    # prettier
pnpm test                      # vitest, *.spec.ts
pnpm vitest run src/app.controller.spec.ts   # single test file (add -t "name" for one test)
pnpm test:e2e                  # vitest, *.e2e-spec.ts
E2E_API_URL=http://localhost:3011/api pnpm test:e2e decision-voting   # live stack; setup recipe in test/decision-voting.e2e-spec.ts (skipped without the var)
pnpm seed                      # build + run src/database/seed.ts
pnpm export:openapi            # build + write OpenAPI spec (consumed by docs)

# frontend
cd frontend && pnpm dev | pnpm build | pnpm lint

# docs
cd docs && pnpm dev            # port 3002
pnpm generate:api              # regenerate API pages from openapi.json
pnpm types:check

# contracts
cd contracts
pnpm compile
pnpm test                      # hardhat test
pnpm hardhat test --grep "name"   # single test
pnpm deploy:local | pnpm deploy:besu
pnpm hardhat run scripts/deploy.js --network sepolia
```

Production frontend deploy: `./deploy.sh` (or `deploy.ps1`) builds a Docker image, pushes to GHCR, applies `k8s/` manifests.

## Architecture

**Request flow.** Users authenticate with email/password (passport-local → JWT). `JwtAuthGuard` is registered globally as `APP_GUARD` in `backend/src/app.module.ts`, so every route requires auth unless decorated `@Public()`. Fine-grained authorization uses CASL (`modules/auth/casl/ability.factory.ts`) with `@RequirePermissions()` + `PermissionsGuard`; roles are scoped to organizational units via `UserRoleScope`. Global `ValidationPipe` uses `whitelist` + `forbidNonWhitelisted`, so every accepted field must be declared on a DTO.

**Domain modules** (`backend/src/modules/`): organization → organizational-unit (tree) → position → employee form the org model; election (with `EligibilityRule` and `ElectionVoter` roll), candidate, voting, and auth. Entities must be registered explicitly in the `entities` array of `app.module.ts`. Schema is managed by TypeORM `synchronize` whenever `APP_ENV !== 'production'` — there are no migrations.

**Blockchain relay.** `modules/voting/blockchain.service.ts` wraps the contract with viem, signing every write with `SERVER_WALLET_PRIVATE_KEY`. `voting.service.ts` publishes elections/candidates on-chain (storing the returned `onChainId` in the DB) and casts votes with `voterRef = keccak256(employeeId)`, then records only `hasVoted`/`txHash`/`votedAt` on `ElectionVoter`. Results are read live from the chain and joined with DB candidate details. Chain selection in the backend falls back `SEPOLIA_RPC_URL → BESU_RPC_URL → RPC_URL` and `CHAIN_ID → SEPOLIA_CHAIN_ID → BESU_CHAIN_ID`, so which network is active depends on which env vars are set. Tx submissions go through the `withTxLock` mutex (AGENTS.md invariant #3).

**Election lifecycle.** `ElectionService.onApplicationBootstrap` runs `syncTimeBasedStatuses()` immediately and every 10s via `setInterval` (not `@nestjs/schedule`). Activating an election publishes it and its APPROVED candidates on-chain and computes the voter roll; read paths also normalize stale statuses. `computeEligibleVoters` upserts — rows with `hasVoted` are only flagged ineligible, never deleted or reset.

**Decision voting (proposals).** A vote on a *thing* (project/procurement/budget/policy) is an `Election` row with `kind = PROPOSAL` plus `ProposalOption` rows (`backend/src/modules/proposal/`). It reuses eligibility rules, the voter roll, the lifecycle scheduler and the unchanged contract: options are published as candidate slots, and a manifest (document sha256, format, quorum, threshold, eligible count) is written into the on-chain election `description` at publish. Multi-select = one `vote()` per option with the same `voterRef`, so turnout = distinct `voterRef`s in `VoteCast` logs. Outcome logic is pure in `proposal-outcome.ts`, hashing in `proposal-manifest.ts`. `/elections` list endpoints default to `kind = ELECTION`. See `docs/adr/0004-*`. `BlockchainService.withTxLock` serialises all relayed tx submissions.

**Contract ↔ frontend ABI sync.** `contracts/scripts/deploy.js` writes `contracts/deployments/<network>.json` and overwrites `frontend/src/lib/abi/VotingPlatform.json` (ABI + address). After changing the contract, redeploy rather than hand-editing that JSON. The backend keeps its own ABI inside `blockchain.service.ts`, which must be updated manually to match.

**Frontend.** Route groups: `(landing)`, `(app)` (voter dashboard, elections, create-election, decisions, create-decision), `(admin-app)` (admin). Backend calls go through `src/lib/api/client.ts` (`NEXT_PUBLIC_API_URL`, default `http://localhost:3001/api`); auth state lives in `src/lib/store/useAuthStore.ts`; chain config in `src/lib/config.ts` (`NEXT_PUBLIC_BESU_*`, `NEXT_PUBLIC_CONTRACT_ADDRESS`, falling back to the address in the ABI JSON).

## Environment

- Root `.env.example` covers contracts + frontend vars; `contracts/hardhat.config.js` loads `contracts/.env` then `../.env`.
- `backend/.env` (see `backend/.env.example`): `DB_*`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `CONTRACT_ADDRESS`, `SERVER_WALLET_PRIVATE_KEY`, RPC/chain vars above, `CORS_ORIGIN`, `ADMIN_EMAIL`/`ADMIN_PASSWORD` (seed).
- PostgreSQL is expected on port 5435 per AGENTS.md (the backend default is 5432 if `DB_PORT` is unset); there is no `docker/` directory in this checkout.
