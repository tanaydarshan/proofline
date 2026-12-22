// Reads the projects, work types and statuses the signed-in user can see, for the policy pickers
// and the recommended policies. Takes the Jira calls as functions, so it runs in tests without Forge.

import type { SiteProject, SiteStatus, SiteWorkType } from './recommend';

export interface JsonResponse {
  status: number;
  body: unknown;
}

export interface SiteReads {
  /** GET /rest/api/3/project/search?startAt=&maxResults=50, as the user. */
  searchProjects(startAt: number): Promise<JsonResponse>;
  /** GET /rest/api/3/project/{projectId}/statuses, as the user. */
  projectStatuses(projectId: string): Promise<JsonResponse>;
  now(): number;
}

export interface ProjectRef {
  id: string;
  key: string;
  name: string;
  projectTypeKey: string;
}

export interface SiteMetadata {
  projects: SiteProject[];
  /** False when a read failed or time ran out; the list is then partial. */
  complete: boolean;
}

export const MAX_PROJECTS = 200;
const CONCURRENCY = 6;

type Bag = Record<string, unknown>;

function bag(value: unknown): Bag {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Bag) : {};
}

function text(value: unknown): string | null {
  if (typeof value === 'string' && value !== '') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return null;
}

export function parseProjectPage(body: unknown): { projects: ProjectRef[]; isLast: boolean } {
  const page = bag(body);
  const values = Array.isArray(page.values) ? page.values : [];
  const projects: ProjectRef[] = [];
  for (const value of values) {
    const item = bag(value);
    const id = text(item.id);
    const key = text(item.key);
    if (!id || !key) continue;
    projects.push({ id, key, name: text(item.name) ?? key, projectTypeKey: text(item.projectTypeKey) ?? 'unknown' });
  }
  return { projects, isLast: page.isLast === true || values.length === 0 };
}

export function parseWorkTypes(body: unknown): SiteWorkType[] {
  if (!Array.isArray(body)) return [];
  const workTypes: SiteWorkType[] = [];
  for (const value of body) {
    const item = bag(value);
    const id = text(item.id);
    if (!id) continue;
    const statuses: SiteStatus[] = [];
    for (const raw of Array.isArray(item.statuses) ? item.statuses : []) {
      const status = bag(raw);
      const statusId = text(status.id);
      if (!statusId) continue;
      statuses.push({
        id: statusId,
        name: text(status.name) ?? statusId,
        categoryKey: text(bag(status.statusCategory).key) ?? 'unknown'
      });
    }
    workTypes.push({ id, name: text(item.name) ?? id, subtask: item.subtask === true, statuses });
  }
  return workTypes;
}

/** Every project the user can browse, up to MAX_PROJECTS. */
export async function readProjects(reads: SiteReads, deadlineMs: number): Promise<{ projects: ProjectRef[]; complete: boolean }> {
  const projects: ProjectRef[] = [];
  while (projects.length < MAX_PROJECTS) {
    if (reads.now() >= deadlineMs) return { projects, complete: false };
    const response = await reads.searchProjects(projects.length);
    if (response.status !== 200) return { projects, complete: false };
    const page = parseProjectPage(response.body);
    projects.push(...page.projects);
    if (page.isLast || page.projects.length === 0) return { projects, complete: true };
  }
  return { projects: projects.slice(0, MAX_PROJECTS), complete: false };
}

export async function readWorkTypes(reads: SiteReads, projectId: string): Promise<SiteWorkType[] | null> {
  const response = await reads.projectStatuses(projectId);
  return response.status === 200 ? parseWorkTypes(response.body) : null;
}

/** Projects with their work types and statuses, read a few at a time until the deadline. */
export async function readSiteMetadata(reads: SiteReads, deadlineMs: number): Promise<SiteMetadata> {
  const listed = await readProjects(reads, deadlineMs);
  let complete = listed.complete;
  const results: (SiteProject | null)[] = new Array(listed.projects.length).fill(null);

  let next = 0;
  async function worker(): Promise<void> {
    while (next < listed.projects.length) {
      const index = next;
      next += 1;
      const project = listed.projects[index];
      if (!project) continue;
      if (reads.now() >= deadlineMs) {
        complete = false;
        return;
      }
      const workTypes = await readWorkTypes(reads, project.id);
      if (workTypes === null) {
        complete = false;
        continue;
      }
      results[index] = { ...project, workTypes };
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

  return { projects: results.filter((project): project is SiteProject => project !== null), complete };
}
