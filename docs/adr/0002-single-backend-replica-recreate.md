---
status: accepted
---

# Single Backend Replica (`replicas: 1`, `Recreate`) for Relayer Nonce and Lifecycle Safety

We will pin the `backend` Kubernetes `Deployment` to `replicas: 1` with `strategy: Recreate` rather than running multiple replicas or an overlapping `RollingUpdate`. In [`ElectionService`](../../backend/src/modules/election/election.service.ts) and [`BlockchainService`](../../backend/src/modules/voting/blockchain.service.ts), the 10-second lifecycle auto-sync scheduler (`schedulerTimer`), election-start locks (`startElectionLocks`), and EVM transaction signing from the single `SERVER_WALLET_PRIVATE_KEY` relayer wallet all operate strictly in-process without distributed coordination; overlapping backend pods would cause duplicate cron executions and EVM nonce collisions.

## Considered Options

- **Multi-replica `RollingUpdate` with distributed locking**: Deferred because it requires introducing Redis (or PostgreSQL advisory locks) plus an external nonce queue for a workload whose internal corporate traffic is comfortably served by one NestJS pod.

## Consequences

- Backend deployments incur a brief (~5–10 second) API restart window while the old pod terminates before the new pod starts.
- Any future move to `replicas > 1` or `RollingUpdate` is blocked until `startElectionLocks`, the 10-second lifecycle scheduler, and relayer EVM nonce sequencing are moved out of process memory.
- Production database migrations (`APP_ENV=production`, where TypeORM `synchronize` is disabled) must run cleanly before the single backend pod boots (via a pre-deploy `Job` or `initContainer`).
