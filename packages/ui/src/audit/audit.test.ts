import { describe, expect, it } from 'vitest';
import { SAMPLE_RESULT } from '../investigate/sample';
import type { InvestigationView } from '../investigate/view';
import { auditCsv, auditMarkdown, runPool, summarize, toRow, type AuditItem } from './audit';

const result = (fields: Partial<InvestigationView>): InvestigationView => ({ ...SAMPLE_RESULT, ...fields });
const item = (issueKey: string, view: InvestigationView): AuditItem => ({ issueKey, answer: { kind: 'RESULT', result: view } });

const compliantEval = { ...SAMPLE_RESULT.evaluations[0]!, verdict: 'COMPLIANT' as const, reasonText: 'The approval was complete before the work started.' };
const appEval = { ...SAMPLE_RESULT.evaluations[0]!, gateActorType: 'APP' as const };
const inconclusiveEval = {
  ...SAMPLE_RESULT.evaluations[0]!,
  verdict: 'INCONCLUSIVE' as const,
  reasonText: 'No approval observable at this gate. This does not prove that none ever existed.'
};

const items: AuditItem[] = [
  item('CHG-1', result({ issueKey: 'CHG-1', headline: 'COMPLIANT', evaluations: [compliantEval] })),
  item('CHG-2', SAMPLE_RESULT),
  item('CHG-7', result({ issueKey: 'CHG-7', evaluations: [appEval] })),
  item('CHG-3', result({ issueKey: 'CHG-3', headline: 'INCONCLUSIVE', evaluations: [inconclusiveEval] })),
  item('CHG-5', result({ issueKey: 'CHG-5', mode: 'PREFLIGHT', headline: 'INCONCLUSIVE', evaluations: [inconclusiveEval] })),
  item('CHG-6', result({ issueKey: 'CHG-6', headline: 'NOT_APPLICABLE', evaluations: [] })),
  { issueKey: 'CHG-9', answer: { kind: 'DENIED', message: "You can't view this request in Jira." } }
];
const rows = items.map(toRow);

describe('audit summary', () => {
  it('counts recorded verdicts apart from pre-flight, uncovered and unchecked requests', () => {
    expect(summarize(rows)).toMatchObject({
      checked: 7,
      compliant: 1,
      nonCompliant: 2,
      inconclusive: 1,
      notApplicable: 1,
      notStarted: 1,
      notChecked: 1,
      compliantPercent: 25,
      exceptionsMovedByApp: 1
    });
  });

  it('groups inconclusive results by their plain reason', () => {
    expect(summarize(rows).inconclusiveByReason).toEqual([{ reason: inconclusiveEval.reasonText, count: 1 }]);
  });

  it('shows pre-flight rows as not started, never as a verdict on work', () => {
    const preflight = rows.find((row) => row.issueKey === 'CHG-5');
    expect(preflight).toMatchObject({ label: 'Not ready yet', notStarted: true, movedBy: 'Not started', gateAtMs: null });
  });

  it('shows why a request was not checked, with no data', () => {
    expect(rows.at(-1)).toMatchObject({ verdict: null, label: 'Not checked', reason: "You can't view this request in Jira.", evidence: [] });
  });
});

describe('audit pack', () => {
  const header = { projectKey: 'CHG', days: 7, checkedAtMs: Date.UTC(2026, 11, 22, 6), siteUrl: 'https://example.atlassian.net' };

  it('writes CSV with quoted cells, absolute evidence links and UTC times', () => {
    const csv = auditCsv(rows, header);
    expect(csv.split('\n')[0]).toBe('"Key","Result","Reason","Work started (UTC)","Moved by","Policy version","Evidence"');
    expect(csv).toContain('"CHG-2","Not compliant","Work started before the approval was complete."');
    expect(csv).toContain('https://example.atlassian.net/browse/CHG-2');
    expect(csv).toMatch(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z/);
  });

  it('writes Markdown with the summary and one table row per request', () => {
    const markdown = auditMarkdown(rows, summarize(rows), header);
    expect(markdown).toContain('# ProofLine audit: CHG, the last 7 days');
    expect(markdown).toContain('- 25% compliant: 1 compliant, 2 not compliant, 1 inconclusive');
    expect(markdown.split('\n').filter((line) => line.startsWith('| CHG-'))).toHaveLength(7);
    expect(markdown).toContain('Change approval (CHG) v1');
  });
});

describe('runPool', () => {
  it('runs every item at most `limit` at a time and reports each result at its index', async () => {
    let running = 0;
    let peak = 0;
    const seen: [number, number][] = [];
    await runPool([1, 2, 3, 4, 5], 2, async (value) => {
      running += 1;
      peak = Math.max(peak, running);
      await new Promise((resolve) => setTimeout(resolve, 1));
      running -= 1;
      return value * 10;
    }, (index, value) => seen.push([index, value]));
    expect(peak).toBe(2);
    expect(seen.sort((a, b) => a[0] - b[0])).toEqual([[0, 10], [1, 20], [2, 30], [3, 40], [4, 50]]);
  });
});
