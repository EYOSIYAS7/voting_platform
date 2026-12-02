/**
 * Decision voting — live end-to-end test against a running stack.
 *
 * Skipped unless E2E_API_URL is set, because it needs a real Postgres, a chain
 * with VotingPlatform deployed, and a backend wired to both. Recipe:
 *
 *   docker run -d --name voting_e2e_pg -e POSTGRES_PASSWORD=e2e_test \
 *     -e POSTGRES_DB=voting_platform_e2e -p 5436:5432 postgres:16-alpine
 *   (contracts)  npx hardhat node                      # chain on :8545
 *   (contracts)  deploy VotingPlatform to --network localhost (note the address;
 *                scripts/deploy.js also overwrites the frontend ABI JSON)
 *   (backend)    export DB_PORT=5436 DB_PASSWORD=e2e_test DB_DATABASE=voting_platform_e2e \
 *                  PORT=3011 SEPOLIA_RPC_URL=http://127.0.0.1:8545 CHAIN_ID=31337 \
 *                  CONTRACT_ADDRESS=<address> SERVER_WALLET_PRIVATE_KEY=<hardhat account #0> \
 *                  ADMIN_EMAIL=admin@e2e.test ADMIN_PASSWORD=Admin@123456
 *                pnpm seed && node dist/main.js
 *   (backend)    E2E_API_URL=http://localhost:3011/api pnpm test:e2e decision-voting
 *
 * Never point this at a real database: it creates employees and proposals.
 */
import { describe, it, expect, beforeAll } from 'vitest';

const BASE = process.env.E2E_API_URL;
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? 'admin@e2e.test';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? 'Admin@123456';
const VOTER_PASSWORD = 'Voter@123456';

type Res = { status: number; data: any };

async function call(method: string, path: string, token?: string, body?: unknown): Promise<Res> {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data: any = text;
  try {
    data = JSON.parse(text);
  } catch {
    /* non-JSON body */
  }
  return { status: res.status, data };
}

async function ok(method: string, path: string, token?: string, body?: unknown) {
  const r = await call(method, path, token, body);
  if (r.status >= 400) throw new Error(`${method} ${path} → ${r.status} ${JSON.stringify(r.data)}`);
  return r.data;
}

async function login(email: string, password: string): Promise<string> {
  return (await ok('POST', '/auth/login', undefined, { email, password })).accessToken;
}

const optId = (p: any, label: string): string => p.options.find((o: any) => o.label === label).id;
const tally = (r: any): Record<string, number> =>
  Object.fromEntries(r.options.map((o: any) => [o.label, o.votes]));

describe.skipIf(!BASE)('Decision voting (live stack)', { timeout: 120_000 }, () => {
  let admin: string;
  let orgId: string;
  let voters: string[] = []; // tokens: admin + 3 employees
  const runTag = Date.now().toString(36);

  async function createAndOpen(dto: Record<string, unknown>) {
    const p = await ok('POST', '/proposals', admin, {
      organizationId: orgId,
      body: `Full text of: ${String(dto.title)}`,
      category: 'PROCUREMENT',
      quorumPercent: 50,
      thresholdPercent: 50,
      startDate: new Date(Date.now() + 86_400_000).toISOString(),
      endDate: new Date(Date.now() + 2 * 86_400_000).toISOString(),
      // Restrict to this run's voters so earlier runs don't change the counts
      eligibilityRules: voterEmployeeIds.map((employeeId) => ({ employeeId })),
      ...dto,
    });
    return ok('PATCH', `/proposals/${p.id}/status`, admin, { status: 'ACTIVE' });
  }
  const voterEmployeeIds: string[] = [];

  beforeAll(async () => {
    admin = await login(ADMIN_EMAIL, ADMIN_PASSWORD);
    const [org] = await ok('GET', '/organizations', admin);
    orgId = org.id;
    const units = await ok('GET', `/organizational-units?organizationId=${orgId}`, admin);
    const positions = await ok('GET', '/positions', admin);
    const me = await ok('GET', '/auth/me', admin);
    voterEmployeeIds.push(me.employee.id);
    voters.push(admin);

    for (let i = 1; i <= 3; i++) {
      const email = `voter${i}.${runTag}@e2e.test`;
      const emp = await ok('POST', '/employees', admin, {
        employeeId: `E2E-${runTag}-${i}`,
        firstName: 'Voter',
        lastName: String(i),
        email,
        organizationalUnitId: units[0].id,
        positionId: positions[0]?.id,
      });
      // New employees start PENDING; rules default to requiring ACTIVE.
      await ok('PATCH', `/employees/${emp.id}`, admin, { status: 'ACTIVE' });
      await ok('POST', '/auth/accounts', admin, { employeeId: emp.id, temporaryPassword: 'Temp@123456' });
      const temp = await login(email, 'Temp@123456');
      await ok('POST', '/auth/change-password', temp, {
        currentPassword: 'Temp@123456',
        newPassword: VOTER_PASSWORD,
      });
      voters.push(await login(email, VOTER_PASSWORD));
      voterEmployeeIds.push(emp.id);
    }
    expect(voterEmployeeIds).toHaveLength(4);
  });

  it('YES_NO_ABSTAIN: anchors manifest, serialises parallel ballots, passes 2/1/1', async () => {
    const p = await createAndOpen({ title: `Approve audit budget ${runTag}`, ballotFormat: 'YES_NO_ABSTAIN' });
    expect(p.status).toBe('ACTIVE');
    expect(p.onChainElectionId).toBeTruthy();
    expect(p.onChainPublishBlock).toBeTruthy();
    expect(p.eligibleCountAtPublish).toBe(4);
    expect(p.documentHash).toMatch(/^sha256:[0-9a-f]{64}$/);

    const picks = ['Yes', 'Yes', 'No', 'Abstain'];
    const res = await Promise.all(
      voters.map((t, i) => call('POST', `/proposals/${p.id}/vote`, t, { optionIds: [optId(p, picks[i])] })),
    );
    expect(res.map((r) => r.status)).toEqual([201, 201, 201, 201]);
    expect((await call('POST', `/proposals/${p.id}/vote`, voters[1], { optionIds: [optId(p, 'No')] })).status).toBe(409);

    const live = await ok('GET', `/proposals/${p.id}/results`, admin);
    expect(live.outcome).toMatchObject({ final: false, outcome: 'PASSED' });

    await ok('PATCH', `/proposals/${p.id}/status`, admin, { status: 'ENDED' });
    const r = await ok('GET', `/proposals/${p.id}/results`, admin);
    expect(r).toMatchObject({ turnout: 4, turnoutSource: 'chain' });
    expect(r.outcome).toMatchObject({ final: true, outcome: 'PASSED' });
    expect(tally(r)).toEqual({ Yes: 2, No: 1, Abstain: 1 });
    expect((await ok('GET', `/proposals/${p.id}`, admin)).outcome).toBe('PASSED');

    const v = await ok('GET', `/proposals/${p.id}/verify`, voters[1]);
    expect(v.documentHash.matches).toBe(true);
    expect(v.rulesMatchDatabase).toBe(true);
    expect(v.allOptionsMatch).toBe(true);
    expect(v.turnout.matches).toBe(true);
    expect(v.myBallot).toMatchObject({ voted: true });
    expect(v.myBallot.txHashes).toHaveLength(1);
  });

  it('SINGLE_CHOICE: validates ballots, blocks concurrent double vote, Vendor A wins', async () => {
    const p = await createAndOpen({
      title: `Select laptop vendor ${runTag}`,
      ballotFormat: 'SINGLE_CHOICE',
      options: [{ label: 'Vendor A', description: '$48k' }, { label: 'Vendor B' }, { label: 'Vendor C' }],
    });
    const url = `/proposals/${p.id}/vote`;
    expect((await call('POST', url, voters[1], { optionIds: [optId(p, 'Vendor A'), optId(p, 'Vendor B')] })).status).toBe(400);
    expect((await call('POST', url, voters[1], { optionIds: ['00000000-0000-4000-8000-000000000000'] })).status).toBe(400);

    const race = await Promise.all([
      call('POST', url, voters[1], { optionIds: [optId(p, 'Vendor A')] }),
      call('POST', url, voters[1], { optionIds: [optId(p, 'Vendor B')] }),
    ]);
    expect(race.map((r) => r.status).sort((a, b) => a - b)).toEqual([201, 409]);
    const first = race[0].status === 201 ? 'Vendor A' : 'Vendor B';

    await ok('POST', url, voters[0], { optionIds: [optId(p, first === 'Vendor A' ? 'Vendor B' : 'Vendor A')] });
    await ok('POST', url, voters[2], { optionIds: [optId(p, 'Vendor A')] });
    await ok('POST', url, voters[3], { optionIds: [optId(p, 'Vendor C')] });

    await ok('PATCH', `/proposals/${p.id}/status`, admin, { status: 'ENDED' });
    const r = await ok('GET', `/proposals/${p.id}/results`, admin);
    expect(tally(r)).toEqual({ 'Vendor A': 2, 'Vendor B': 1, 'Vendor C': 1 });
    expect(r.outcome.outcome).toBe('PASSED');
    expect(r.outcome.winningOptionIds).toEqual([optId(p, 'Vendor A')]);
  });

  it('MULTI_SELECT: one tx per selection, turnout = distinct voters, top 2 win', async () => {
    const p = await createAndOpen({
      title: `Shortlist initiatives ${runTag}`,
      ballotFormat: 'MULTI_SELECT',
      maxSelections: 2,
      category: 'PROJECT',
      options: [{ label: 'Alpha' }, { label: 'Beta' }, { label: 'Gamma' }, { label: 'Delta' }],
    });
    const url = `/proposals/${p.id}/vote`;
    expect((await call('POST', url, voters[1], { optionIds: ['Alpha', 'Beta', 'Gamma'].map((l) => optId(p, l)) })).status).toBe(400);

    const ballots = [['Alpha', 'Beta'], ['Alpha', 'Gamma'], ['Alpha', 'Beta'], ['Beta']];
    const res = await Promise.all(
      voters.map((t, i) => call('POST', url, t, { optionIds: ballots[i].map((l) => optId(p, l)) })),
    );
    expect(res.map((r) => [r.status, r.data.complete])).toEqual(Array(4).fill([201, true]));
    expect(res[0].data.txHashes).toHaveLength(2);

    await ok('PATCH', `/proposals/${p.id}/status`, admin, { status: 'ENDED' });
    const r = await ok('GET', `/proposals/${p.id}/results`, admin);
    expect(r).toMatchObject({ turnout: 4, totalSelections: 7 });
    expect(tally(r)).toEqual({ Alpha: 3, Beta: 3, Gamma: 1, Delta: 0 });
    expect(r.outcome.outcome).toBe('PASSED');
    expect(new Set(r.outcome.winningOptionIds)).toEqual(new Set([optId(p, 'Alpha'), optId(p, 'Beta')]));

    const v = await ok('GET', `/proposals/${p.id}/verify`, admin);
    expect(v.turnout.matches).toBe(true);
    expect(v.documentHash.matches).toBe(true);
  });

  it('reports NO_QUORUM when turnout is below quorum', async () => {
    const p = await createAndOpen({ title: `Remote-work policy ${runTag}`, ballotFormat: 'YES_NO_ABSTAIN', category: 'POLICY', quorumPercent: 100 });
    await ok('POST', `/proposals/${p.id}/vote`, voters[1], { optionIds: [optId(p, 'Yes')] });
    await ok('PATCH', `/proposals/${p.id}/status`, admin, { status: 'ENDED' });
    expect((await ok('GET', `/proposals/${p.id}/results`, admin)).outcome.outcome).toBe('NO_QUORUM');
  });

  it('keeps proposals out of /elections, locks published content, enforces permissions', async () => {
    const elections = await ok('GET', '/elections', admin);
    expect(elections.every((e: any) => e.kind !== 'PROPOSAL')).toBe(true);
    expect((await ok('GET', '/proposals/mine', voters[2])).length).toBeGreaterThanOrEqual(4);

    const ended = (await ok('GET', '/proposals', admin)).find((x: any) => x.status === 'ENDED');
    expect((await call('PUT', `/proposals/${ended.id}`, admin, { body: 'tampered' })).status).toBe(400);
    expect((await call('POST', '/proposals', voters[1], { title: 'x' })).status).toBe(403);
  });
});
