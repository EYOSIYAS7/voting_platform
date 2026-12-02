import { createHash } from 'node:crypto';

/**
 * Pure helpers for the tamper-evident proposal manifest.
 *
 * At publish time the proposal's rules plus a sha256 of its full document are
 * written into the on-chain election `description`. Once mined, neither the
 * document nor the decision rules can change without detection: anyone can
 * re-hash the document and compare it with the chain.
 */

export const MANIFEST_VERSION = 1;

export interface ProposalDocument {
  title: string;
  body: string;
  category: string | null;
  format: string;
  maxSelections: number | null;
  options: { label: string; description: string | null }[];
  attachments: { name: string; url: string; sha256: string }[];
}

export interface OnChainManifest {
  v: number;
  kind: 'PROPOSAL';
  /** Ballot format */
  fmt: string;
  /** Max selections (MULTI_SELECT), otherwise 1 */
  max: number;
  /** Quorum % */
  q: number;
  /** Threshold % */
  t: number;
  /** Eligible voter count frozen at publish */
  elig: number;
  /** "sha256:<hex>" of the canonical document */
  doc: string;
}

/** JSON with recursively sorted object keys, so the hash is deterministic. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(',')}]`;
  }
  if (value !== null && typeof value === 'object') {
    const entries = Object.keys(value as Record<string, unknown>)
      .sort()
      .filter((k) => (value as Record<string, unknown>)[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${canonicalJson((value as Record<string, unknown>)[k])}`);
    return `{${entries.join(',')}}`;
  }
  return JSON.stringify(value);
}

export function hashProposalDocument(doc: ProposalDocument): string {
  return `sha256:${createHash('sha256').update(canonicalJson(doc)).digest('hex')}`;
}

export function buildOnChainManifest(params: {
  format: string;
  maxSelections: number | null;
  quorumPercent: number;
  thresholdPercent: number;
  eligibleCount: number;
  documentHash: string;
}): OnChainManifest {
  return {
    v: MANIFEST_VERSION,
    kind: 'PROPOSAL',
    fmt: params.format,
    max: params.maxSelections ?? 1,
    q: params.quorumPercent,
    t: params.thresholdPercent,
    elig: params.eligibleCount,
    doc: params.documentHash,
  };
}

/** Field order is fixed so the on-chain string is stable and human-readable. */
export function serializeManifest(m: OnChainManifest): string {
  return JSON.stringify({
    v: m.v,
    kind: m.kind,
    fmt: m.fmt,
    max: m.max,
    q: m.q,
    t: m.t,
    elig: m.elig,
    doc: m.doc,
  });
}

/** Returns null when the on-chain description is not a valid proposal manifest. */
export function parseManifest(description: string): OnChainManifest | null {
  try {
    const m = JSON.parse(description) as Partial<OnChainManifest>;
    if (
      m.kind !== 'PROPOSAL' ||
      typeof m.v !== 'number' ||
      typeof m.fmt !== 'string' ||
      typeof m.max !== 'number' ||
      typeof m.q !== 'number' ||
      typeof m.t !== 'number' ||
      typeof m.elig !== 'number' ||
      typeof m.doc !== 'string'
    ) {
      return null;
    }
    return m as OnChainManifest;
  } catch {
    return null;
  }
}

/** Builds the canonical document from DB rows. Options are ordered by `position`. */
export function buildProposalDocument(
  election: {
    title: string;
    body: string | null;
    proposalCategory: string | null;
    ballotFormat: string | null;
    maxSelections: number | null;
    attachments: { name: string; url: string; sha256: string }[] | null;
  },
  options: { label: string; description: string | null; position: number }[],
): ProposalDocument {
  return {
    title: election.title,
    body: election.body ?? '',
    category: election.proposalCategory,
    format: election.ballotFormat ?? '',
    maxSelections: election.maxSelections,
    options: [...options]
      .sort((a, b) => a.position - b.position)
      .map((o) => ({ label: o.label, description: o.description ?? null })),
    attachments: (election.attachments ?? []).map((a) => ({
      name: a.name,
      url: a.url,
      sha256: a.sha256,
    })),
  };
}
