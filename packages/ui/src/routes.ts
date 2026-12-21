// Screens of the global page and their URL paths. Rovo links point at these paths
// (for example /audit?project=CHG&days=7), so keep them stable.

export type Screen = 'investigate' | 'audit' | 'policies';

export const SCREENS: { id: Screen; label: string }[] = [
  { id: 'investigate', label: 'Investigate' },
  { id: 'audit', label: 'Audit' },
  { id: 'policies', label: 'Policies' }
];

export interface Route {
  screen: Screen;
  /** Work item key from /investigate/CHG-2. */
  issueKey?: string;
  /** Project and days from /audit?project=CHG&days=7. */
  projectKey?: string;
  days?: number;
}

const ISSUE_KEY = /^[A-Z][A-Z0-9_]{1,49}-[1-9]\d{0,9}$/;
const PROJECT_KEY = /^[A-Z][A-Z0-9_]{1,49}$/;

export function parseRoute(pathname: string, search = ''): Route {
  const parts = pathname.split('/').filter(Boolean);
  const params = new URLSearchParams(search);
  const first = parts[0];

  if (first === 'audit') {
    const projectKey = params.get('project')?.toUpperCase();
    const days = Number(params.get('days'));
    return {
      screen: 'audit',
      projectKey: projectKey && PROJECT_KEY.test(projectKey) ? projectKey : undefined,
      days: Number.isInteger(days) && days >= 1 && days <= 90 ? days : undefined
    };
  }
  if (first === 'policies') return { screen: 'policies' };

  const key = parts[1] ? decodeURIComponent(parts[1]).toUpperCase() : undefined;
  return { screen: 'investigate', issueKey: first === 'investigate' && key && ISSUE_KEY.test(key) ? key : undefined };
}

export function pathFor(screen: Screen): string {
  return `/${screen}`;
}
