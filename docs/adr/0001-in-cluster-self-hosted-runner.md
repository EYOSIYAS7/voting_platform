---
status: accepted
---

# GitHub Actions with In-Cluster Self-Hosted Runner for On-Prem Deployment

To automate testing, container builds, and deployments to the private on-prem Kubernetes cluster (`bc-edge-apps`) without exposing inbound ports or bastion tunnels to the public internet, we will run a GitHub Actions self-hosted runner inside the cluster with namespace-scoped RBAC, pull `sha-<short>`-tagged images from `ghcr.io`, and apply manifests using native Kustomize (`kubectl apply -k`).

## Considered Options

- **Local workstation deployment script**: Rejected for primary delivery because it lacks automated git-triggered quality gates (`lint`, `tsc`, unit tests) and ties releases to a single operator's machine.
- **GitHub-hosted cloud runners**: Rejected because public runners cannot reach the private LAN cluster without opening inbound firewall holes or managing a VPN/SSH bastion.
- **GitOps operator (ArgoCD / Flux)**: Rejected as unnecessary operational overhead for three application workloads and one database in a single environment.

## Consequences

- Cluster worker nodes require outbound HTTPS access to GitHub and `ghcr.io` (authenticated via an `imagePullSecrets` token).
- All sensitive runtime configuration (`SERVER_WALLET_PRIVATE_KEY`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, PostgreSQL credentials, and GHCR pull tokens) must be provisioned out-of-band directly as Kubernetes `Secret` objects and never committed to Git.
- Smart contract compilation and deployment (`contracts/`) remain manual and out of scope for this application CI/CD pipeline.
