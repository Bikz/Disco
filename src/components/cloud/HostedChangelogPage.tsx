import { buildHostedSurfaceModel } from '../../core/output';
import type { DiscoFeed } from '../../lib/types';
import { UpdateCard } from '../UpdateCard';
import { formatDate } from './date';

export function HostedChangelogPage(props: { feed: DiscoFeed }) {
  const hosted = buildHostedSurfaceModel(props.feed);
  const groupedEntries = groupEntriesByDay(props.feed.entries);

  return (
    <main className="hosted-shell">
      <div className="background-orbit background-orbit--left" />
      <div className="background-orbit background-orbit--right" />

      <section className="page-header hosted-hero">
        <span className="page-header__eyebrow">{hosted.hero.eyebrow}</span>
        <a className="hosted-hero__backlink" href="/">
          Back to Disco Cloud
        </a>
        <h1>{hosted.hero.title}</h1>
        <p>{hosted.hero.summary}</p>
        <div className="page-header__meta">
          <span>{props.feed.overview.entries} published entries</span>
          <span>{props.feed.overview.shippingIntensity} shipping pace</span>
          <span>
            Updated{' '}
            {formatDate(
              props.feed.project.publishedAt ?? props.feed.project.generatedAt,
            )}
          </span>
        </div>
        <div className="hosted-highlight-grid">
          {hosted.highlights.map((entry) => (
            <article className="hosted-highlight-card" key={entry.id}>
              <span className="timeline-label">{entry.kind}</span>
              <strong>{entry.title}</strong>
              <p>{entry.summary}</p>
            </article>
          ))}
        </div>
      </section>

      {groupedEntries.map(([dayKey, entries]) => (
        <section className="page-header hosted-day" key={dayKey}>
          <div className="hosted-day__header">
            <div>
              <span className="page-header__eyebrow">Published</span>
              <h2>
                {entries[0]?.dayTitle ?? formatDate(`${dayKey}T12:00:00Z`)}
              </h2>
              <p>
                {entries[0]?.dayDescription ??
                  `A reviewed changelog batch for ${formatDate(`${dayKey}T12:00:00Z`)}.`}
              </p>
            </div>
            <div className="hosted-day__meta">
              <strong>{formatDate(`${dayKey}T12:00:00Z`)}</strong>
              <span>{entries.length} updates</span>
            </div>
          </div>
          <div className="timeline hosted-timeline">
            {entries.map((entry) => (
              <UpdateCard entry={entry} key={entry.id} />
            ))}
          </div>
        </section>
      ))}
    </main>
  );
}

function groupEntriesByDay(entries: DiscoFeed['entries']) {
  const grouped = new Map<string, DiscoFeed['entries']>();

  for (const entry of entries) {
    const dayKey = entry.shippedAt.slice(0, 10);
    const group = grouped.get(dayKey) ?? [];
    group.push(entry);
    grouped.set(dayKey, group);
  }

  return [...grouped.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));
}
