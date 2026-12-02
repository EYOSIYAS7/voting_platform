import { describe, it, expect } from 'vitest';
import {
  buildOnChainManifest,
  buildProposalDocument,
  canonicalJson,
  hashProposalDocument,
  parseManifest,
  serializeManifest,
} from './proposal-manifest.js';

const election = {
  title: 'Pick laptop vendor',
  body: 'Compare quotes.',
  proposalCategory: 'PROCUREMENT',
  ballotFormat: 'SINGLE_CHOICE',
  maxSelections: null,
  attachments: [{ name: 'q.pdf', url: 'https://x/q.pdf', sha256: 'a'.repeat(64) }],
};
const options = [
  { label: 'Vendor B', description: null, position: 1 },
  { label: 'Vendor A', description: 'cheapest', position: 0 },
];

describe('proposal manifest', () => {
  it('canonical JSON sorts keys recursively', () => {
    expect(canonicalJson({ b: 1, a: { d: [2, { z: 1, y: 2 }], c: null } })).toBe(
      '{"a":{"c":null,"d":[2,{"y":2,"z":1}]},"b":1}',
    );
  });

  it('document hash is deterministic and independent of row order', () => {
    const h1 = hashProposalDocument(buildProposalDocument(election, options));
    const h2 = hashProposalDocument(buildProposalDocument(election, [...options].reverse()));
    expect(h1).toBe(h2);
    expect(h1).toMatch(/^sha256:[a-f0-9]{64}$/);
  });

  it('any content change changes the hash', () => {
    const h1 = hashProposalDocument(buildProposalDocument(election, options));
    const h2 = hashProposalDocument(buildProposalDocument({ ...election, body: 'Compare quotes!' }, options));
    const h3 = hashProposalDocument(
      buildProposalDocument(election, [{ ...options[0], label: 'Vendor C' }, options[1]]),
    );
    expect(new Set([h1, h2, h3]).size).toBe(3);
  });

  it('serialize/parse round-trips and rejects non-manifests', () => {
    const m = buildOnChainManifest({
      format: 'MULTI_SELECT',
      maxSelections: 3,
      quorumPercent: 50,
      thresholdPercent: 67,
      eligibleCount: 124,
      documentHash: 'sha256:' + 'b'.repeat(64),
    });
    expect(parseManifest(serializeManifest(m))).toEqual(m);
    expect(parseManifest('Election of the board')).toBeNull();
    expect(parseManifest('{"kind":"ELECTION"}')).toBeNull();
  });
});
