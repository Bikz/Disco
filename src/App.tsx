import { ControlPlanePanel } from './components/cloud/ControlPlanePanel';
import { ProductSurfaces } from './components/cloud/ProductSurfaces';
import { UpdateCard } from './components/UpdateCard';
import {
  buildHostedSurfaceModel,
  buildWidgetSurfaceModel,
} from './core/output';
import { useCloudProject } from './hooks/useCloudProject';

export default function App() {
  const {
    apiStatus,
    approveLatestDraft,
    feed,
    generateDraft,
    ingestDeploy,
    latestDraft,
    mutating,
    project,
    syncProject,
    writeback,
  } = useCloudProject();
  const hostedModel = buildHostedSurfaceModel(feed);
  const widgetModel = buildWidgetSurfaceModel(feed);

  return (
    <main className="shell">
      <div className="background-orbit background-orbit--left" />
      <div className="background-orbit background-orbit--right" />

      <section className="hero page-header">
        <span className="hero__eyebrow">Disco Cloud</span>
        <div className="hero__grid">
          <div>
            <p className="hero__kicker">
              The mintlify pattern, rebuilt for changelogs.
            </p>
            <h1>Ship once. Publish everywhere.</h1>
            <p className="hero__body">
              Disco turns Git and deploy history into reviewable, publishable
              changelogs. The open-source core stays Git-native. The hosted
              layer handles preview, approval, hosted pages, embeds, and
              distribution.
            </p>
            <div className="hero__metrics">
              <MetricCard label="Workspaces" value="Git-backed" />
              <MetricCard
                label="Deploy accuracy"
                value={feed.overview.shippedAccuracy}
              />
              <MetricCard
                label="Channels"
                value={`${project.channels.length} live surfaces`}
              />
            </div>
          </div>

          <ControlPlanePanel
            apiStatus={apiStatus}
            feed={feed}
            latestDraft={latestDraft}
            mutating={mutating}
            onApproveLatestDraft={approveLatestDraft}
            onGenerateDraft={generateDraft}
            onIngestDeploy={ingestDeploy}
            onSyncProject={syncProject}
            project={project}
            writeback={writeback}
          />
        </div>
      </section>

      <section className="section-heading">
        <div>
          <span className="section-heading__eyebrow">Product surfaces</span>
          <h2>From repo signal to customer story</h2>
          <p>
            Disco now models the hosted control plane, provider abstractions,
            and the public outputs teams actually ship.
          </p>
        </div>
        <div className="console">
          <div className="console__header">
            <span>Command line</span>
            <span>Stable entrypoints</span>
          </div>
          <div className="console__body">
            {[
              'disco init',
              'disco generate',
              'disco preview',
              'disco publish',
              'disco backfill',
              'disco validate-config',
              'disco webhook deliver',
            ].map((command, index) => (
              <div className="console__line" key={command}>
                <span>{String(index + 1).padStart(2, '0')}</span>
                <span>{command}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <ProductSurfaces
        hostedTitle={hostedModel.hero.title}
        project={project}
        widgetCount={widgetModel.count}
      />

      <section className="timeline">
        {feed.entries.slice(0, 6).map((entry) => (
          <UpdateCard entry={entry} key={entry.id} />
        ))}
      </section>
    </main>
  );
}

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <article className="metric-card">
      <span>{label}</span>
      <strong>{value}</strong>
    </article>
  );
}
