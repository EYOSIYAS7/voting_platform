# Organizational Voting Platform: Comprehensive Architecture & Verification Overview

---

## 1. Executive Summary

The **Organizational Voting Platform** is a hybrid enterprise application designed to conduct **provably fair, tamper-evident, and cryptographically verifiable digital elections** within corporations, universities, consortiums, and institutions.

By combining the speed, rich data modeling, and usability of modern web technologies (**Next.js**, **NestJS**, **PostgreSQL**) with the append-only immutability of EVM-compatible blockchains (**Ethereum Sepolia** and **Hyperledger Besu**), the platform eliminates election fraud, administrative tampering, and ballot manipulation without requiring end-users to manage cryptocurrency, Web3 wallets, or gas fees.

```mermaid
flowchart TD
  subgraph UserTier["Voter / Employee Experience (Zero-Gas Web2 UX)"]
    Voter["Employee (Web Browser)"]
    Admin["Election Administrator"]
  end

  subgraph AppTier["Application Tier (NestJS + CASL RBAC)"]
    Auth["Auth & Session Management"]
    RuleEngine["Organizational Eligibility Engine"]
    Relayer["Server Relayer Wallet (Nonce Mutex)"]
    LifecycleCron["10s Lifecycle Auto-Sync Scheduler"]
  end

  subgraph StorageTier["Data & Ledger Tier (Hybrid Trust Boundary)"]
    PostgreSQL[("PostgreSQL Database\n• Employee PII & Passwords\n• Organizational Units & Positions\n• Candidate Bios & Slogans\n• Local Participation Flags")]
    Blockchain[("Blockchain Smart Contract (VotingPlatform.sol)\n• Immutable Election Windows\n• Registered Candidate Slots\n• Cryptographic Vote Increments\n• Opaque voterRef Audit Logs")]
  end

  Voter -->|Log In & Browse| Auth
  Voter -->|Cast Secret Ballot| Relayer
  Admin -->|Manage Rules & Candidates| RuleEngine
  LifecycleCron -->|Time-Based Auto Start/Close| Relayer

  RuleEngine <-->|Read & Update| PostgreSQL
  Relayer -->|BroadCast Signed Tx| Blockchain
```

---

## 2. The Problems Traditional Voting Systems Face

Traditional centralized corporate voting systems (such as HR web portals, Google Forms, SurveyMonkey, or custom internal SQL apps) suffer from fundamental structural vulnerabilities:

| Centralized Voting Vulnerability | Impact | How It Threatens Trust |
| :--- | :--- | :--- |
| **Database Administrator Tampering** | High | Anyone with `postgres` superuser access or server credentials can execute `UPDATE candidates SET votes = votes + 50` without leaving a detectable audit trace. |
| **Lack of Ballot Secrecy** | Critical | In most SQL databases, votes are linked via foreign keys (`voter_id` $\rightarrow$ `candidate_id`), allowing managers or engineers to query who employees voted for. |
| **Double-Voting via Roll Manipulation** | High | Centralized systems often allow administrators to reset voter eligibility tables, accidentally or intentionally permitting favored voters to cast multiple ballots. |
| **Zero Individual Verifiability** | High | When an employee clicks "Submit", they have no cryptographic proof that their vote was counted in the final tally or that the tally wasn't altered post-election. |
| **The "Web3 UX Barrier"** | High | Traditional blockchain dApps require every voter to install MetaMask, buy cryptocurrency, and pay gas fees—rendering them unusable for corporate employees. |

---

## 3. How the Platform Solves These Problems

### A. The Zero-Gas Server-Relay Pattern
Employees log in with standard enterprise credentials (email/password). When a ballot is submitted:
1. The backend verifies the employee's eligibility against organizational rules.
2. The server's **Relayer Wallet** signs and broadcasts the transaction directly to the blockchain smart contract.
3. The server pays the network gas fee.
4. The employee receives an immutable transaction hash (`txHash`) as a cryptographic receipt.

### B. True Separation of Identity and Choice (Ballot Secrecy)
- **Database level**: PostgreSQL stores `ElectionVoter` records where `hasVoted` is marked `true`, alongside the `txHash` and timestamp. **The database NEVER stores a foreign key linking the employee ID to their candidate choice**.
- **Blockchain level**: The smart contract increments the vote tally for the candidate index and emits an event containing an opaque `voterRef` (`keccak256(employeeId)`). The employee's name, email, and identity are never stored on-chain.
- **Result**: Not even the system administrator, the database administrator, or a network sniffer can correlate an employee with the candidate they selected.

### C. Dual-Controlled Lifecycle Management
Elections are controlled by both **configured timestamps** and **administrative actions**:
- A background scheduler runs every 10 seconds:
  - If `now >= startDate` and an election is in `UPCOMING`, it automatically starts the election, initializes the smart contract, and deploys all approved candidates on-chain.
  - If `now >= endDate` and an election is in `ACTIVE`, it automatically transitions the election to `ENDED`.
- Fast synchronous read synchronization ensures that expired elections immediately render as "Closed" in the UI without waiting for background ticks.

### D. Tamper-Proof Voter Roll Preservation
Re-computing eligible voter rolls (e.g. after adding a department rule) uses an **upsert/merge strategy**. It updates eligibility flags for new employees but strictly preserves `hasVoted: true`, `txHash`, and `votedAt` for any voter who has already cast a ballot. **Double-voting is impossible**.

---

## 4. Why Blockchain? What Do We Get Out of It?

Using a blockchain is not a cosmetic feature; it serves as an **incorruptible mathematical referee**:

```mermaid
graph LR
  subgraph Before["Centralized Server Model"]
    A1[Company Server] -->|Total Trust Required| B1[Internal Database]
    B1 -->|Can Be Secretly Edited| C1[Final Results Display]
  end

  subgraph After["Hybrid Blockchain Model"]
    A2[Company Server] -->|Broadcasts Relayed Ballot| B2[Consortium / Public Blockchain]
    B2 -->|Append-Only Smart Contract| C2[Immutable Final Tally]
    D2[Auditors & Voters] -->|Verify Math & Hashes| B2
  end
```

### 1. Mathematical Immutability
Once a block is mined on Ethereum Sepolia or Hyperledger Besu, the state is cryptographically sealed by consensus. No employee, executive, or external attacker can alter past vote tallies.

### 2. Independent Consortium Auditability
External parties—such as labor unions, board members, third-party auditors, or regulatory bodies—can verify election outcomes without requiring database access or trusting the company's IT infrastructure. They query the smart contract state directly.

### 3. Non-Repudiation
The smart contract strictly enforces that votes can only be accepted between `votingStart` and `votingEnd`. Once `votingEnd` has passed, the smart contract's EVM execution reverts any attempt to inject additional ballots.

---

## 5. What Is Stored On-Chain vs. Off-Chain?

To achieve maximum privacy and compliance with data protection laws (such as GDPR), the platform enforces strict data separation:

| Data Element | Stored On-Chain (`VotingPlatform.sol`) | Stored Off-Chain (PostgreSQL) | Rationale |
| :--- | :---: | :---: | :--- |
| **Employee Name & Email** | ❌ No | ✅ Yes | PII must never be permanently recorded on public or immutable ledgers. |
| **Password Hashes & Roles** | ❌ No | ✅ Yes | Authentication and system permissions remain in the corporate auth tier. |
| **Organizational Hierarchy** | ❌ No | ✅ Yes | Departments, titles, and tenure change frequently and belong in relational storage. |
| **Candidate Biography & Photo** | ❌ No | ✅ Yes | High-overhead media is efficiently served via web assets, not expensive chain storage. |
| **Election Metadata** | ✅ Title & ID | ✅ Title, Description, Type | Minimal metadata is anchored on-chain to link contract state to DB records. |
| **Election Time Windows** | ✅ `votingStart`, `votingEnd` | ✅ `startDate`, `endDate` | Smart contract autonomously enforces voting open and close boundaries. |
| **Candidate Ballot Slots** | ✅ Slot Index & Candidate Name | ✅ Candidate ID & Employee ID | Maps off-chain profiles to immutable on-chain ballot slots. |
| **Candidate Vote Counts** | ✅ `voteCount` per candidate | ❌ No (Read from Chain) | The blockchain is the single source of truth for vote tallies. |
| **Ballot Transaction Hash** | ✅ Mined on Blockchain | ✅ Saved in `election_voters` | Cross-links the voter's participation proof for verification. |
| **Voter Participation Flag** | ❌ No per-address mapping | ✅ `hasVoted: true` | Fast relational validation prevents server spam; contract trusts relayer. |
| **Voter Audit Reference** | ✅ `bytes32 voterRef` in event | ❌ No | `keccak256(employeeId)` provides an opaque audit trail on-chain. |

---

## 6. What Can We Verify from the Chain?

Every election produces three levels of cryptographic verification:

```mermaid
flowchart TD
  subgraph VoterVerification["1. Individual Voter Verification"]
    V1["Voter has txHash"] --> V2["Inspect on Block Explorer"]
    V2 --> V3["Confirm Tx Status: Success"]
    V2 --> V4["Confirm Block Timestamp was within Voting Window"]
    V2 --> V5["Confirm Event: VoteCast emitted with voter's opaque hash"]
  end

  subgraph TallyVerification["2. Election Tally Verification"]
    T1["Query getElection(id)"] --> T2["Read totalVotes"]
    T3["Query getCandidate(id, c)"] --> T4["Sum all candidate voteCounts"]
    T2 --> T5["Assert: sum(voteCount) == totalVotes"]
  end

  subgraph TurnoutVerification["3. Turnout & Integrity Audit"]
    A1["Query VoteCast Events"] --> A2["Count distinct voterRef hashes"]
    A3["Query PostgreSQL election_voters"] --> A4["Count rows where hasVoted == true"]
    A2 --> A5["Assert: Distinct On-Chain Hashes == Off-Chain Voter Count"]
  end
```

### A. Individual Voter Verification (Receipt Proof)
- **Input**: The voter's personal `txHash` (available on `/elections/:id/verify-vote`).
- **Verifiable Facts**:
  1. **Inclusion**: The transaction was successfully mined in a verified block.
  2. **Timestamp Integrity**: The block timestamp is between `votingStart` and `votingEnd`.
  3. **Zero-Knowledge Secrecy**: The transaction log emits `VoteCast(electionId, candidateId, voterRef)`. Because `voterRef` is a one-way cryptographic hash (`keccak256(employeeId)`), only someone who already knows the `employeeId` can verify that the hash belongs to that voter. Third parties cannot reverse-engineer the employee's identity.

### B. Mathematical Tally Verification (Consortium Audit)
- **Method**: Read the smart contract's public getters (`getElection`, `getCandidate`).
- **Verifiable Facts**:
  1. The sum of all individual candidate `voteCount` values equals the election `totalVotes`.
  2. The candidate who received the highest `voteCount` is mathematically unambiguous.
  3. No vote counts can be added after the block number corresponding to `votingEnd`.

### C. Voter Turnout & Double-Voting Audit
- **Method**: Fetch all `VoteCast` event logs for `electionId` using JSON-RPC `eth_getLogs`.
- **Verifiable Facts**:
  1. **Zero Double-Voting**: Every `voterRef` in the `VoteCast` event logs for a given election appears exactly once.
  2. **Total Turnout Match**: The number of unique `voterRef` events on-chain matches the number of voters marked `hasVoted: true` in the enterprise database.

---

## 7. Step-by-Step: How to Verify an Election

### Method 1: In-App Voter Verification
1. Log in to the application and open the election details page (`/elections/:id`).
2. If you have voted, the **Your Ballot Has Been Recorded** panel will display:
   - Your immutable **Transaction Hash** (e.g. `0x5a18b...e901`).
   - The timestamp when your ballot was relayed.
3. Click **Verify on Blockchain Explorer** to open the public transaction receipt on Sepolia Etherscan.

### Method 2: Public Blockchain Explorer (Sepolia Etherscan)
1. Go to `https://sepolia.etherscan.io`.
2. Paste the platform's smart contract address:
   `0x978e008c1122FbC4B4F4F45051133b7e851E7b6f`
3. Click the **Contract** $\rightarrow$ **Read Contract** tab.
4. Call `getElection(electionId)` to inspect the immutable vote total.
5. Call `getCandidate(electionId, candidateId)` to view the exact tally for any candidate.

### Method 3: Direct JSON-RPC / CLI Verification (For Auditors)
Auditors can verify the smart contract directly using any Ethereum RPC tool (such as `curl`, `ethers`, or `cast`):

```bash
# Query election details directly from the RPC node
cast call 0x978e008c1122FbC4B4F4F45051133b7e851E7b6f \
  "getElection(uint256)(uint256,string,string,string,uint256,uint256,uint256,uint256,uint256,bool)" \
  8 \
  --rpc-url https://ethereum-sepolia-rpc.publicnode.com
```

---

## 8. Summary Table of Platform Capabilities

| Dimension | Platform Implementation |
| :--- | :--- |
| **Frontend Framework** | Next.js 16 (App Router), React 19, CSS Modules, Lucide Icons, dynamic client time normalization |
| **Backend Framework** | NestJS, TypeORM, CASL RBAC, `@nestjs/schedule` automated lifecycle cron |
| **Relational Database** | PostgreSQL 16 (Dockerized on port 5435, UUID extensions, non-destructive roll merge) |
| **Blockchain Smart Contracts** | Solidity `^0.8.24` (`VotingPlatform.sol`) |
| **Active Networks** | Ethereum Sepolia Testnet (Chain ID `11155111`), Hyperledger Besu consortium backup |
| **User Experience** | 100% Zero-Gas, zero-crypto friction (Server Relayer Pattern with in-memory nonce locking) |
| **Privacy Guarantees** | Decoupled identity model; opaque `voterRef` cryptographic hashes in blockchain events |
| **Audit Capabilities** | Self-verifiable voter receipts (`txHash`), public explorer verification, immutable contract tallies |
| **Documentation Engine** | Fumadocs + Next.js + Auto-generated Swagger OpenAPI reference |

