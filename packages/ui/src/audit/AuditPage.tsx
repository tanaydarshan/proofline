// Owner: Hari. Replace this shell with the Audit screen and audit pack (plan U4).

interface Props {
  /** Set when opened from a Rovo link such as /audit?project=CHG&days=7. */
  initialProjectKey?: string;
  initialDays?: number;
}

export function AuditPage({ initialProjectKey, initialDays }: Props) {
  return (
    <section aria-labelledby="pl-audit-title">
      <h2 id="pl-audit-title">Audit a project</h2>
      <p className="pl-muted">
        Pick a project and a period, then check every change in it: compliance rate, exceptions with their reasons, and
        an audit pack with evidence links.
      </p>
      {initialProjectKey && (
        <p>
          Project: {initialProjectKey}, last {initialDays ?? 7} days
        </p>
      )}
    </section>
  );
}
