import { describe, expect, it } from 'vitest';
import { parseProjectPage, parseWorkTypes, readProjects, readSiteMetadata, type SiteReads } from './siteMetadata';

const STATUSES_BODY = [
  {
    id: '10009',
    name: '[System] Change',
    subtask: false,
    statuses: [
      { id: '10013', name: 'Authorize', statusCategory: { key: 'indeterminate' } },
      { id: '10011', name: 'Implementing', statusCategory: { key: 'indeterminate' } }
    ]
  },
  { id: '10003', name: 'Sub-task', subtask: true, statuses: [] }
];

function reads(pages: unknown[], overrides: Partial<SiteReads> = {}): SiteReads {
  let clock = 0;
  return {
    searchProjects: async (startAt) => ({ status: 200, body: pages[startAt === 0 ? 0 : 1] }),
    projectStatuses: async () => ({ status: 200, body: STATUSES_BODY }),
    now: () => clock++,
    ...overrides
  };
}

const PAGE_1 = {
  isLast: false,
  values: [
    { id: '10201', key: 'CHG', name: 'Change Management', projectTypeKey: 'service_desk' },
    { id: '10300', key: 'DEV', name: 'Dev', projectTypeKey: 'software' }
  ]
};
const PAGE_2 = { isLast: true, values: [{ id: '10400', key: 'OPS', name: 'Ops', projectTypeKey: 'business' }] };

describe('site metadata parsing', () => {
  it('reads project pages and skips malformed rows', () => {
    const page = parseProjectPage({ isLast: true, values: [{ id: '1', key: 'A' }, { name: 'no id' }] });
    expect(page).toEqual({ projects: [{ id: '1', key: 'A', name: 'A', projectTypeKey: 'unknown' }], isLast: true });
    expect(parseProjectPage(null)).toEqual({ projects: [], isLast: true });
  });

  it('reads work types with status ids and categories', () => {
    expect(parseWorkTypes(STATUSES_BODY)).toEqual([
      {
        id: '10009',
        name: '[System] Change',
        subtask: false,
        statuses: [
          { id: '10013', name: 'Authorize', categoryKey: 'indeterminate' },
          { id: '10011', name: 'Implementing', categoryKey: 'indeterminate' }
        ]
      },
      { id: '10003', name: 'Sub-task', subtask: true, statuses: [] }
    ]);
    expect(parseWorkTypes({ not: 'a list' })).toEqual([]);
  });
});

describe('readSiteMetadata', () => {
  it('pages through projects and reads every project once', async () => {
    const seen: string[] = [];
    const result = await readSiteMetadata(
      reads([PAGE_1, PAGE_2], {
        projectStatuses: async (id) => {
          seen.push(id);
          return { status: 200, body: STATUSES_BODY };
        }
      }),
      1_000
    );
    expect(result.complete).toBe(true);
    expect(result.projects.map((project) => project.key)).toEqual(['CHG', 'DEV', 'OPS']);
    expect(seen.sort()).toEqual(['10201', '10300', '10400']);
    expect(result.projects[0]?.workTypes[0]?.statuses[1]?.id).toBe('10011');
  });

  it('marks the result partial when a project cannot be read, and keeps the rest', async () => {
    const result = await readSiteMetadata(
      reads([PAGE_1, PAGE_2], {
        projectStatuses: async (id) => (id === '10300' ? { status: 403, body: {} } : { status: 200, body: STATUSES_BODY })
      }),
      1_000
    );
    expect(result.complete).toBe(false);
    expect(result.projects.map((project) => project.key)).toEqual(['CHG', 'OPS']);
  });

  it('stops at the deadline and says so', async () => {
    const result = await readSiteMetadata(reads([PAGE_1, PAGE_2]), 0);
    expect(result).toEqual({ projects: [], complete: false });
  });

  it('marks the project list partial when a search page fails', async () => {
    const listed = await readProjects(
      reads([PAGE_1], { searchProjects: async (startAt) => (startAt === 0 ? { status: 200, body: PAGE_1 } : { status: 500, body: {} }) }),
      1_000
    );
    expect(listed).toEqual({ projects: expect.any(Array), complete: false });
    expect(listed.projects).toHaveLength(2);
  });
});
