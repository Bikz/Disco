import { ControlPlanePanel } from './components/cloud/ControlPlanePanel';
import { HostedChangelogPage } from './components/cloud/HostedChangelogPage';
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
    publishChannel,
    project,
    subscribe,
    syncProject,
    updateDraft,
    updateHostedSettings,
    writeback,
  } = useCloudProject();
  const pathname =
    typeof window === 'undefined' ? '/' : window.location.pathname;
  const hostedPath = `/changelog/${feed.project.slug}`;
  const hostedChannel = project.channels.find(
    (channel) => channel.kind === 'hosted-page',
  );
  const hostedModel = buildHostedSurfaceModel(feed, undefined, hostedChannel);
  const widgetModel = buildWidgetSurfaceModel(feed);
  const writebackMode = readWritebackMode(writeback);

  if (pathname.startsWith('/changelog/')) {
    return (
      <HostedChangelogPage
        apiStatus={apiStatus}
        feed={feed}
        hosted={hostedModel}
        mutating={mutating}
        onSubscribe={subscribe}
      />
    );
  }

  return (
    <main className="shell">
      <div className="background-orbit background-orbit--left" />
      <div className="background-orbit background-orbit--right" />

      <section className="hero page-header">
        <span className="hero__eyebrow">Disco Cloud</span>
        <div className="hero__grid">
          <div>
            <p className="hero__kicker">
              Git-native changelogs for teams that ship continuously.
            </p>
            <h1>Turn shipped code into customer-facing updates.</h1>
            <p className="hero__body">
              Disco is the review-and-publish layer for changelogs. The
              open-source core turns Git and deploy history into structured
              update data. Disco Cloud helps product teams review drafts, write
              approved output back to Git, and publish everywhere customers and
              internal teams expect updates to appear.
            </p>
            <div className="hero__metrics">
              <MetricCard label="Source of truth" value="Git-backed" />
              <MetricCard
                label="Deploy accuracy"
                value={feed.overview.shippedAccuracy}
              />
              <MetricCard
                label="Publish surfaces"
                value={`${project.channels.length} channels`}
              />
            </div>
          </div>

          <ControlPlanePanel
            apiStatus={apiStatus}
            feed={feed}
            hostedChannel={hostedChannel}
            hostedModel={hostedModel}
            hostedPath={hostedPath}
            latestDraft={latestDraft}
            mutating={mutating}
            onApproveLatestDraft={approveLatestDraft}
            onGenerateDraft={generateDraft}
            onIngestDeploy={ingestDeploy}
            onPublishChannel={publishChannel}
            onSyncProject={syncProject}
            onUpdateDraft={updateDraft}
            onUpdateHostedSettings={updateHostedSettings}
            project={project}
            writeback={writeback}
          />
        </div>
      </section>

      <section className="section-heading">
        <div>
          <span className="section-heading__eyebrow">Product surfaces</span>
          <h2>From shipped code to published changelog</h2>
          <p>
            Disco is designed as an open-source engine plus a hosted control
            plane. The same approved output can power a public changelog,
            embeds, and internal release communication.
          </p>
        </div>
        <div className="console">
          <div className="console__header">
            <span>Open-source core</span>
            <span>Stable CLI</span>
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
        hostedChannel={hostedChannel}
        hostedModel={hostedModel}
        hostedPath={hostedPath}
        hostedTitle={hostedModel.hero.title}
        project={project}
        onPublishChannel={publishChannel}
        writebackCommitSha={writeback?.commitSha}
        writebackMode={writebackMode}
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

function readWritebackMode(
  writeback: ReturnType<typeof useCloudProject>['writeback'],
) {
  if (!writeback) {
    return undefined;
  }

  const strategy = (writeback as unknown as Record<string, unknown>).strategy;
  return typeof strategy === 'string' ? strategy : undefined;
}
