import { describe, expect, it } from 'vitest';
import { canonicalJson, selectVersion, type PolicyVersion } from '@proofline/engine';
import { createHash } from 'node:crypto';
import { CONFLICT_MESSAGE, hashMatches, policyHash, publishPolicy } from './publish';
import { DEC_22_2026, JAN_1_2026, MemoryPolicyStore, approvalDraft } from './testStore';

function deps(store = new MemoryPolicyStore(), now = DEC_22_2026) {
  return { store, now: () => now };
}

describe('publishPolicy', () => {
  it('publishes version 1 with server time and the chosen "applies from" date', async () => {
    const store = new MemoryPolicyStore();
    const result = await publishPolicy(approvalDraft(), deps(store));
    expect(result.kind).toBe('PUBLISHED');
    if (result.kind !== 'PUBLISHED') return;
    expect(result.version).toMatchObject({ version: 1, publishedAtMs: DEC_22_2026, effectiveFromMs: JAN_1_2026 });
    expect(store.rows.get('standard-change#1')).toEqual(result.version);
  });

  it('hashes the canonical JSON of the version without "hash"', async () => {
    const result = await publishPolicy(approvalDraft(), deps());
    if (result.kind !== 'PUBLISHED') throw new Error('expected PUBLISHED');
    const unsigned: Record<string, unknown> = { ...result.version };
    delete unsigned.hash;
    const expected = createHash('sha256').update(canonicalJson(unsigned), 'utf8').digest('hex');
    expect(result.version.hash).toBe(expected);
    expect(result.version.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hashMatches(result.version)).toBe(true);
    expect(hashMatches({ ...result.version, name: 'Edited later' })).toBe(false);
  });

  it('gives the same hash whatever the key order', () => {
    const a = { b: 1, a: [{ y: 2, x: 1 }] };
    const b = { a: [{ x: 1, y: 2 }], b: 1 };
    expect(policyHash(a as never)).toBe(policyHash(b as never));
  });

  it('numbers each version as the highest stored plus one (P5)', async () => {
    const store = new MemoryPolicyStore();
    await publishPolicy(approvalDraft(), deps(store));
    const second = await publishPolicy(approvalDraft({ name: 'Standard change v2' }), deps(store, DEC_22_2026 + 1000));
    expect(second.kind === 'PUBLISHED' && second.version.version).toBe(2);
    expect(store.rows.get('standard-change#1')?.name).toBe('Standard change');
  });

  it('never accepts a server field from a draft (P1, P6)', async () => {
    const result = await publishPolicy(approvalDraft({ publishedAtMs: 0 }), deps());
    expect(result.kind).toBe('REJECTED');
  });

  it('rejects a new version that applies from an earlier date than the previous one (P6)', async () => {
    const store = new MemoryPolicyStore();
    await publishPolicy(approvalDraft({ effectiveFromMs: Date.UTC(2026, 5, 1) }), deps(store));
    const result = await publishPolicy(approvalDraft({ effectiveFromMs: JAN_1_2026 }), deps(store));
    expect(result.kind).toBe('REJECTED');
    if (result.kind !== 'REJECTED') return;
    expect(result.errors).toEqual([
      expect.objectContaining({ check: 'P6', path: '$.effectiveFromMs', message: expect.stringContaining('version 1 applies from') })
    ]);
    expect(store.rows.size).toBe(1);
  });

  it('allows the same "applies from" date as the previous version', async () => {
    const store = new MemoryPolicyStore();
    await publishPolicy(approvalDraft(), deps(store));
    expect((await publishPolicy(approvalDraft(), deps(store))).kind).toBe('PUBLISHED');
  });

  it('returns validation errors and writes nothing', async () => {
    const store = new MemoryPolicyStore();
    const result = await publishPolicy(approvalDraft({ policyId: 'Bad Id' }), deps(store));
    expect(result.kind).toBe('REJECTED');
    expect(store.rows.size).toBe(0);
  });

  it('passes P8 warnings through on success', async () => {
    const draft = approvalDraft({
      rules: [{ ...(approvalDraft().rules as Record<string, unknown>[])[0], windowMs: 60_000 }]
    });
    const result = await publishPolicy(draft, { ...deps(), observedSkewMs: 30_000 });
    expect(result.kind).toBe('PUBLISHED');
    expect(result.kind === 'PUBLISHED' && result.warnings.map((issue) => issue.check)).toEqual(['P8']);
  });

  it('re-reads and retries once when another publisher takes the version number', async () => {
    const store = new MemoryPolicyStore();
    const first = await publishPolicy(approvalDraft(), deps(store));
    if (first.kind !== 'PUBLISHED') throw new Error('expected PUBLISHED');
    store.raceQueue.push({ ...first.version, version: 2, name: 'Theirs' });
    const result = await publishPolicy(approvalDraft({ name: 'Ours' }), deps(store));
    expect(result.kind === 'PUBLISHED' && result.version.version).toBe(3);
    expect(store.rows.get('standard-change#2')?.name).toBe('Theirs');
  });

  it('reports a conflict after the retry also loses', async () => {
    const store = new MemoryPolicyStore();
    const first = await publishPolicy(approvalDraft(), deps(store));
    if (first.kind !== 'PUBLISHED') throw new Error('expected PUBLISHED');
    store.raceQueue.push({ ...first.version, version: 2 }, { ...first.version, version: 3 });
    expect(await publishPolicy(approvalDraft(), deps(store))).toEqual({ kind: 'CONFLICT', message: CONFLICT_MESSAGE });
  });

  it('a policy published today still covers older changes through its "applies from" date (design fix 1)', async () => {
    const result = await publishPolicy(approvalDraft(), deps());
    if (result.kind !== 'PUBLISHED') throw new Error('expected PUBLISHED');
    const versions: PolicyVersion[] = [result.version];
    // CHG-1 entered Implementing on 21 Dec 2026, before this version was published on 22 Dec.
    const gateMs = Date.UTC(2026, 11, 21, 21, 7, 46);
    expect(selectVersion(versions, gateMs, 2000)).toEqual({ kind: 'VERSION', version: result.version });
  });
});
