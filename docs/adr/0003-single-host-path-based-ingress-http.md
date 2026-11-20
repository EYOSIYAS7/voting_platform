---
status: accepted
---

# Single-Host Path-Based Ingress over Internal HTTP

We will expose all three web tiers behind a single-host path-based Kubernetes Ingress (`/` for `frontend`, `/api` for `backend`, and `/docs` for `docs`) over internal HTTP on the private LAN, configuring `docs` (`docs/next.config.mjs`) with `output: "standalone"` and `basePath: "/docs"`, and targeting the private Hyperledger Besu network (Chain ID `1337`, `http://172.27.3.251/rpc`).

## Considered Options

- **Separate `NodePort`s per service** (e.g., `30081`, `30082`, `30083`): Rejected because disparate origins create CORS, cookie/auth, and port-management friction for voters and documentation readers.
- **Separate subdomains over HTTPS** (`vote.*`, `api.*`, `docs.*`): Deferred because TLS termination on the frontend causes browsers to block client-side calls to `http://172.27.3.251/rpc` as Mixed Content unless Besu is also TLS-proxied and internal CA certificates are distributed to employee devices.

## Consequences

- Same-origin routing eliminates cross-origin CORS issues and lets `NEXT_PUBLIC_API_URL=/api` and `NEXT_PUBLIC_DOCS_URL=/docs` remain portable relative paths.
- Environment-specific `NEXT_PUBLIC_*` values (`NEXT_PUBLIC_CONTRACT_ADDRESS`, `NEXT_PUBLIC_CHAIN_ID`, `NEXT_PUBLIC_BESU_RPC_URL`) remain inlined at Docker build time via CI `--build-arg` flags from GitHub Repository Variables, rather than read from a runtime Kubernetes `ConfigMap`.
- Enabling HTTPS in a later phase will also require proxying Besu RPC (`/rpc`) behind the same TLS Ingress (or issuing TLS on the Besu endpoint) and updating `NEXT_PUBLIC_BESU_RPC_URL`.
