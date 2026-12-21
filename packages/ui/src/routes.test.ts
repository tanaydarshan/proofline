import { describe, expect, it } from 'vitest';
import { parseRoute, pathFor } from './routes';

describe('parseRoute', () => {
  it('opens Investigate by default', () => {
    expect(parseRoute('/')).toEqual({ screen: 'investigate', issueKey: undefined });
    expect(parseRoute('')).toEqual({ screen: 'investigate', issueKey: undefined });
  });

  it('reads the work item from /investigate/KEY', () => {
    expect(parseRoute('/investigate/chg-2').issueKey).toBe('CHG-2');
    expect(parseRoute('/investigate/not%20a%20key').issueKey).toBeUndefined();
  });

  it('reads project and days from the audit link Rovo returns', () => {
    expect(parseRoute('/audit', '?project=chg&days=30')).toEqual({ screen: 'audit', projectKey: 'CHG', days: 30 });
    expect(parseRoute('/audit', '?project=CHG%22&days=999')).toEqual({
      screen: 'audit',
      projectKey: undefined,
      days: undefined
    });
  });

  it('opens Policies', () => {
    expect(parseRoute('/policies')).toEqual({ screen: 'policies' });
  });

  it('round-trips screen paths', () => {
    expect(parseRoute(pathFor('audit')).screen).toBe('audit');
  });
});
