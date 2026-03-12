import { useMutation, useQuery } from 'convex/react';
import type { FunctionReference } from 'convex/server';
import {
  startTransition,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from 'react';
import { assertCanPerform } from '../core/authorization';
import { createCloudViewerContext } from '../core/cloud';
import { createCloudAuthSnapshot } from '../core/cloud-auth';
import {
  approveCloudDraft,
  backfillCloudProject,
  createBillingCheckoutSession,
  createBillingPortalSession,
  discoverCloudGitHubRepositories,
  fetchCloudSnapshot,
  updateCloudChannelCredentials,
  updateCloudHostedPageSettings,
  verifyCloudHostedDomain,
} from '../core/cloud-client';
import {
  buildHostedSurfaceModel,
  buildWidgetSurfaceModel,
} from '../core/output';
import { discoCloudProject, discoFeed } from '../data/disco-cloud';
import type {
  AnalyticsSummary,
  ApprovedEntriesDocument,
  CloudSnapshot,
  CloudViewerContext,
  CloudViewerSessionUpdate,
  DiscoFeed,
  DraftBatchUpdate,
  GitHubAppOnboardingUpdate,
  HostedPageSettingsUpdate,
  ProjectChannelCredentialUpdate,
  ProjectChannelUpdate,
  ProjectEnvironmentUpdate,
  RepositoryConnectionUpdate,
} from '../lib/types';

type CloudQueryRef<
  Args extends Record<string, unknown>,
  Return,
> = FunctionReference<'query', 'public', Args, Return>;
type CloudMutationRef<
  Args extends Record<string, unknown>,
  Return,
> = FunctionReference<'mutation', 'public', Args, Return>;

const convexFns = {
  snapshot: 'cloud:snapshot' as unknown as CloudQueryRef<
    { workspaceSlug?: string; projectSlug?: string },
    CloudSnapshot | null
  >,
  bootstrap: 'cloud:bootstrap' as unknown as CloudMutationRef<
    { snapshot: CloudSnapshot },
    CloudSnapshot
  >,
  replaceSnapshot: 'cloud:replaceSnapshot' as unknown as CloudMutationRef<
    { snapshot: CloudSnapshot },
    CloudSnapshot
  >,
  syncProject: 'cloud:syncProject' as unknown as CloudMutationRef<
    { workspaceSlug?: string; projectSlug?: string; feed: DiscoFeed },
    CloudSnapshot
  >,
  updateViewerSession:
    'cloud:updateViewerSession' as unknown as CloudMutationRef<
      {
        workspaceSlug?: string;
        projectSlug?: string;
        name?: string;
        email?: string;
        imageUrl?: string;
        authSubject?: string;
        role?: CloudViewerContext['membership']['role'];
      },
      CloudSnapshot
    >,
  inviteWorkspaceMember:
    'cloud:inviteWorkspaceMemberMutation' as unknown as CloudMutationRef<
      {
        workspaceSlug?: string;
        projectSlug?: string;
        name: string;
        email: string;
        role: 'viewer' | 'editor' | 'publisher' | 'admin';
      },
      CloudSnapshot
    >,
  updateWorkspaceMemberRole:
    'cloud:updateWorkspaceMemberRoleMutation' as unknown as CloudMutationRef<
      {
        workspaceSlug?: string;
        projectSlug?: string;
        memberId: string;
        role: 'viewer' | 'editor' | 'publisher' | 'admin';
      },
      CloudSnapshot
    >,
  generateDraft: 'cloud:generateDraft' as unknown as CloudMutationRef<
    { workspaceSlug?: string; projectSlug?: string },
    CloudSnapshot
  >,
  updateDraft: 'cloud:updateDraft' as unknown as CloudMutationRef<
    {
      workspaceSlug?: string;
      projectSlug?: string;
      draftId: string;
      updates: DraftBatchUpdate;
    },
    CloudSnapshot
  >,
  assignReviewers: 'cloud:assignReviewers' as unknown as CloudMutationRef<
    {
      draftId: string;
      workspaceSlug?: string;
      projectSlug?: string;
      reviewers: Array<{ reviewerId: string; reviewerName: string }>;
    },
    CloudSnapshot
  >,
  submitReview: 'cloud:submitReview' as unknown as CloudMutationRef<
    {
      draftId: string;
      workspaceSlug?: string;
      projectSlug?: string;
      reviewerId: string;
      reviewerName: string;
      state: 'approved' | 'changes_requested';
      note?: string;
    },
    CloudSnapshot
  >,
  addChangeRequest: 'cloud:addChangeRequest' as unknown as CloudMutationRef<
    {
      workspaceSlug?: string;
      projectSlug?: string;
      draftId: string;
      author: string;
      body: string;
    },
    CloudSnapshot
  >,
  subscribe: 'cloud:subscribe' as unknown as CloudMutationRef<
    {
      workspaceSlug?: string;
      projectSlug?: string;
      email: string;
      source?: 'hosted-page' | 'manual';
    },
    CloudSnapshot
  >,
  unsubscribe: 'cloud:unsubscribe' as unknown as CloudMutationRef<
    { workspaceSlug?: string; projectSlug?: string; subscriberId: string },
    CloudSnapshot
  >,
  recordEvent: 'cloud:recordEvent' as unknown as CloudMutationRef<
    {
      workspaceSlug?: string;
      projectSlug?: string;
      kind:
        | 'page_view'
        | 'featured_link_click'
        | 'follow_submit'
        | 'subscription_success'
        | 'channel_publish'
        | 'delivery_success'
        | 'delivery_failure';
      channelKind?: string;
      metadata?: Record<string, string | number | boolean>;
      occurredAt?: string;
    },
    CloudSnapshot
  >,
  createProject: 'cloud:createProject' as unknown as CloudMutationRef<
    {
      workspaceSlug?: string;
      projectSlug?: string;
      name?: string;
      slug?: string;
    },
    CloudSnapshot
  >,
  updateRepository: 'cloud:updateRepository' as unknown as CloudMutationRef<
    {
      workspaceSlug?: string;
      projectSlug?: string;
      provider?: RepositoryConnectionUpdate['provider'];
      owner?: string;
      name?: string;
      branch?: string;
    },
    CloudSnapshot
  >,
  updateDeploy: 'cloud:updateDeploy' as unknown as CloudMutationRef<
    {
      workspaceSlug?: string;
      projectSlug?: string;
      id?: string;
      name?: string;
      provider?: ProjectEnvironmentUpdate['provider'];
    },
    CloudSnapshot
  >,
  updateGitHubApp: 'cloud:updateGitHubApp' as unknown as CloudMutationRef<
    {
      workspaceSlug?: string;
      projectSlug?: string;
      status?: GitHubAppOnboardingUpdate['status'];
      appSlug?: string;
      appName?: string;
      installUrl?: string;
      installationId?: string;
      accountLogin?: string;
      accountType?: 'user' | 'organization';
      repositorySelection?: 'selected' | 'all';
      selectedRepositories?: string[];
      webhookStatus?: GitHubAppOnboardingUpdate['webhookStatus'];
      installedAt?: string;
      lastSyncedAt?: string;
    },
    CloudSnapshot
  >,
  syncHostedIdentity: 'cloud:syncHostedIdentity' as unknown as CloudMutationRef<
    { workspaceSlug?: string; projectSlug?: string },
    CloudSnapshot
  >,
  startGitHubInstall: 'cloud:startGitHubInstall' as unknown as CloudMutationRef<
    { workspaceSlug?: string; projectSlug?: string },
    CloudSnapshot
  >,
  completeGitHubInstall:
    'cloud:completeGitHubInstall' as unknown as CloudMutationRef<
      {
        workspaceSlug?: string;
        projectSlug?: string;
        state?: string;
        installationId?: string;
        accountLogin?: string;
        accountType?: 'user' | 'organization';
      },
      CloudSnapshot
    >,
  updateChannel: 'cloud:updateChannel' as unknown as CloudMutationRef<
    {
      workspaceSlug?: string;
      projectSlug?: string;
      channelId: string;
      destinationLabel?: string;
      publishedUrl?: string;
    },
    CloudSnapshot
  >,
  markRepositoryConnected:
    'cloud:markRepositoryConnected' as unknown as CloudMutationRef<
      { workspaceSlug?: string; projectSlug?: string },
      CloudSnapshot
    >,
  markDeployConfigured:
    'cloud:markDeployConfigured' as unknown as CloudMutationRef<
      { workspaceSlug?: string; projectSlug?: string },
      CloudSnapshot
    >,
  markChannelsConfigured:
    'cloud:markChannelsConfigured' as unknown as CloudMutationRef<
      { workspaceSlug?: string; projectSlug?: string },
      CloudSnapshot
    >,
  ingestDeploy: 'cloud:ingestDeploy' as unknown as CloudMutationRef<
    {
      workspaceSlug?: string;
      projectSlug?: string;
      event: {
        provider: 'vercel' | 'render' | 'generic' | 'none';
        environment: string;
        commitHash?: string;
        deployedAt?: string;
        url?: string;
      };
    },
    CloudSnapshot
  >,
  publishChannel: 'cloud:publishChannel' as unknown as CloudMutationRef<
    {
      workspaceSlug?: string;
      projectSlug?: string;
      channelId: string;
      action: 'publish' | 'retry';
    },
    CloudSnapshot
  >,
  ingestGitHubWebhook:
    'cloud:ingestGitHubWebhook' as unknown as CloudMutationRef<
      {
        workspaceSlug?: string;
        projectSlug?: string;
        deliveryId: string;
        event: string;
        repository?: string;
        ref?: string;
        signatureStatus?: 'skipped' | 'verified' | 'invalid';
      },
      CloudSnapshot
    >,
  runJobs: 'cloud:runJobs' as unknown as CloudMutationRef<
    { workspaceSlug?: string; projectSlug?: string },
    CloudSnapshot
  >,
};

const zeroAnalytics: AnalyticsSummary = {
  pageViews: 0,
  featuredLinkClicks: 0,
  followSubmits: 0,
  subscriptions: 0,
  channelPublishes: 0,
  deliverySuccesses: 0,
  deliveryFailures: 0,
};

export function useConvexCloudProject() {
  const [apiStatus, setApiStatus] = useState<
    'loading' | 'connected' | 'fallback'
  >('loading');
  const [mutating, setMutating] = useState(false);
  const [selection, setSelection] = useState(() => readStoredScope());
  const bootstrappingRef = useRef(false);
  const hostedIdentitySyncRef = useRef<string | undefined>(undefined);
  const snapshot = useQuery(convexFns.snapshot, selection);
  const seedSnapshot = useMemo(() => createSeedSnapshot(), []);

  const bootstrap = useMutation(convexFns.bootstrap);
  const replaceSnapshot = useMutation(convexFns.replaceSnapshot);
  const syncProjectMutation = useMutation(convexFns.syncProject);
  const updateViewerSessionMutation = useMutation(
    convexFns.updateViewerSession,
  );
  const inviteWorkspaceMemberMutation = useMutation(
    convexFns.inviteWorkspaceMember,
  );
  const updateWorkspaceMemberRoleMutation = useMutation(
    convexFns.updateWorkspaceMemberRole,
  );
  const generateDraftMutation = useMutation(convexFns.generateDraft);
  const updateDraftMutation = useMutation(convexFns.updateDraft);
  const assignReviewersMutation = useMutation(convexFns.assignReviewers);
  const submitReviewMutation = useMutation(convexFns.submitReview);
  const addChangeRequestMutation = useMutation(convexFns.addChangeRequest);
  const subscribeMutation = useMutation(convexFns.subscribe);
  const unsubscribeMutation = useMutation(convexFns.unsubscribe);
  const recordEventMutation = useMutation(convexFns.recordEvent);
  const createProjectMutation = useMutation(convexFns.createProject);
  const updateRepositoryMutation = useMutation(convexFns.updateRepository);
  const updateDeployMutation = useMutation(convexFns.updateDeploy);
  const updateGitHubAppMutation = useMutation(convexFns.updateGitHubApp);
  const syncHostedIdentityMutation = useMutation(convexFns.syncHostedIdentity);
  const startGitHubInstallMutation = useMutation(convexFns.startGitHubInstall);
  const completeGitHubInstallMutation = useMutation(
    convexFns.completeGitHubInstall,
  );
  const updateChannelMutation = useMutation(convexFns.updateChannel);
  const markRepositoryConnectedMutation = useMutation(
    convexFns.markRepositoryConnected,
  );
  const markDeployConfiguredMutation = useMutation(
    convexFns.markDeployConfigured,
  );
  const markChannelsConfiguredMutation = useMutation(
    convexFns.markChannelsConfigured,
  );
  const ingestDeployMutation = useMutation(convexFns.ingestDeploy);
  const publishChannelMutation = useMutation(convexFns.publishChannel);
  const ingestGitHubWebhookMutation = useMutation(
    convexFns.ingestGitHubWebhook,
  );
  const runJobsMutation = useMutation(convexFns.runJobs);
  const applyFallbackStatus = useEffectEvent(() => {
    startTransition(() => {
      setApiStatus('fallback');
    });
  });

  useEffect(() => {
    if (
      snapshot === undefined ||
      snapshot !== null ||
      bootstrappingRef.current
    ) {
      if (snapshot) {
        setApiStatus('connected');
      }
      return;
    }

    bootstrappingRef.current = true;
    void (async () => {
      try {
        const localSnapshot = await fetchCloudSnapshot().catch(
          () => seedSnapshot,
        );
        await bootstrap({
          snapshot: localSnapshot,
        });
        setApiStatus('connected');
      } catch {
        startTransition(() => {
          setApiStatus('fallback');
        });
      } finally {
        bootstrappingRef.current = false;
      }
    })();
  }, [bootstrap, seedSnapshot, snapshot]);

  useEffect(() => {
    if (
      snapshot === undefined ||
      snapshot === null ||
      snapshot.auth.strategy !== 'convex' ||
      snapshot.auth.status !== 'authenticated' ||
      snapshot.auth.viewerSource !== 'fallback' ||
      !snapshot.auth.subject
    ) {
      if (
        snapshot?.auth.subject &&
        hostedIdentitySyncRef.current === snapshot.auth.subject
      ) {
        hostedIdentitySyncRef.current = undefined;
      }
      return;
    }

    if (hostedIdentitySyncRef.current === snapshot.auth.subject) {
      return;
    }

    hostedIdentitySyncRef.current = snapshot.auth.subject;

    void (async () => {
      try {
        await syncHostedIdentityMutation({
          workspaceSlug: snapshot.viewer.workspace.slug,
          projectSlug: snapshot.project.slug,
        });
        setApiStatus('connected');
      } catch {
        hostedIdentitySyncRef.current = undefined;
        applyFallbackStatus();
      }
    })();
  }, [snapshot, syncHostedIdentityMutation]);

  const currentSnapshot = snapshot ?? seedSnapshot;
  const scope = {
    workspaceSlug:
      selection.workspaceSlug ?? currentSnapshot.viewer.workspace.slug,
    projectSlug: selection.projectSlug ?? currentSnapshot.project.slug,
  };

  useEffect(() => {
    const nextScope = {
      workspaceSlug: currentSnapshot.viewer.workspace.slug,
      projectSlug: currentSnapshot.project.slug,
    };
    setSelection((current) => {
      if (
        current.workspaceSlug === nextScope.workspaceSlug &&
        current.projectSlug === nextScope.projectSlug
      ) {
        return current;
      }

      writeStoredScope(nextScope);
      return nextScope;
    });
  }, [currentSnapshot.project.slug, currentSnapshot.viewer.workspace.slug]);

  return {
    apiStatus:
      snapshot === undefined && apiStatus === 'loading' ? 'loading' : apiStatus,
    analytics: currentSnapshot.analytics,
    auth: currentSnapshot.auth,
    jobs: currentSnapshot.jobs,
    feed: currentSnapshot.feed,
    latestDraft: currentSnapshot.project.drafts[0],
    mutating,
    project: currentSnapshot.project,
    runtimeError: undefined,
    viewer: currentSnapshot.viewer,
    webhookDeliveries: currentSnapshot.webhookDeliveries,
    addChangeRequest,
    writeback: currentSnapshot.writeback,
    approveLatestDraft,
    assignDraftReviewers,
    backfillProjectHistory,
    generateDraft,
    ingestDeploy,
    markChannelsConfigured,
    markDeployConfigured,
    markRepositoryConnected,
    recordAnalytics,
    publishChannel,
    retryChannel,
    submitReview,
    subscribe,
    syncProject,
    triggerGitHubWebhook,
    unsubscribeSubscriber,
    updateDraft,
    updateHostedSettings,
    verifyHostedDomain,
    updateDeploySettings,
    completeGitHubAppInstall,
    discoverGitHubRepositories,
    updateGitHubAppSettings,
    updateChannelSettings,
    updateChannelCredentials,
    updateProjectIdentity,
    startGitHubAppInstall,
    updateRepositorySettings,
    updateViewerSession,
    inviteWorkspaceMember,
    openBillingPortal,
    updateWorkspaceMemberRole,
    runAutomationJobs,
    selectProject,
    startBillingCheckout,
  };

  async function syncProject() {
    assertCanPerform(currentSnapshot.viewer.membership.role, 'project.sync');
    await mutate(() => syncProjectMutation({ ...scope, feed: discoFeed }));
  }

  async function backfillProjectHistory() {
    assertCanPerform(currentSnapshot.viewer.membership.role, 'project.sync');
    await mutateWithLocalSideEffect(() =>
      backfillCloudProject({
        days: 180,
        maxCount: 240,
      }),
    );
  }

  async function triggerGitHubWebhook() {
    assertCanPerform(currentSnapshot.viewer.membership.role, 'project.sync');
    await mutate(() =>
      ingestGitHubWebhookMutation({
        ...scope,
        deliveryId: `convex-${Date.now()}`,
        event: 'push',
        repository: `${currentSnapshot.project.repository.owner}/${currentSnapshot.project.repository.name}`,
        ref: `refs/heads/${currentSnapshot.project.repository.branch}`,
        signatureStatus: 'skipped',
      }),
    );
  }

  async function runAutomationJobs() {
    assertCanPerform(currentSnapshot.viewer.membership.role, 'project.sync');
    await mutate(() => runJobsMutation(scope));
  }

  async function ingestDeploy() {
    assertCanPerform(currentSnapshot.viewer.membership.role, 'project.deploy');
    await mutate(() =>
      ingestDeployMutation({
        ...scope,
        event: {
          provider: 'vercel',
          environment: 'production',
          commitHash: currentSnapshot.feed.entries[0]?.sources[0]?.hash,
          deployedAt: new Date().toISOString(),
        },
      }),
    );
  }

  async function generateDraft() {
    assertCanPerform(currentSnapshot.viewer.membership.role, 'draft.generate');
    await mutate(() => generateDraftMutation(scope));
  }

  async function updateViewerSession(payload: CloudViewerSessionUpdate) {
    await mutate(() =>
      updateViewerSessionMutation({
        ...scope,
        ...payload,
      }),
    );
  }

  async function inviteWorkspaceMember(payload: {
    name: string;
    email: string;
    role: 'viewer' | 'editor' | 'publisher' | 'admin';
  }) {
    assertCanPerform(currentSnapshot.viewer.membership.role, 'project.setup');
    await mutate(() =>
      inviteWorkspaceMemberMutation({
        ...scope,
        ...payload,
      }),
    );
  }

  async function updateWorkspaceMemberRole(
    memberId: string,
    payload: {
      role: 'viewer' | 'editor' | 'publisher' | 'admin';
    },
  ) {
    assertCanPerform(currentSnapshot.viewer.membership.role, 'project.setup');
    await mutate(() =>
      updateWorkspaceMemberRoleMutation({
        ...scope,
        memberId,
        role: payload.role,
      }),
    );
  }

  async function startBillingCheckout(
    plan: 'starter' | 'growth' | 'enterprise',
  ) {
    assertCanPerform(currentSnapshot.viewer.membership.role, 'project.setup');
    setMutating(true);
    try {
      const result = await createBillingCheckoutSession(plan);
      if (typeof window !== 'undefined') {
        window.location.assign(result.url);
      }
      setApiStatus('connected');
    } catch {
      applyFallbackStatus();
    } finally {
      setMutating(false);
    }
  }

  async function openBillingPortal() {
    assertCanPerform(currentSnapshot.viewer.membership.role, 'project.setup');
    setMutating(true);
    try {
      const result = await createBillingPortalSession();
      if (typeof window !== 'undefined') {
        window.location.assign(result.url);
      }
      setApiStatus('connected');
    } catch {
      applyFallbackStatus();
    } finally {
      setMutating(false);
    }
  }

  async function updateHostedSettings(payload: HostedPageSettingsUpdate) {
    assertCanPerform(
      currentSnapshot.viewer.membership.role,
      'project.settings',
    );
    await mutateWithLocalSideEffect(() =>
      updateCloudHostedPageSettings(payload),
    );
  }

  async function verifyHostedDomain() {
    assertCanPerform(
      currentSnapshot.viewer.membership.role,
      'project.settings',
    );
    await mutateWithLocalSideEffect(() => verifyCloudHostedDomain());
  }

  async function subscribe(email: string) {
    await mutate(() =>
      subscribeMutation({
        ...scope,
        email,
        source: 'hosted-page',
      }),
    );
  }

  async function publishChannel(channelId: string) {
    assertCanPerform(currentSnapshot.viewer.membership.role, 'channel.publish');
    await mutate(() =>
      publishChannelMutation({
        ...scope,
        channelId,
        action: 'publish',
      }),
    );
  }

  async function retryChannel(channelId: string) {
    assertCanPerform(currentSnapshot.viewer.membership.role, 'channel.publish');
    await mutate(() =>
      publishChannelMutation({
        ...scope,
        channelId,
        action: 'retry',
      }),
    );
  }

  async function recordAnalytics(
    kind:
      | 'page_view'
      | 'featured_link_click'
      | 'follow_submit'
      | 'subscription_success'
      | 'channel_publish'
      | 'delivery_success'
      | 'delivery_failure',
    metadata?: Record<string, string | number | boolean>,
    channelKind?: string,
  ) {
    try {
      await recordEventMutation({
        ...scope,
        kind,
        metadata,
        channelKind,
      });
      setApiStatus('connected');
    } catch {
      applyFallbackStatus();
    }
  }

  async function updateDraft(draftId: string, payload: DraftBatchUpdate) {
    assertCanPerform(currentSnapshot.viewer.membership.role, 'draft.edit');
    await mutate(() =>
      updateDraftMutation({
        ...scope,
        draftId,
        updates: payload,
      }),
    );
  }

  async function assignDraftReviewers(
    draftId: string,
    reviewers: Array<{ reviewerId: string; reviewerName: string }>,
  ) {
    assertCanPerform(currentSnapshot.viewer.membership.role, 'draft.assign');
    await mutate(() =>
      assignReviewersMutation({
        ...scope,
        draftId,
        reviewers,
      }),
    );
  }

  async function submitReview(
    draftId: string,
    payload: {
      reviewerId: string;
      reviewerName: string;
      state: 'approved' | 'changes_requested';
      note?: string;
    },
  ) {
    assertCanPerform(currentSnapshot.viewer.membership.role, 'draft.review');
    await mutate(() =>
      submitReviewMutation({
        ...scope,
        draftId,
        reviewerId: currentSnapshot.viewer.user.id,
        reviewerName: currentSnapshot.viewer.user.name,
        state: payload.state,
        note: payload.note,
      }),
    );
  }

  async function addChangeRequest(
    draftId: string,
    payload: { author: string; body: string },
  ) {
    assertCanPerform(currentSnapshot.viewer.membership.role, 'draft.review');
    await mutate(() =>
      addChangeRequestMutation({
        ...scope,
        draftId,
        author: currentSnapshot.viewer.user.name,
        body: payload.body,
      }),
    );
  }

  async function unsubscribeSubscriber(subscriberId: string) {
    assertCanPerform(
      currentSnapshot.viewer.membership.role,
      'subscriber.manage',
    );
    await mutate(() =>
      unsubscribeMutation({
        ...scope,
        subscriberId,
      }),
    );
  }

  async function updateProjectIdentity(payload: {
    name?: string;
    slug?: string;
  }) {
    assertCanPerform(
      currentSnapshot.viewer.membership.role,
      'project.identity',
    );
    await mutate(() => createProjectMutation({ ...scope, ...payload }));
  }

  async function updateRepositorySettings(payload: RepositoryConnectionUpdate) {
    assertCanPerform(currentSnapshot.viewer.membership.role, 'project.setup');
    await mutate(() => updateRepositoryMutation({ ...scope, ...payload }));
  }

  async function updateDeploySettings(payload: ProjectEnvironmentUpdate) {
    assertCanPerform(currentSnapshot.viewer.membership.role, 'project.setup');
    await mutate(() => updateDeployMutation({ ...scope, ...payload }));
  }

  async function updateChannelSettings(payload: ProjectChannelUpdate) {
    assertCanPerform(currentSnapshot.viewer.membership.role, 'project.setup');
    await mutate(() =>
      updateChannelMutation({
        ...scope,
        channelId: payload.id,
        destinationLabel: payload.destinationLabel,
        publishedUrl: payload.publishedUrl,
      }),
    );
  }

  async function updateChannelCredentials(
    payload: ProjectChannelCredentialUpdate,
  ) {
    assertCanPerform(currentSnapshot.viewer.membership.role, 'project.setup');
    await mutateWithLocalSideEffect(() =>
      updateCloudChannelCredentials(payload.id, {
        secretValue: payload.secretValue,
        clear: payload.clear,
      }),
    );
  }

  async function updateGitHubAppSettings(payload: GitHubAppOnboardingUpdate) {
    assertCanPerform(currentSnapshot.viewer.membership.role, 'project.setup');
    await mutate(() =>
      updateGitHubAppMutation({
        ...scope,
        ...payload,
      }),
    );
  }

  async function startGitHubAppInstall() {
    assertCanPerform(currentSnapshot.viewer.membership.role, 'project.setup');
    let installUrl: string | undefined;
    await mutate(async () => {
      const snapshot = await startGitHubInstallMutation(scope);
      installUrl = snapshot.project.githubApp.installUrl;
    });
    return installUrl;
  }

  async function completeGitHubAppInstall(payload: {
    state?: string;
    installationId?: string;
    installation_id?: string;
    accountLogin?: string;
    accountType?: 'organization' | 'user';
  }) {
    await mutate(() =>
      completeGitHubInstallMutation({
        ...scope,
        state: payload.state,
        installationId: payload.installationId ?? payload.installation_id,
        accountLogin: payload.accountLogin,
        accountType: payload.accountType,
      }),
    );
  }

  async function discoverGitHubRepositories() {
    assertCanPerform(currentSnapshot.viewer.membership.role, 'project.setup');
    await mutateWithLocalSideEffect(() =>
      discoverCloudGitHubRepositories(currentSnapshot.project.id),
    );
  }

  async function markRepositoryConnected() {
    assertCanPerform(currentSnapshot.viewer.membership.role, 'project.setup');
    await mutate(() => markRepositoryConnectedMutation(scope));
  }

  async function markDeployConfigured() {
    assertCanPerform(currentSnapshot.viewer.membership.role, 'project.setup');
    await mutate(() => markDeployConfiguredMutation(scope));
  }

  async function markChannelsConfigured() {
    assertCanPerform(currentSnapshot.viewer.membership.role, 'project.setup');
    await mutate(() => markChannelsConfiguredMutation(scope));
  }

  async function approveLatestDraft() {
    if (!currentSnapshot.project.drafts[0]) {
      return;
    }

    assertCanPerform(currentSnapshot.viewer.membership.role, 'draft.publish');
    await mutateWithLocalSideEffect(() =>
      approveCloudDraft(currentSnapshot.project.drafts[0].id),
    );
  }

  function selectProject(projectSlug: string) {
    const nextScope = {
      workspaceSlug: currentSnapshot.viewer.workspace.slug,
      projectSlug,
    };
    writeStoredScope(nextScope);
    setSelection(nextScope);
  }

  async function mutate(fn: () => Promise<unknown>) {
    setMutating(true);

    try {
      await fn();
      setApiStatus('connected');
    } catch {
      applyFallbackStatus();
    } finally {
      setMutating(false);
    }
  }

  async function mutateWithLocalSideEffect(fn: () => Promise<CloudSnapshot>) {
    setMutating(true);

    try {
      const nextSnapshot = await fn();
      await replaceSnapshot({
        snapshot: nextSnapshot,
      });
      setApiStatus('connected');
    } catch {
      applyFallbackStatus();
    } finally {
      setMutating(false);
    }
  }
}

function createSeedSnapshot(): CloudSnapshot {
  return {
    auth: createCloudAuthSnapshot('none', 'unauthenticated', 'fallback'),
    feed: discoFeed,
    project: discoCloudProject,
    viewer: createCloudViewerContext(discoCloudProject) as CloudViewerContext,
    approvedEntries: createSeedApprovedEntries(),
    analytics: zeroAnalytics,
    webhookDeliveries: [],
    jobs: [],
    writeback: undefined,
    hosted: buildHostedSurfaceModel(discoFeed),
    widget: buildWidgetSurfaceModel(discoFeed),
  };
}

function readStoredScope() {
  if (typeof window === 'undefined') {
    return {};
  }

  try {
    const raw = window.localStorage.getItem('disco-cloud-scope');
    if (!raw) {
      return {};
    }
    return JSON.parse(raw) as {
      workspaceSlug?: string;
      projectSlug?: string;
    };
  } catch {
    return {};
  }
}

function writeStoredScope(scope: {
  workspaceSlug?: string;
  projectSlug?: string;
}) {
  if (typeof window === 'undefined') {
    return;
  }

  window.localStorage.setItem('disco-cloud-scope', JSON.stringify(scope));
}

function createSeedApprovedEntries(): ApprovedEntriesDocument {
  return {
    version: 1,
    project: {
      name: discoFeed.project.name,
      slug: discoFeed.project.slug,
      targetRepo: discoFeed.project.targetRepo,
    },
    updatedAt: discoFeed.project.publishedAt ?? discoFeed.project.generatedAt,
    entries: [],
  };
}
