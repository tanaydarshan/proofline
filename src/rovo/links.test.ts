import { describe, expect, it } from 'vitest';
import { appPageLink, httpsOrigin, issueLink } from './links';
import { resolveSiteUrl } from './site';

const ids = { appId: 'app-123', environmentId: 'env-456' };

describe('httpsOrigin', () => {
  it('keeps only the https origin', () => {
    expect(httpsOrigin('https://acme.atlassian.net/browse/CHG-1?x=1')).toBe('https://acme.atlassian.net');
  });

  it.each(['http://acme.atlassian.net', 'javascript:alert(1)', 'not a url', '', 42, undefined])('rejects %j', (raw) => {
    expect(httpsOrigin(raw)).toBeNull();
  });
});

describe('links', () => {
  it('links to the work item', () => {
    expect(issueLink('https://acme.atlassian.net', 'CHG-2')).toBe('https://acme.atlassian.net/browse/CHG-2');
  });

  it('links to the global page, a screen inside it, and its query', () => {
    expect(appPageLink('https://acme.atlassian.net', ids)).toBe('https://acme.atlassian.net/jira/apps/app-123/env-456');
    expect(appPageLink('https://acme.atlassian.net', ids, '/audit', { project: 'CHG', days: '7' })).toBe(
      'https://acme.atlassian.net/jira/apps/app-123/env-456/audit?project=CHG&days=7'
    );
  });
});

describe('resolveSiteUrl', () => {
  const noServerInfo = async () => null;

  it('prefers a siteUrl in the payload context', async () => {
    const site = await resolveSiteUrl({ siteUrl: 'https://a.atlassian.net' }, {}, noServerInfo);
    expect(site).toEqual({ url: 'https://a.atlassian.net', source: 'context' });
  });

  it('falls back to the URL of the Jira page Rovo was opened from', async () => {
    const site = await resolveSiteUrl({ jira: { url: 'https://b.atlassian.net/browse/CHG-1' } }, {}, noServerInfo);
    expect(site).toEqual({ url: 'https://b.atlassian.net', source: 'jira-url' });
  });

  it('falls back to server info, then to nothing', async () => {
    expect(await resolveSiteUrl(undefined, undefined, async () => 'https://c.atlassian.net')).toEqual({
      url: 'https://c.atlassian.net',
      source: 'server-info'
    });
    expect(await resolveSiteUrl(undefined, undefined, noServerInfo)).toEqual({ url: null, source: 'none' });
  });
});
