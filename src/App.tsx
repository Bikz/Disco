import { AuthGate } from './components/cloud/AuthGate';
import { AutomationHealthPanel } from './components/cloud/AutomationHealthPanel';
import { BillingPanel } from './components/cloud/BillingPanel';
import { ControlPlanePanel } from './components/cloud/ControlPlanePanel';
import { GitHubInstallCallbackPage } from './components/cloud/GitHubInstallCallbackPage';
import { GitHubOnboardingPanel } from './components/cloud/GitHubOnboardingPanel';
import { HostedChangelogPage } from './components/cloud/HostedChangelogPage';
import { ProductSurfaces } from './components/cloud/ProductSurfaces';
import { ProjectSetupPanel } from './components/cloud/ProjectSetupPanel';
import { SessionCard } from './components/cloud/SessionCard';
import { WorkspaceAccessPanel } from './components/cloud/WorkspaceAccessPanel';
import { useDiscoCloudRuntime } from './components/providers/DiscoCloudProvider';
import { UpdateCard } from './components/UpdateCard';
import {
  buildHostedSurfaceModel,
  buildWidgetSurfaceModel,
} from './core/output';
import { useCloudProject } from './hooks/useCloudProject';
import { useDiscoAuth } from './hooks/useDiscoAuth';

export default function App() {
  const runtime = useDiscoCloudRuntime();
  const {
    apiStatus,
    addChangeRequest,
    analytics,
    auth: cloudAuth,
    approveLatestDraft,
    assignDraftReviewers,
    backfillProjectHistory,
    feed,
    jobs,
    generateDraft,
    ingestDeploy,
    latestDraft,
    markChannelsConfigured,
    markDeployConfigured,
    markRepositoryConnected,
    openBillingPortal,
    mutating,
    inviteWorkspaceMember,
    publishChannel,
    project,
    viewer,
    recordAnalytics,
    retryChannel,
    completeGitHubAppInstall,
    discoverGitHubRepositories,
    selectProject,
    subscribe,
    startBillingCheckout,
    submitReview,
    startGitHubAppInstall,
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
    updateViewerSession,
    updateWorkspaceMemberRole,
    verifyHostedDomain,
    runAutomationJobs,
    webhookDeliveries,
    writeback,
  } = useCloudProject();
  const pathname =
    typeof window === 'undefined' ? '/' : window.location.pathname;
  const workspaceSlug = project.workspace.slug;
  const projectSlug = project.slug;
  const hostedPath = `/changelog/${workspaceSlug}/${projectSlug}`;
  const embedPath = `/${workspaceSlug}/${projectSlug}/embed`;
  const hostedChannel = project.channels.find(
    (channel) => channel.kind === 'hosted-page',
  );
  const hostedModel = buildHostedSurfaceModel(feed, undefined, hostedChannel);
  const widgetModel = buildWidgetSurfaceModel(feed);
  const writebackMode = readWritebackMode(writeback);
  const auth = useDiscoAuth({
    auth: cloudAuth,
    runtime,
    workspaceSlug,
    projectSlug,
    viewer,
    updateViewerSession,
  });
  const activeViewer =
    auth.session.status === 'signed-in'
      ? {
          ...viewer,
          user: {
            ...viewer.user,
            name: auth.session.user?.name ?? viewer.user.name,
            email: auth.session.user?.email ?? viewer.user.email,
            imageUrl: auth.session.user?.imageUrl ?? viewer.user.imageUrl,
            authSubject:
              auth.session.user?.authSubject ?? viewer.user.authSubject,
          },
          membership: {
            ...viewer.membership,
            role: auth.session.role ?? viewer.membership.role,
          },
        }
      : viewer;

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

  if (pathname === embedPath) {
    return (
      <main className="shell">
        <section className="hero page-header">
          <span className="hero__eyebrow">Embed</span>
          <div className="hero__grid">
            <div>
              <p className="hero__kicker">Public surfaces</p>
              <h1>Embed Disco wherever customers already expect updates.</h1>
              <p className="hero__body">
                Use the public JSON feed for a custom UI, the widget loader for
                a drop-in changelog capsule, or an iframe when you want a hosted
                Disco surface with no frontend work.
              </p>
            </div>
            <div className="console">
              <div className="console__header">
                <span>Surface</span>
                <span>Value</span>
              </div>
              <div className="console__body">
                <div className="console__line">
                  <span>01</span>
                  <span>{`/public/${workspaceSlug}/${projectSlug}/feed.json`}</span>
                </div>
                <div className="console__line">
                  <span>02</span>
                  <span>{`/public/${workspaceSlug}/${projectSlug}/widget.json`}</span>
                </div>
                <div className="console__line">
                  <span>03</span>
                  <span>{`<script async src="/widget.js" data-disco-project="${workspaceSlug}/${projectSlug}"></script>`}</span>
                </div>
                <div className="console__line">
                  <span>04</span>
                  <span>{`<iframe src="${hostedPath}" title="${feed.project.name} changelog"></iframe>`}</span>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>
    );
  }

  if (pathname.startsWith('/github/install/callback')) {
    return (
      <GitHubInstallCallbackPage
        onCompleteInstall={completeGitHubAppInstall}
        project={project}
      />
    );
  }

  if (auth.requiresSignIn) {
    return (
      <AuthGate
        defaultEmail={activeViewer.user.email}
        defaultName={activeViewer.user.name}
        error={auth.error}
        hostedAuthRequired={auth.hostedAuthRequired}
        hostedSignInUrl={auth.hostedSignInUrl}
        onSignIn={auth.signIn}
        runtimeLabel={auth.runtimeLabel}
        session={auth.session}
        syncing={auth.syncing}
      />
    );
  }

  return (
    <main className="shell">
      <div className="background-orbit background-orbit--left" />
      <div className="background-orbit background-orbit--right" />

      <section className="hero page-header">
        <SessionCard
          error={auth.error}
          hostedSignOutUrl={auth.hostedSignOutUrl}
          onSignOut={auth.signOut}
          runtimeLabel={auth.runtimeLabel}
          session={auth.session}
          syncing={auth.syncing}
        />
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
            onVerifyHostedDomain={verifyHostedDomain}
            project={project}
            viewer={activeViewer}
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

      <BillingPanel
        apiStatus={apiStatus}
        mutating={mutating}
        onManageBilling={openBillingPortal}
        onUpgradePlan={startBillingCheckout}
        project={project}
        viewer={activeViewer}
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
        viewer={activeViewer}
      />

      <WorkspaceAccessPanel
        authMode={auth.session.mode}
        onInviteWorkspaceMember={inviteWorkspaceMember}
        onUpdateWorkspaceMemberRole={updateWorkspaceMemberRole}
        project={project}
        viewer={activeViewer}
      />

      <GitHubOnboardingPanel
        mutating={mutating}
        onDiscoverGitHubRepositories={discoverGitHubRepositories}
        onPrepareGitHubAppInstall={startGitHubAppInstall}
        onUpdateGitHubAppSettings={updateGitHubAppSettings}
        project={project}
        viewer={activeViewer}
      />

      <AutomationHealthPanel
        jobs={jobs}
        mutating={mutating}
        onBackfillHistory={backfillProjectHistory}
        onRunAutomationJobs={runAutomationJobs}
        onTriggerGitHubWebhook={triggerGitHubWebhook}
        project={project}
        viewer={activeViewer}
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
