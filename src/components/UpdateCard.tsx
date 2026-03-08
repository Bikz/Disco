import type { DiscoEntry } from '../lib/types';

interface UpdateCardProps {
  entry: DiscoEntry;
}

export function UpdateCard({ entry }: UpdateCardProps) {
  return (
    <article className="update-card">
      <div className="update-card__topline">
        <span className="timeline-label">{entry.kind}</span>
        <span>
          {entry.deploy?.provider && entry.deploy.provider !== 'none'
            ? `${entry.deploy.provider} • ${formatDateTime(entry.shippedAt)}`
            : formatDateTime(entry.shippedAt)}
        </span>
      </div>
      <h3>{entry.title}</h3>
      <p className="update-card__summary">{entry.summary}</p>
      {entry.highlights.length > 0 ? (
        <ul className="highlight-list">
          {entry.highlights.map((highlight) => (
            <li key={highlight.headline}>
              <strong>{highlight.headline}</strong>
              <span>{highlight.detail}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="update-card__footer">
        <div className="chip-row">
          {entry.themes.map((theme) => (
            <span className="theme-chip" key={theme}>
              {theme}
            </span>
          ))}
        </div>
        <div className="chip-row">
          {entry.links?.pullRequestUrl ? (
            <a
              className="source-link"
              href={entry.links.pullRequestUrl}
              rel="noreferrer"
              target="_blank"
            >
              Pull request
            </a>
          ) : null}
          {entry.links?.commitUrl ? (
            <a
              className="source-link"
              href={entry.links.commitUrl}
              rel="noreferrer"
              target="_blank"
            >
              Commit source
            </a>
          ) : null}
        </div>
      </div>
    </article>
  );
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat('en', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value));
}
