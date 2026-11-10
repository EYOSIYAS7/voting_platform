# Organizational Voting Platform — Agent Workspace Guidelines

This is the primary workspace instruction file for Google Antigravity and AI coding agents operating on the **Organizational Voting Platform** codebase.

---

## 1. System Mission & Architectural Topology

The platform conducts **provably fair, tamper-evident, and cryptographically verifiable digital elections** within corporate and institutional environments. It pairs a standard Web2 corporate user experience (zero-gas, zero-crypto friction) with an EVM-compatible blockchain ledger.

```mermaid
flowchart LR
  subgraph Frontend["Frontend Tier (Next.js 16)"]
    Voter["Employee / Voter"]
    Admin["Election Admin"]
  end

  subgraph Backend["Backend Tier (NestJS + CASL)"]
    API["REST API (Port 3001)"]
    Cron["10s Lifecycle Scheduler"]
    Relayer["Server Relayer Wallet (Nonce Mutex)"]
  end

  subgraph Storage["Ledger & Persistence Tier"]
    PostgreSQL[("PostgreSQL 16 (Port 5435)\n• Employee PII & Auth\n• Org Hierarchy\n• Ballot Secrecy Flags")]
    Blockchain[("Smart Contract (VotingPlatform.sol)\n• Besu (1337) / Sepolia (11155111)\n• Opaque voterRefs\n• Immutable Tallies")]
  end

  Voter -->|HTTPS / JWT| API
  Admin -->|HTTPS / CASL RBAC| API
  API --> PostgreSQL
  Cron --> API
  API --> Relayer
  Relayer -->|Signed EVM Tx| Blockchain
```

---

## 2. Core Architectural Invariants (Non-Negotiable)

Every agent modifying this repository **MUST** preserve these six foundational invariants:

### Invariant 1: Decoupled Identity & Absolute Ballot Secrecy

- **Database Schema**: The database stores `ElectionVoter` with `hasVoted: true`, `txHash`, and `votedAt`. **NEVER** introduce a foreign key, column, or cache linking an `employeeId` to their chosen `candidateId`.
- **Blockchain Logs**: The smart contract records only the incremented candidate tally and emits an opaque `voterRef = keccak256(employeeId)`. The voter's identity is mathematically decoupled from their ballot.

### Invariant 2: On-Chain vs. Off-Chain Data Boundaries (GDPR Compliance)

- **Off-Chain Only (PostgreSQL)**: Employee names, emails, password hashes, organizational units, candidate bios, photos, and local participation flags. **PII MUST NEVER be sent to or stored on any blockchain.**
- **On-Chain Only (Solidity)**: Election start/end Unix timestamps, registered candidate ballot slots, candidate vote counts, and anonymous `voterRef` event topics.

### Invariant 3: Zero-Gas Server Relayer Pattern

- End users log in with enterprise credentials (email/password). They **never** connect MetaMask, purchase tokens, or pay gas.
- All blockchain state-changing transactions (`createElection`, `addCandidate`, `castVote`) are signed and broadcast by the backend's **Server Relayer Wallet**.
- **Nonce Mutex**: The backend **MUST** serialize relayer transactions using in-memory mutex locks (e.g. `startElectionLocks`) to avoid EVM nonce collisions under concurrent load.

### Invariant 4: Non-Destructive Voter Roll Upsert

- When administrators re-compute eligible voter rolls (e.g., after adding a new department rule or hiring employees), the system **MUST** use an upsert/merge strategy.
- Existing records where `hasVoted: true`, `txHash`, and `votedAt` are populated **MUST NEVER be overwritten, reset, or cleared**. Double-voting prevention depends on this rule.

### Invariant 5: Dual Lifecycle Synchronization

- Election status transitions (`UPCOMING` $\rightarrow$ `ACTIVE` $\rightarrow$ `ENDED`) are governed by both:
  1. A background cron scheduler (`syncTimeBasedStatuses`) running every 10 seconds.
  2. Synchronous client/server read normalization (`fastSyncEndedElections` and `getEffectiveStatus`).
- Expired elections must render as "Closed" immediately on client time without waiting for background ticks.

### Invariant 6: Multi-Chain Environment Discipline

- The system supports both **Hyperledger Besu** (private consortium, Chain ID `1337`, zero-gas) and **Ethereum Sepolia** (public testnet, Chain ID `11155111`).
- Configurations between `backend/.env`, `frontend/.env`, and smart contract deployments must remain synchronized. Never mix election IDs across disparate chains in a single active environment.

---

## 3. Repository Map & Port Allocations

| Directory                                                     | Framework / Stack                  |  Port  | Primary Purpose                                                                                                                            |
| :------------------------------------------------------------ | :--------------------------------- | :----: | :----------------------------------------------------------------------------------------------------------------------------------------- |
| [`backend/`](file:///d:/Projects/Voting_platform/backend)     | NestJS 10, TypeORM, viem, CASL     | `3001` | Enterprise REST API, auth, relayer, lifecycle scheduler                                                                                    |
| [`frontend/`](file:///d:/Projects/Voting_platform/frontend)   | Next.js 16, React 19, Tailwind CSS | `3000` | Employee voting portal, admin workspace, audit tools                                                                                       |
| [`contracts/`](file:///d:/Projects/Voting_platform/contracts) | Solidity `^0.8.24`, Hardhat, viem  |   —    | [`VotingPlatform.sol`](file:///d:/Projects/Voting_platform/contracts/contracts/VotingPlatform.sol) smart contract and deployment manifests |
| [`docs/`](file:///d:/Projects/Voting_platform/docs)           | Next.js 16, Fumadocs, OpenAPI      | `3002` | Interactive developer documentation and Swagger API explorer                                                                               |
| `docker/`                                                     | Docker Compose (PostgreSQL 16)     | `5435` | Containerized database (`postgres-db`)                                                                                                     |

---

## 4. Common Developer & Build Commands

- **Backend**:
  - Dev server: `cd backend && pnpm run start:dev`
  - Build check: `pnpm --filter backend build`
  - Export Swagger: `cd backend && npx ts-node src/export-swagger.ts`
- **Frontend**:
  - Dev server: `cd frontend && pnpm run dev`
  - Typecheck: `pnpm --filter frontend exec tsc --noEmit`
  - Build check: `pnpm --filter frontend build`
- **Docs**:
  - Dev server: `cd docs && pnpm run dev`
  - Build check: `pnpm --filter docs build`
- **Smart Contracts**:
  - Compile: `cd contracts && npx hardhat compile`
  - Run tests: `cd contracts && npx hardhat test`

---

## 5. Directory-Scoped Rules

Specialized guidelines are modularized inside `.agents/rules/`:

- [`security-and-privacy.md`](file:///d:/Projects/Voting_platform/.agents/rules/security-and-privacy.md): Universal security, PII protection, and CASL RBAC.
- [`backend-architecture.md`](file:///d:/Projects/Voting_platform/.agents/rules/backend-architecture.md): NestJS standards, TypeORM patterns, and relayer locking.
- [`frontend-conventions.md`](file:///d:/Projects/Voting_platform/.agents/rules/frontend-conventions.md): Next.js App Router, React 19, and zero-crypto UX.
- [`smart-contracts.md`](file:///d:/Projects/Voting_platform/.agents/rules/smart-contracts.md): Solidity rules, event topics, and deployment sync.
- [`documentation.md`](file:///d:/Projects/Voting_platform/.agents/rules/documentation.md): Fumadocs authoring, OpenAPI generation, and Mermaid diagrams.
