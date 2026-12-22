import { describe, expect, it } from 'vitest';
import { auditJql, listChangeKeys, MAX_AUDIT_KEYS, type KeyPage, type SearchKeys } from './listChangeKeys';

const licensed = { accountType: 'licensed' };
const now = () => 0;

function pages(...given: KeyPage[]): SearchKeys & { jql: string[] } {
  const jql: string[] = [];
  const search = Object.assign(
    async (query: string) => {
      jql.push(query);
      return given.shift() ?? { status: 200, keys: [], last: true };
    },
    { jql }
  );
  return search;
}

describe('listChangeKeys', () => {
  it('lists every page of keys the user can see', async () => {
    const search = pages(
      { status: 200, keys: ['CHG-1', 'CHG-2'], nextPageToken: 't', last: false },
      { status: 200, keys: ['CHG-3'], last: true }
    );
    const answer = await listChangeKeys({ projectKey: ' chg ', days: '30' }, licensed, search, now);
    expect(answer).toEqual({ kind: 'KEYS', projectKey: 'CHG', days: 30, keys: ['CHG-1', 'CHG-2', 'CHG-3'], complete: true });
    expect(search.jql[0]).toBe(auditJql('CHG', 30));
  });

  it('stops at the cap and says the list is not complete', async () => {
    const many = Array.from({ length: 150 }, (_, index) => `CHG-${index + 1}`);
    const search = pages(
      { status: 200, keys: many, nextPageToken: 'a', last: false },
      { status: 200, keys: many, nextPageToken: 'b', last: false }
    );
    const answer = await listChangeKeys({ projectKey: 'CHG' }, licensed, search, now);
    expect(answer.kind === 'KEYS' && answer.keys.length).toBe(MAX_AUDIT_KEYS);
    expect(answer.kind === 'KEYS' && answer.complete).toBe(false);
  });

  it('refuses bad input before searching, and unlicensed users', async () => {
    const search = pages();
    expect(await listChangeKeys({ projectKey: 'x" OR 1=1' }, licensed, search, now)).toEqual({
      kind: 'ERROR',
      message: 'Enter a project key such as CHG.'
    });
    expect((await listChangeKeys({ projectKey: 'CHG' }, { accountType: 'customer' }, search, now)).kind).toBe('ERROR');
    expect(search.jql).toEqual([]);
  });

  it('says plainly when the project is hidden or Jira is unavailable', async () => {
    const hidden = await listChangeKeys({ projectKey: 'SEC' }, licensed, pages({ status: 400, keys: [], last: true }), now);
    expect(hidden).toEqual({ kind: 'ERROR', message: "You can't view project SEC in Jira, or it does not exist." });
    const down = await listChangeKeys({ projectKey: 'SEC' }, licensed, pages({ status: 503, keys: [], last: true }), now);
    expect(down.kind).toBe('ERROR');
  });
});
