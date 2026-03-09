import { AutomationHealthPanel } from './components/cloud/AutomationHealthPanel';
import { ControlPlanePanel } from './components/cloud/ControlPlanePanel';
import { GitHubOnboardingPanel } from './components/cloud/GitHubOnboardingPanel';
import { HostedChangelogPage } from './components/cloud/HostedChangelogPage';
import { ProductSurfaces } from './components/cloud/ProductSurfaces';
import { ProjectSetupPanel } from './components/cloud/ProjectSetupPanel';
import { useDiscoCloudRuntime } from './components/providers/DiscoCloudProvider';
import { UpdateCard } from './components/UpdateCard';
import {
  buildHostedSurfaceModel,
  buildWidgetSurfaceModel,
} from './core/output';
import { useCloudProject } from './hooks/useCloudProject';

export default function App() {
  const runtime = useDiscoCloudRuntime();
  const {
    apiStatus,
    addChangeRequest,
    analytics,
    approveLatestDraft,
    assignDraftReviewers,
    feed,
    jobs,
    generateDraft,
    ingestDeploy,
    latestDraft,
    markChannelsConfigured,
    markDeployConfigured,
    markRepositoryConnected,
    mutating,
    publishChannel,
    project,
    viewer,
    recordAnalytics,
    retryChannel,
    selectProject,
    subscribe,
    submitReview,
    syncProject,
    triggerGitHubWebhook,
    unsubscribeSubscriber,
    updateDraft,
    updateChannelSettings,
    updateDeploySettings,
    updateGitHubAppSettings,
    updateHostedSettings,
    updateProjectIdentity,
    updateRepositorySettings,
    runAutomationJobs,
    webhookDeliveries,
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
        onRecordAnalytics={recordAnalytics}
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
              <MetricCard label="Cloud backend" value={runtime.label} />
            </div>
          </div>

          <ControlPlanePanel
            apiStatus={apiStatus}
            analytics={analytics}
            feed={feed}
            hostedChannel={hostedChannel}
            hostedModel={hostedModel}
            hostedPath={hostedPath}
            latestDraft={latestDraft}
            mutating={mutating}
            backendRuntimeLabel={runtime.label}
            onAddChangeRequest={addChangeRequest}
            onApproveLatestDraft={approveLatestDraft}
            onAssignDraftReviewers={assignDraftReviewers}
            onGenerateDraft={generateDraft}
            onIngestDeploy={ingestDeploy}
            onMarkChannelsConfigured={markChannelsConfigured}
            onMarkDeployConfigured={markDeployConfigured}
            onMarkRepositoryConnected={markRepositoryConnected}
            onPublishChannel={publishChannel}
            onRetryChannel={retryChannel}
            onSelectProject={selectProject}
            onSyncProject={syncProject}
            onSubmitReview={submitReview}
            onUnsubscribeSubscriber={unsubscribeSubscriber}
            onUpdateDraft={updateDraft}
            onUpdateHostedSettings={updateHostedSettings}
            onUpdateProjectIdentity={updateProjectIdentity}
            project={project}
            viewer={viewer}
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
        analytics={analytics}
        hostedChannel={hostedChannel}
        hostedModel={hostedModel}
        hostedPath={hostedPath}
        hostedTitle={hostedModel.hero.title}
        onRetryChannel={retryChannel}
        project={project}
        onPublishChannel={publishChannel}
        writebackCommitSha={writeback?.commitSha}
        writebackMode={writebackMode}
        widgetCount={widgetModel.count}
      />

      <ProjectSetupPanel
        mutating={mutating}
        onMarkChannelsConfigured={markChannelsConfigured}
        onMarkDeployConfigured={markDeployConfigured}
        onMarkRepositoryConnected={markRepositoryConnected}
        onUpdateChannelSettings={updateChannelSettings}
        onUpdateDeploySettings={updateDeploySettings}
        onUpdateRepositorySettings={updateRepositorySettings}
        project={project}
        viewer={viewer}
      />

      <GitHubOnboardingPanel
        mutating={mutating}
        onUpdateGitHubAppSettings={updateGitHubAppSettings}
        project={project}
        viewer={viewer}
      />

      <AutomationHealthPanel
        jobs={jobs}
        mutating={mutating}
        onRunAutomationJobs={runAutomationJobs}
        onTriggerGitHubWebhook={triggerGitHubWebhook}
        project={project}
        viewer={viewer}
        webhookDeliveries={webhookDeliveries}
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
