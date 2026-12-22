// Probes D1 and D2 (docs/rovo-probes.md). One log line per action call, holding only key
// names, booleans and status codes: never account ids, names, emails or issue content.

type Bag = Record<string, unknown>;

function bag(value: unknown): Bag {
  return value !== null && typeof value === 'object' ? (value as Bag) : {};
}

export function keysOf(value: unknown): string[] {
  return Object.keys(bag(value)).sort();
}

/** Where, if anywhere, the invocation says who is asking. Reports locations, never the id. */
export function principalLocations(payload: unknown, context: unknown): string[] {
  const found: string[] = [];
  const hasId = (value: unknown) => typeof bag(value).accountId === 'string';
  if (hasId(bag(context).principal)) found.push('context.principal');
  if (typeof bag(context).accountId === 'string') found.push('context.accountId');
  if (hasId(bag(bag(payload).context).principal)) found.push('payload.context.principal');
  if (typeof bag(bag(payload).context).accountId === 'string') found.push('payload.context.accountId');
  return found;
}

/** A short, safe description of an error: its name and the start of its message. */
export function describeError(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message}`.slice(0, 160);
  return 'non-error thrown';
}

export interface ProbeRecord {
  action: string;
  payloadKeys: string[];
  payloadContextKeys: string[];
  contextKeys: string[];
  hasPrincipal: boolean;
  principalAt: string[];
  siteUrlSource?: string;
  asUserStatus?: number;
  asUserError?: string;
  /** "GRANTED" or the deny reason from authorizeRovo. */
  access?: string;
  /** Which tier answered: LINK_ONLY, VERDICT or PREFLIGHT. */
  tier?: string;
  /** find-change-exceptions: how many work items were checked live. */
  liveChecks?: number;
}

export function probeRecord(action: string, payload: unknown, context: unknown): ProbeRecord {
  const principalAt = principalLocations(payload, context);
  return {
    action,
    payloadKeys: keysOf(payload),
    payloadContextKeys: keysOf(bag(payload).context),
    contextKeys: keysOf(context),
    hasPrincipal: principalAt.length > 0,
    principalAt
  };
}

export function logProbe(record: ProbeRecord): void {
  console.log(`[proofline:probe] ${JSON.stringify(record)}`);
}
