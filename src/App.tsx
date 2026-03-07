import { UpdateCard } from './components/UpdateCard';
import feed from './data/generated-updates.json';
import type { DiscoFeed } from './lib/types';

const discoFeed = feed as DiscoFeed;

export default function App() {
  const generatedAt = formatDate(discoFeed.product.generatedAt);

  return (
    <main className="shell">
      <div className="background-orbit background-orbit--left" />
      <div className="background-orbit background-orbit--right" />

      <section className="page-header">
        <span className="page-header__eyebrow">Disco Preview</span>
        <h1>{discoFeed.product.name} changelog</h1>
        <p>A timeline of product updates and improvements.</p>
        <div className="page-header__meta">
          <span>{generatedAt}</span>
          <span>{discoFeed.overview.entries} entries</span>
        </div>
      </section>

      <section className="timeline">
        {discoFeed.entries.map((entry) => (
          <UpdateCard entry={entry} key={entry.id} />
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
