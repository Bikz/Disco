import { UpdateCard } from './components/UpdateCard';
import feed from './data/generated-updates.json';
import type { DiscoFeed } from './lib/types';

const discoFeed = feed as DiscoFeed;

export default function App() {
  const heroEntry = discoFeed.entries[0];

  return (
    <main className="shell">
      <div className="background-orbit background-orbit--left" />
      <div className="background-orbit background-orbit--right" />

      <section className="hero">
        <div className="hero__eyebrow">Disco</div>
        <div className="hero__grid">
          <div className="hero__copy">
            <p className="hero__kicker">
              Continuous-delivery changelogs with stage presence.
            </p>
            <h1>
              Turn shipped commits into updates normal people actually want to
              read.
            </h1>
            <p className="hero__body">
              Disco watches the rhythm of your repo, bundles meaningful shipped
              work, and publishes a customer-facing timeline without pretending
              you cut formal releases.
            </p>
            <div className="hero__metrics">
              <Metric
                label="Entries generated"
                value={String(discoFeed.overview.entries).padStart(2, '0')}
              />
              <Metric
                label="Customer-visible commits"
                value={String(discoFeed.overview.customerVisibleCommits)}
              />
              <Metric
                label="Shipping intensity"
                value={discoFeed.overview.shippingIntensity}
              />
            </div>
          </div>

          <aside className="hero__panel">
            <div className="hero__panel-label">Now spinning</div>
            <h2>{heroEntry.title}</h2>
            <p>{heroEntry.summary}</p>
            <div className="chip-row">
              {heroEntry.themes.map((theme) => (
                <span className="theme-chip" key={theme}>
                  {theme}
                </span>
              ))}
            </div>
            <div className="signal-strip">
              {heroEntry.highlights.map((highlight) => (
                <div className="signal-strip__item" key={highlight.headline}>
                  <span className="signal-strip__title">
                    {highlight.headline}
                  </span>
                  <span className="signal-strip__detail">
                    {highlight.detail}
                  </span>
                </div>
              ))}
            </div>
          </aside>
        </div>
      </section>

      <section className="section-heading">
        <div>
          <span className="section-heading__eyebrow">Timeline</span>
          <h2>What shipped, in language customers can follow</h2>
        </div>
        <p>
          Generated from git history, bundled into customer-facing momentum
          updates for {discoFeed.product.name}.
        </p>
      </section>

      <section className="timeline">
        {discoFeed.entries.map((entry) => (
          <UpdateCard entry={entry} key={entry.id} />
        ))}
      </section>

      <section className="console">
        <div className="console__header">
          <span>Source receipts</span>
          <span>{discoFeed.product.targetRepo}</span>
        </div>
        <div className="console__body">
          {discoFeed.entries.flatMap((entry) =>
            entry.sources.map((source) => (
              <div className="console__line" key={`${entry.id}-${source.hash}`}>
                <span>{source.hash}</span>
                <span>{source.subject}</span>
                <span>{formatCompactDate(source.committedAt)}</span>
              </div>
            )),
          )}
        </div>
      </section>
    </main>
  );
}

interface MetricProps {
  label: string;
  value: string;
}

function Metric({ label, value }: MetricProps) {
  return (
    <div className="metric-card">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function formatCompactDate(value: string) {
  return new Intl.DateTimeFormat('en', {
    month: 'short',
    day: 'numeric',
  }).format(new Date(value));
}
