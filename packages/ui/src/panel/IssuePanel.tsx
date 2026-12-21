// Owner: Laiba. Replace this shell with the issue panel: pre-flight before the gate, the verdict after it.

interface Props {
  issueKey?: string;
}

export function IssuePanel({ issueKey }: Props) {
  return (
    <section className="pl-panel" aria-label="ProofLine">
      <p className="pl-muted">
        {issueKey
          ? `ProofLine will show whether ${issueKey} followed its approval policy here.`
          : 'ProofLine could not tell which work item this is.'}
      </p>
    </section>
  );
}
