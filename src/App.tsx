import { UpdateCard } from './components/UpdateCard';
import feed from './data/generated-updates.json';
import type { DiscoFeed } from './lib/types';

const discoFeed = feed as DiscoFeed;

export default function App() {
  const generatedAt = formatDate(discoFeed.product.generatedAt);
  const monthGroups = groupEntriesByMonth(discoFeed.entries);

  return (
    <main className="shell">
      <div className="background-orbit background-orbit--left" />
      <div className="background-orbit background-orbit--right" />

      <section className="page-header">
        <span className="page-header__eyebrow">Disco Preview</span>
        <h1>{discoFeed.product.name} changelog</h1>
        <p>A running history of shipped features, improvements, and fixes.</p>
        <div className="page-header__meta">
          <span>{generatedAt}</span>
          <span>{discoFeed.overview.entries} deploy entries</span>
        </div>
      </section>

      <section className="timeline">
        {monthGroups.map((group) => (
          <section className="timeline-month" key={group.label}>
            <div className="timeline-month__label">{group.label}</div>
            <div className="timeline-month__entries">
              {group.entries.map((entry) => (
                <UpdateCard entry={entry} key={entry.id} />
              ))}
            </div>
          </section>
        ))}
      </section>
    </main>
  );
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('en', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(value));
}

function groupEntriesByMonth(entries: DiscoFeed['entries']) {
  const groups = new Map<string, DiscoFeed['entries']>();

  for (const entry of entries) {
    const label = new Intl.DateTimeFormat('en', {
      month: 'long',
      year: 'numeric',
    }).format(new Date(entry.shippedAt));
    const group = groups.get(label) ?? [];
    group.push(entry);
    groups.set(label, group);
  }

  return [...groups.entries()].map(([label, monthEntries]) => ({
    label,
    entries: monthEntries,
  }));
}
