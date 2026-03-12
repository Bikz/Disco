import { startTransition, useEffect, useEffectEvent, useState } from 'react';

import { assertCanPerform } from '../core/authorization';
import { createCloudViewerContext } from '../core/cloud';
import { createCloudAuthSnapshot } from '../core/cloud-auth';
import {
  addCloudChangeRequest,
  approveCloudDraft,
  backfillCloudProject,
  completeCloudGitHubAppInstall,
  configureCloudChannels,
  configureCloudDeploy,
  connectCloudRepository,
  createBillingCheckoutSession,
  createBillingPortalSession,
  createCloudProject,
  discoverCloudGitHubRepositories,
  fetchCloudAutomation,
  fetchCloudSnapshot,
  generateCloudDraft,
  inviteCloudWorkspaceMember,
  publishCloudChannel,
  recordCloudAnalyticsEvent,
  retryCloudChannel,
  runCloudJobs,
  sendDeployEvent,
  sendGitHubWebhook,
  startCloudGitHubAppInstall,
  submitCloudDraftReview,
  subscribeToCloudProject,
  syncCloudProject,
  unsubscribeCloudSubscriber,
  updateCloudChannel,
  updateCloudChannelCredentials,
  updateCloudDeploy,
  updateCloudDraft,
  updateCloudDraftReviewers,
  updateCloudGitHubApp,
  updateCloudHostedPageSettings,
  updateCloudRepository,
  updateCloudViewerSession,
  updateCloudWorkspaceMemberRole,
} from '../core/cloud-client';
import { discoCloudProject, discoFeed } from '../data/disco-cloud';
import type {
  CloudProject,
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

export function useLocalCloudProject() {
  const [feed, setFeed] = useState<DiscoFeed>(discoFeed);
  const [project, setProject] = useState<CloudProject>(discoCloudProject);
  const [viewer, setViewer] = useState<CloudViewerContext>(
    createCloudViewerContext(discoCloudProject),
  );
  const [apiStatus, setApiStatus] = useState<
    'loading' | 'connected' | 'fallback'
  >('loading');
  const [mutating, setMutating] = useState(false);
  const [analytics, setAnalytics] = useState<CloudSnapshot['analytics']>({
    pageViews: 0,
    featuredLinkClicks: 0,
    followSubmits: 0,
    subscriptions: 0,
    channelPublishes: 0,
    deliverySuccesses: 0,
    deliveryFailures: 0,
  });
  const [writeback, setWriteback] = useState<CloudSnapshot['writeback']>();
  const [jobs, setJobs] = useState<CloudSnapshot['jobs']>([]);
  const [webhookDeliveries, setWebhookDeliveries] = useState<
    CloudSnapshot['webhookDeliveries']
  >([]);
  const [auth, setAuth] = useState<CloudSnapshot['auth']>(
    createCloudAuthSnapshot('none', 'unauthenticated', 'fallback'),
  );
  const applySnapshot = useEffectEvent((snapshot: CloudSnapshot) => {
    setAuth(snapshot.auth);
    setFeed(snapshot.feed);
    setProject(snapshot.project);
    setViewer(snapshot.viewer);
    setAnalytics(snapshot.analytics);
    setJobs(snapshot.jobs);
    setWebhookDeliveries(snapshot.webhookDeliveries);
    setWriteback(snapshot.writeback);
  });

  useEffect(() => {
    let cancelled = false;

    fetchCloudSnapshot()
      .then((snapshot) => {
        if (cancelled) {
          return;
        }

        startTransition(() => {
          applySnapshot(snapshot);
          setApiStatus('connected');
        });
      })
      .catch(() => {
        if (!cancelled) {
          setApiStatus('fallback');
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return {
    apiStatus,
    analytics,
    auth,
    jobs,
    feed,
    latestDraft: project.drafts[0],
    mutating,
    project,
    runtimeError: undefined,
    viewer,
    webhookDeliveries,
    addChangeRequest,
    writeback,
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
    updateChannelSettings,
    updateChannelCredentials,
    updateDeploySettings,
    completeGitHubAppInstall,
    discoverGitHubRepositories,
    updateGitHubAppSettings,
    updateHostedSettings,
    verifyHostedDomain,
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

  function selectProject(_projectSlug: string) {
    return;
  }

  async function syncProject() {
    assertCanPerform(viewer.membership.role, 'project.sync');
    await mutate(() => syncCloudProject());
  }

  async function backfillProjectHistory() {
    assertCanPerform(viewer.membership.role, 'project.sync');
    await mutate(() =>
      backfillCloudProject({
        days: 180,
        maxCount: 240,
      }),
    );
  }

  async function triggerGitHubWebhook() {
    assertCanPerform(viewer.membership.role, 'project.sync');
    const deliveryId = `local-${Date.now()}`;
    try {
      await sendGitHubWebhook({
        deliveryId,
        event: 'push',
        repository: `${project.repository.owner}/${project.repository.name}`,
        ref: `refs/heads/${project.repository.branch}`,
      });
      const automation = await fetchCloudAutomation();
      setJobs(automation.jobs);
      setWebhookDeliveries(automation.webhookDeliveries);
      setApiStatus('connected');
    } catch {
      setApiStatus('fallback');
    }
  }

  async function runAutomationJobs() {
    assertCanPerform(viewer.membership.role, 'project.sync');
    await mutate(() => runCloudJobs());
  }

  async function ingestDeploy() {
    assertCanPerform(viewer.membership.role, 'project.deploy');
    await mutate(() =>
      sendDeployEvent({
        provider: 'vercel',
        environment: 'production',
        commitHash: feed.entries[0]?.sources[0]?.hash,
      }),
    );
  }

  async function generateDraft() {
    assertCanPerform(viewer.membership.role, 'draft.generate');
    await mutate(() => generateCloudDraft());
  }

  async function updateHostedSettings(payload: HostedPageSettingsUpdate) {
    assertCanPerform(viewer.membership.role, 'project.settings');
    await mutate(() => updateCloudHostedPageSettings(payload));
  }

  async function verifyHostedDomain() {
    assertCanPerform(viewer.membership.role, 'project.settings');
    const hostedChannel = project.channels.find(
      (channel) => channel.kind === 'hosted-page',
    );
    await mutate(() =>
      updateCloudHostedPageSettings({
        domainStatus: hostedChannel?.customDomain ? 'verified' : undefined,
      }),
    );
  }

  async function updateViewerSession(payload: CloudViewerSessionUpdate) {
    await mutate(() => updateCloudViewerSession(payload));
  }

  async function inviteWorkspaceMember(payload: {
    name: string;
    email: string;
    role: 'viewer' | 'editor' | 'publisher' | 'admin';
  }) {
    assertCanPerform(viewer.membership.role, 'project.setup');
    await mutate(() => inviteCloudWorkspaceMember(payload));
  }

  async function updateWorkspaceMemberRole(
    memberId: string,
    payload: {
      role: 'viewer' | 'editor' | 'publisher' | 'admin';
    },
  ) {
    assertCanPerform(viewer.membership.role, 'project.setup');
    await mutate(() => updateCloudWorkspaceMemberRole(memberId, payload));
  }

  async function startGitHubAppInstall() {
    assertCanPerform(viewer.membership.role, 'project.setup');
    setMutating(true);

    try {
      const result = await startCloudGitHubAppInstall(project.id);
      applySnapshot(result.snapshot);
      setApiStatus('connected');
      return result.installUrl;
    } catch {
      setApiStatus('fallback');
      return undefined;
    } finally {
      setMutating(false);
    }
  }

  async function completeGitHubAppInstall(payload: {
    state?: string;
    installationId?: string;
    installation_id?: string;
    accountLogin?: string;
    accountType?: 'organization' | 'user';
  }) {
    await mutate(() => completeCloudGitHubAppInstall(project.id, payload));
  }

  async function discoverGitHubRepositories() {
    assertCanPerform(viewer.membership.role, 'project.setup');
    await mutate(() => discoverCloudGitHubRepositories(project.id));
  }

  async function subscribe(email: string) {
    await mutate(() => subscribeToCloudProject(email));
  }

  async function publishChannel(channelId: string) {
    assertCanPerform(viewer.membership.role, 'channel.publish');
    await mutate(() => publishCloudChannel(channelId));
  }

  async function retryChannel(channelId: string) {
    assertCanPerform(viewer.membership.role, 'channel.publish');
    await mutate(() => retryCloudChannel(channelId));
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
      const result = await recordCloudAnalyticsEvent({
        kind,
        metadata,
        channelKind,
      });
      setAnalytics(result.analytics);
      setApiStatus('connected');
    } catch {
      setApiStatus('fallback');
    }
  }

  async function updateDraft(draftId: string, payload: DraftBatchUpdate) {
    assertCanPerform(viewer.membership.role, 'draft.edit');
    await mutate(() => updateCloudDraft(draftId, payload));
  }

  async function assignDraftReviewers(
    draftId: string,
    reviewers: Array<{ reviewerId: string; reviewerName: string }>,
  ) {
    assertCanPerform(viewer.membership.role, 'draft.assign');
    await mutate(() => updateCloudDraftReviewers(draftId, reviewers));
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
    assertCanPerform(viewer.membership.role, 'draft.review');
    await mutate(() =>
      submitCloudDraftReview(draftId, {
        ...payload,
        reviewerId: viewer.user.id,
        reviewerName: viewer.user.name,
      }),
    );
  }

  async function addChangeRequest(
    draftId: string,
    payload: { author: string; body: string },
  ) {
    assertCanPerform(viewer.membership.role, 'draft.review');
    await mutate(() =>
      addCloudChangeRequest(draftId, {
        ...payload,
        author: viewer.user.name,
      }),
    );
  }

  async function unsubscribeSubscriber(subscriberId: string) {
    assertCanPerform(viewer.membership.role, 'subscriber.manage');
    await mutate(() => unsubscribeCloudSubscriber(subscriberId));
  }

  async function updateProjectIdentity(payload: {
    name?: string;
    slug?: string;
  }) {
    assertCanPerform(viewer.membership.role, 'project.identity');
    await mutate(() => createCloudProject(payload));
  }

  async function updateRepositorySettings(payload: RepositoryConnectionUpdate) {
    assertCanPerform(viewer.membership.role, 'project.setup');
    await mutate(() => updateCloudRepository(project.id, payload));
  }

  async function updateDeploySettings(payload: ProjectEnvironmentUpdate) {
    assertCanPerform(viewer.membership.role, 'project.setup');
    await mutate(() => updateCloudDeploy(project.id, payload));
  }

  async function updateChannelSettings(payload: ProjectChannelUpdate) {
    assertCanPerform(viewer.membership.role, 'project.setup');
    await mutate(() =>
      updateCloudChannel(payload.id, {
        destinationLabel: payload.destinationLabel,
        publishedUrl: payload.publishedUrl,
      }),
    );
  }

  async function updateChannelCredentials(
    payload: ProjectChannelCredentialUpdate,
  ) {
    assertCanPerform(viewer.membership.role, 'project.setup');
    await mutate(() =>
      updateCloudChannelCredentials(payload.id, {
        secretValue: payload.secretValue,
        clear: payload.clear,
      }),
    );
  }

  async function updateGitHubAppSettings(payload: GitHubAppOnboardingUpdate) {
    assertCanPerform(viewer.membership.role, 'project.setup');
    await mutate(() => updateCloudGitHubApp(project.id, payload));
  }

  async function markRepositoryConnected() {
    assertCanPerform(viewer.membership.role, 'project.setup');
    await mutate(() => connectCloudRepository(project.id));
  }

  async function markDeployConfigured() {
    assertCanPerform(viewer.membership.role, 'project.setup');
    await mutate(() => configureCloudDeploy(project.id));
  }

  async function markChannelsConfigured() {
    assertCanPerform(viewer.membership.role, 'project.setup');
    await mutate(() => configureCloudChannels(project.id));
  }

  async function approveLatestDraft() {
    if (!project.drafts[0]) {
      return;
    }

    assertCanPerform(viewer.membership.role, 'draft.publish');
    await mutate(() => approveCloudDraft(project.drafts[0].id));
  }

  async function startBillingCheckout(
    plan: 'starter' | 'growth' | 'enterprise',
  ) {
    if (viewer.membership.role !== 'admin') {
      throw new Error('Only workspace admins can manage Disco billing.');
    }

    setMutating(true);
    try {
      const result = await createBillingCheckoutSession(plan);
      if (typeof window !== 'undefined') {
        window.location.assign(result.url);
      }
      setApiStatus('connected');
    } catch {
      setApiStatus('fallback');
    } finally {
      setMutating(false);
    }
  }

  async function openBillingPortal() {
    if (viewer.membership.role !== 'admin') {
      throw new Error('Only workspace admins can manage Disco billing.');
    }

    setMutating(true);
    try {
      const result = await createBillingPortalSession();
      if (typeof window !== 'undefined') {
        window.location.assign(result.url);
      }
      setApiStatus('connected');
    } catch {
      setApiStatus('fallback');
    } finally {
      setMutating(false);
    }
  }

  async function mutate(fn: () => Promise<CloudSnapshot>) {
    setMutating(true);

    try {
      const snapshot = await fn();
      applySnapshot(snapshot);
      setApiStatus('connected');
    } catch {
      setApiStatus('fallback');
    } finally {
      setMutating(false);
    }
  }
}
