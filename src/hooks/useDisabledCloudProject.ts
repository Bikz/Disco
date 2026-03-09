import { createCloudViewerContext } from '../core/cloud';
import { createCloudAuthSnapshot } from '../core/cloud-auth';
import {
  buildHostedSurfaceModel,
  buildWidgetSurfaceModel,
} from '../core/output';
import { discoCloudProject, discoFeed } from '../data/disco-cloud';
import type { CloudViewerContext } from '../lib/types';

const runtimeError =
  'Disco Cloud is running in production without a hosted backend. Configure VITE_CONVEX_URL or VITE_DISCO_API_URL before serving the dashboard.';

const zeroAnalytics = {
  pageViews: 0,
  featuredLinkClicks: 0,
  followSubmits: 0,
  subscriptions: 0,
  channelPublishes: 0,
  deliverySuccesses: 0,
  deliveryFailures: 0,
};

export function useDisabledCloudProject() {
  const viewer = createCloudViewerContext(
    discoCloudProject,
  ) as CloudViewerContext;

  return {
    apiStatus: 'fallback' as const,
    analytics: zeroAnalytics,
    auth: createCloudAuthSnapshot('none', 'unauthenticated', 'fallback'),
    jobs: [],
    feed: discoFeed,
    latestDraft: discoCloudProject.drafts[0],
    mutating: false,
    project: discoCloudProject,
    viewer,
    webhookDeliveries: [],
    writeback: undefined,
    runtimeError,
    addChangeRequest: rejectMutation,
    approveLatestDraft: rejectMutation,
    assignDraftReviewers: rejectMutation,
    backfillProjectHistory: rejectMutation,
    completeGitHubAppInstall: rejectMutation,
    discoverGitHubRepositories: rejectMutation,
    generateDraft: rejectMutation,
    ingestDeploy: rejectMutation,
    inviteWorkspaceMember: rejectMutation,
    markChannelsConfigured: rejectMutation,
    markDeployConfigured: rejectMutation,
    markRepositoryConnected: rejectMutation,
    openBillingPortal: rejectMutation,
    publishChannel: rejectMutation,
    recordAnalytics: rejectMutation,
    retryChannel: rejectMutation,
    runAutomationJobs: rejectMutation,
    selectProject: () => {},
    startBillingCheckout: rejectMutation,
    startGitHubAppInstall: rejectGitHubInstall,
    submitReview: rejectMutation,
    subscribe: rejectMutation,
    syncProject: rejectMutation,
    triggerGitHubWebhook: rejectMutation,
    unsubscribeSubscriber: rejectMutation,
    updateChannelCredentials: rejectMutation,
    updateChannelSettings: rejectMutation,
    updateDeploySettings: rejectMutation,
    updateDraft: rejectMutation,
    updateGitHubAppSettings: rejectMutation,
    updateHostedSettings: rejectMutation,
    updateProjectIdentity: rejectMutation,
    updateRepositorySettings: rejectMutation,
    updateViewerSession: rejectMutation,
    updateWorkspaceMemberRole: rejectMutation,
    verifyHostedDomain: rejectMutation,
    hosted: buildHostedSurfaceModel(discoFeed),
    widget: buildWidgetSurfaceModel(discoFeed),
  };
}

async function rejectMutation() {
  throw new Error(runtimeError);
}

async function rejectGitHubInstall(): Promise<string | undefined> {
  throw new Error(runtimeError);
}
