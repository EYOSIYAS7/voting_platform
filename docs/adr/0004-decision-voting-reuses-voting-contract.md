---
status: accepted
---

# Decision Voting Reuses the Deployed VotingPlatform Contract

We will support votes on *decisions* (project, procurement, budget, policy) by modelling a proposal as an `Election` row with `kind = PROPOSAL`, publishing its options as ordinary `VotingPlatform` candidate slots, and anchoring the proposal's document hash and decision rules (format, max selections, quorum, threshold, eligible-voter count) as a JSON manifest in the on-chain election `description`. The contract is not changed or redeployed.

## Considered Options

- **New `DecisionRegistry` contract** with first-class document hashes, rules and an on-chain outcome: stronger guarantees, but it means a second ABI, deploy pipeline and backend client for both chains. Deferred; the manifest gives the same tamper-evidence for document and rules.
- **Redeploy an extended `VotingPlatform`**: rejected, because existing on-chain elections would be cut off from the new contract address.
- **Separate `Proposal` table and module stack**: rejected, because it would duplicate eligibility rules, the non-destructive voter roll, the lifecycle scheduler and the relay.

## Consequences

- Multi-select ballots are several `vote()` calls sharing one `voterRef`. The backend simulates all calls, then submits them back-to-back with consecutive nonces under the relayer mutex in `BlockchainService` (added at the same time; it now serialises every relayed tx). A ballot left partially on-chain is kept as voted and raises a `proposal.vote.partial` event instead of being retried.
- Turnout must come from distinct `voterRef`s in `VoteCast` logs, because the contract's `totalVotes` counts selections. If the RPC rejects the log query, the backend falls back to the DB voter roll and labels the turnout source.
- The eligible count is frozen into the manifest at publish, so later voter-roll recomputation cannot move the quorum.
- Outcomes are computed off-chain (`proposal-outcome.ts`) and cached on the `elections` row. Anyone can recompute them from chain data plus the manifest. Writing the outcome on-chain would need a new contract.
- `/elections` list endpoints default to `kind = ELECTION`, so proposals do not appear in election views.
