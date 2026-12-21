// Owner: Laiba. Replace this shell with the Investigate screen (plan: Laiba, 11:30 to 14:30).

interface Props {
  /** Set when opened from a Rovo link such as /investigate/CHG-2. */
  initialIssueKey?: string;
}

export function InvestigatePage({ initialIssueKey }: Props) {
  return (
    <section aria-labelledby="pl-investigate-title">
      <h2 id="pl-investigate-title">Investigate a change</h2>
      <p className="pl-muted">
        Enter a work item key to see its verdict, the reason in plain words, and links to the Jira records behind it.
      </p>
      {initialIssueKey && <p>Work item: {initialIssueKey}</p>}
    </section>
  );
}
