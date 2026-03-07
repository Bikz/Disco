import type { DiscoEntry } from '../lib/types';

interface UpdateCardProps {
  entry: DiscoEntry;
}

export function UpdateCard({ entry }: UpdateCardProps) {
  return (
    <article className="update-card">
      <div className="update-card__topline">
        <span className={`momentum-pill momentum-pill--${entry.momentum}`}>
          {entry.momentum}
        </span>
        <span>{formatDate(entry.shippedAt)}</span>
      </div>
      <h3>{entry.title}</h3>
      <p className="update-card__summary">{entry.summary}</p>
      <ul className="highlight-list">
        {entry.highlights.map((highlight) => (
          <li key={highlight.headline}>
            <strong>{highlight.headline}</strong>
            <span>{highlight.detail}</span>
          </li>
        ))}
      </ul>
      <div className="update-card__footer">
        <div className="chip-row">
          {entry.themes.map((theme) => (
            <span className="theme-chip" key={theme}>
              {theme}
            </span>
          ))}
        </div>
        <div className="source-count">
          {entry.sources.length} source commit
          {entry.sources.length === 1 ? '' : 's'}
        </div>
      </div>
    </article>
  );
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('en', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(value));
}
