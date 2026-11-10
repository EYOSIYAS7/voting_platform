# Organizational Voting Platform — Agent Guidelines (AGENTS.md)

This file adheres to the open `AGENTS.md` standard, mirroring the instructions defined in `GEMINI.md`.

---

## 1. System Mission & Architectural Topology

The platform conducts **provably fair, tamper-evident, and cryptographically verifiable digital elections** within corporate and institutional environments. It pairs a standard Web2 corporate user experience (zero-gas, zero-crypto friction) with an EVM-compatible blockchain ledger.

---

## 2. Core Architectural Invariants (Non-Negotiable)

Every agent modifying this repository **MUST** preserve these six foundational invariants:

1. **Decoupled Identity & Absolute Ballot Secrecy**: The database stores `ElectionVoter` with `hasVoted: true`, `txHash`, and `votedAt`. **NEVER** introduce a foreign key or column linking `employeeId` to candidate choice.
2. **On-Chain vs. Off-Chain Boundaries (GDPR)**: PII (names, emails, passwords) must remain in PostgreSQL. Blockchains store only candidate slot indices, timestamps, and opaque `voterRef = keccak256(employeeId)`.
3. **Zero-Gas Server Relayer Pattern**: End users never pay gas or connect Web3 browser wallets. All state-changing transactions are signed and relayed by the server wallet with in-memory mutex locking to serialize nonces.
4. **Non-Destructive Voter Roll Upsert**: Re-computing eligible voter rolls must use an upsert strategy that strictly preserves `hasVoted: true`, `txHash`, and `votedAt`.
5. **Dual Lifecycle Synchronization**: Both scheduled cron (every 10s) and synchronous client/server read normalization govern `UPCOMING` $\rightarrow$ `ACTIVE` $\rightarrow$ `ENDED` states.
6. **Multi-Chain Discipline**: Ethereum Sepolia (`11155111`) and Hyperledger Besu (`1337`) configurations must remain strictly isolated.

---

## 3. Directory Map & Port Allocations

- **Backend** (`backend/`): NestJS 10, Port `3001`
- **Frontend** (`frontend/`): Next.js 16, Port `3000`
- **Docs** (`docs/`): Fumadocs, Port `3002`
- **Database** (`docker/`): PostgreSQL 16 on port `5435`
- **Blockchain**: Hyperledger Besu at `http://172.27.3.251/rpc` / Sepolia testnet

---

## 4. Sub-Rules

Detailed rules are maintained in `.agents/rules/`:
- `security-and-privacy.md` (`trigger: always_on`)
- `backend-architecture.md` (`trigger: glob`, `globs: "backend/**"`)
- `frontend-conventions.md` (`trigger: glob`, `globs: "frontend/**"`)
- `smart-contracts.md` (`trigger: glob`, `globs: "contracts/**"`)
- `documentation.md` (`trigger: glob`, `globs: "docs/**"`)

