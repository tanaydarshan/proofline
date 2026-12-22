import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('@forge/bridge', () => ({ router: { open: vi.fn(async () => undefined) } }));

const { ResultView } = await import('./ResultView');
const { SAMPLE_RESULT } = await import('./sample');
const { actorText, completenessText, evidencePath, headlineText } = await import('./view');

describe('ResultView', () => {
  const html = renderToStaticMarkup(<ResultView result={SAMPLE_RESULT} />);

  it('shows the headline, the plain reason and who moved it', () => {
    expect(html).toContain('Not compliant');
    expect(html).toContain('CHG-2');
    expect(html).toContain('Work started before the approval was complete.');
    expect(html).toContain('Moved by a person');
  });

  it('links each piece of evidence to Jira, and shows the policy version line', () => {
    expect(html).toContain('href="/browse/CHG-2?page=com.atlassian.jira.plugin.system.issuetabpanels%3Achangehistory-tabpanel"');
    expect(html).toContain('Authorize: approved');
    expect(html).toContain('Change approval (CHG) v1, applies from');
    expect(html).toContain('Reason code GATE_BEFORE_APPROVAL');
  });

  it('lists gates nothing covered separately', () => {
    expect(html).toContain('Not judged');
    expect(html).toContain('No policy was in force at that time.');
  });

  it('keeps the panel compact: no evidence list, no "Not judged"', () => {
    const compact = renderToStaticMarkup(<ResultView result={SAMPLE_RESULT} compact />);
    expect(compact).toContain('Work started before the approval was complete.');
    expect(compact).not.toContain('Open in Jira');
    expect(compact).not.toContain('Not judged');
  });

  it('shows pre-flight as "not started", never as a time the work started', () => {
    const pending = {
      ...SAMPLE_RESULT.evaluations[0]!,
      verdict: 'INCONCLUSIVE' as const,
      reason: 'PREFLIGHT_APPROVAL_PENDING' as const,
      reasonText: 'The required approval is still pending.',
      preflight: { approvalName: 'Authorize', approvalCompletedAtMs: null },
      gateAtMs: null,
      evidence: []
    };
    const preflight = renderToStaticMarkup(
      <ResultView result={{ ...SAMPLE_RESULT, mode: 'PREFLIGHT', headline: 'INCONCLUSIVE', evaluations: [pending] }} />
    );
    expect(preflight).toContain('Not ready yet');
    expect(preflight).toContain('>Not ready</span>');
    expect(preflight).toContain('Not ready yet: Authorize is pending');
    expect(preflight).toContain('Work has not started yet');
    expect(preflight).not.toContain('Work started ');
    expect(preflight).not.toContain('Not compliant');
  });

  it('never links sample evidence to this site, but still lists it', () => {
    const sample = renderToStaticMarkup(<ResultView result={SAMPLE_RESULT} sample />);
    expect(sample).not.toContain('href=');
    expect(sample).not.toContain('Open in Jira');
    expect(sample).toContain('Authorize: approved');
    expect(sample).toContain('Not compliant');
  });
});

describe('view helpers', () => {
  it('pre-flight never says "Not compliant"', () => {
    expect(headlineText({ mode: 'PREFLIGHT', headline: 'COMPLIANT' })).toBe('Ready to start');
    expect(headlineText({ mode: 'PREFLIGHT', headline: 'NON_COMPLIANT' })).toBe('Not ready yet');
    expect(headlineText({ mode: 'PREFLIGHT', headline: 'INCONCLUSIVE' })).toBe('Not ready yet');
  });

  it('describes who moved it without names', () => {
    expect(actorText('APP')).toBe('Moved by an app, automation or agent');
    expect(actorText('UNKNOWN')).toBe('Who moved it is not recorded');
  });

  it('says plainly what could not be read', () => {
    expect(completenessText({ stable: true, issue: 'COMPLETE', approvals: 'COMPLETE', changelog: 'COMPLETE' })).toBe(
      'Read the request, its approvals and its full history.'
    );
    expect(completenessText({ stable: false, issue: 'COMPLETE', approvals: 'FAILED', changelog: 'PARTIAL' })).toBe(
      'Could not read all of its approvals and its history. The request changed while it was being read.'
    );
  });

  it('has no link for policy evidence', () => {
    expect(evidencePath('CHG-1', { kind: 'POLICY', id: 'p', atMs: null, note: '' })).toBeNull();
    expect(evidencePath('CHG-1', { kind: 'APPROVAL', id: '1', atMs: null, note: '' })).toBe('/browse/CHG-1');
  });
});
