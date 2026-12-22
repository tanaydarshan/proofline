import { describe, expect, it } from 'vitest';
import { DEMO_SITE_IDS, seedPolicies } from './index';
import { validateDraft } from '../validate';

describe('seed policies', () => {
  it('gives only the standard change policy on the demo site today', () => {
    const seeds = seedPolicies(DEMO_SITE_IDS);
    expect(seeds.map((seed) => seed.policyId)).toEqual(['standard-change']);
    expect(seeds[0]?.rules[0]).toMatchObject({ gateStatusIds: ['10011'], approvalName: 'Authorize' });
  });

  it('adds the normal and emergency policies when their ids exist, and all three validate', () => {
    const seeds = seedPolicies({
      ...DEMO_SITE_IDS,
      riskAssessedStatusId: '10012',
      emergencyTypeId: '10050',
      emergencyWindowMs: 120_000
    });
    expect(seeds.map((seed) => seed.policyId)).toEqual(['standard-change', 'normal-change', 'emergency-change']);
    for (const seed of seeds) {
      expect(validateDraft(seed)).toMatchObject({ ok: true, warnings: [] });
    }
  });
});
