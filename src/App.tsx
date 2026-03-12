import { lazy, Suspense } from 'react';

import { AuthGate } from './components/cloud/AuthGate';
import { SessionCard } from './components/cloud/SessionCard';
import { useDiscoCloudRuntime } from './components/providers/DiscoCloudProvider';
import { UpdateCard } from './components/UpdateCard';
import {
  buildHostedSurfaceModel,
  buildWidgetSurfaceModel,
} from './core/output';
import { useCloudProject } from './hooks/useCloudProject';
import { useDiscoAuth } from './hooks/useDiscoAuth';

const ControlPlanePanel = lazy(() =>
  import('./components/cloud/ControlPlanePanel').then((module) => ({
    default: module.ControlPlanePanel,
  })),
);
const ProductSurfaces = lazy(() =>
  import('./components/cloud/ProductSurfaces').then((module) => ({
    default: module.ProductSurfaces,
  })),
);
const BillingPanel = lazy(() =>
  import('./components/cloud/BillingPanel').then((module) => ({
    default: module.BillingPanel,
  })),
);
const ProjectSetupPanel = lazy(() =>
  import('./components/cloud/ProjectSetupPanel').then((module) => ({
    default: module.ProjectSetupPanel,
  })),
);
const WorkspaceAccessPanel = lazy(() =>
  import('./components/cloud/WorkspaceAccessPanel').then((module) => ({
    default: module.WorkspaceAccessPanel,
  })),
);
const GitHubOnboardingPanel = lazy(() =>
  import('./components/cloud/GitHubOnboardingPanel').then((module) => ({
    default: module.GitHubOnboardingPanel,
  })),
);
const AutomationHealthPanel = lazy(() =>
  import('./components/cloud/AutomationHealthPanel').then((module) => ({
    default: module.AutomationHealthPanel,
  })),
);
const GitHubInstallCallbackPage = lazy(() =>
  import('./components/cloud/GitHubInstallCallbackPage').then((module) => ({
    default: module.GitHubInstallCallbackPage,
  })),
);
const HostedChangelogPage = lazy(() =>
  import('./components/cloud/HostedChangelogPage').then((module) => ({
    default: module.HostedChangelogPage,
  })),
);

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
    runtimeError,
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
    updateChannelCredentials,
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
      <Suspense fallback={<RouteShell label="Hosted changelog" />}>
        <HostedChangelogPage
          apiStatus={apiStatus}
          feed={feed}
          hosted={hostedModel}
          mutating={mutating}
          onRecordAnalytics={recordAnalytics}
          onSubscribe={subscribe}
        />
      </Suspense>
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
      <Suspense fallback={<RouteShell label="GitHub install" />}>
        <GitHubInstallCallbackPage
          onCompleteInstall={completeGitHubAppInstall}
          project={project}
        />
      </Suspense>
    );
  }

  if (runtimeError) {
    return (
      <main className="shell shell--auth">
        <div className="background-orbit background-orbit--left" />
        <div className="background-orbit background-orbit--right" />
        <section className="hero auth-hero">
          <span className="hero__eyebrow">Disco Cloud</span>
          <div className="hero__grid">
            <div>
              <p className="hero__kicker">Production configuration required.</p>
              <h1>Disco cannot boot the dashboard without a hosted backend.</h1>
              <p className="hero__body">
                Configure `VITE_CONVEX_URL` or `VITE_DISCO_API_URL` for this
                deployment. Production intentionally refuses to fall back to the
                local demo runtime.
              </p>
            </div>
            <section className="auth-card" role="alert">
              <span className="auth-card__eyebrow">Runtime boundary</span>
              <p className="auth-card__hint">
                Runtime: <strong>{runtime.label}</strong>
              </p>
              <p className="auth-card__error">{runtimeError}</p>
            </section>
          </div>
        </section>
      </main>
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

          <Suspense fallback={<PanelSkeleton title="Control plane" />}>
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
          </Suspense>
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

      <Suspense fallback={<SectionSkeleton title="Product surfaces" />}>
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
      </Suspense>

      <Suspense fallback={<SectionSkeleton title="Billing" />}>
        <BillingPanel
          apiStatus={apiStatus}
          mutating={mutating}
          onManageBilling={openBillingPortal}
          onUpgradePlan={startBillingCheckout}
          project={project}
          viewer={activeViewer}
        />
      </Suspense>

      <Suspense fallback={<SectionSkeleton title="Project setup" />}>
        <ProjectSetupPanel
          mutating={mutating}
          onMarkChannelsConfigured={markChannelsConfigured}
          onMarkDeployConfigured={markDeployConfigured}
          onMarkRepositoryConnected={markRepositoryConnected}
          onUpdateChannelCredentials={updateChannelCredentials}
          onUpdateChannelSettings={updateChannelSettings}
          onUpdateDeploySettings={updateDeploySettings}
          onUpdateRepositorySettings={updateRepositorySettings}
          project={project}
          viewer={activeViewer}
        />
      </Suspense>

      <Suspense fallback={<SectionSkeleton title="Workspace access" />}>
        <WorkspaceAccessPanel
          authMode={auth.session.mode}
          onInviteWorkspaceMember={inviteWorkspaceMember}
          onUpdateWorkspaceMemberRole={updateWorkspaceMemberRole}
          project={project}
          viewer={activeViewer}
        />
      </Suspense>

      <Suspense fallback={<SectionSkeleton title="GitHub onboarding" />}>
        <GitHubOnboardingPanel
          mutating={mutating}
          onDiscoverGitHubRepositories={discoverGitHubRepositories}
          onPrepareGitHubAppInstall={startGitHubAppInstall}
          onUpdateGitHubAppSettings={updateGitHubAppSettings}
          project={project}
          viewer={activeViewer}
        />
      </Suspense>

      <Suspense fallback={<SectionSkeleton title="Automation health" />}>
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
      </Suspense>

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

function PanelSkeleton({ title }: { title: string }) {
  return (
    <aside className="hero__panel" aria-busy="true">
      <span className="hero__panel-label">{title}</span>
      <h2>Loading {title.toLowerCase()}...</h2>
      <p>Disco Cloud is preparing the next dashboard surface.</p>
    </aside>
  );
}

function SectionSkeleton({ title }: { title: string }) {
  return (
    <section className="card-grid" aria-busy="true">
      <article className="surface-card">
        <span className="section-heading__eyebrow">{title}</span>
        <h2>Loading {title.toLowerCase()}...</h2>
        <p>Disco is streaming the next control-plane section into view.</p>
      </article>
    </section>
  );
}

function RouteShell({ label }: { label: string }) {
  return (
    <main className="shell">
      <section className="hero page-header" aria-busy="true">
        <span className="hero__eyebrow">{label}</span>
        <div className="hero__grid">
          <div>
            <p className="hero__kicker">Loading surface</p>
            <h1>Preparing {label.toLowerCase()}...</h1>
            <p className="hero__body">
              Disco is loading the next hosted route so you can keep moving.
            </p>
          </div>
        </div>
      </section>
    </main>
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
