import { startTransition, useEffect, useEffectEvent, useState } from 'react';

import { createCloudViewerContext } from '../core/cloud';
import {
  addCloudChangeRequest,
  approveCloudDraft,
  configureCloudChannels,
  configureCloudDeploy,
  connectCloudRepository,
  createCloudProject,
  fetchCloudSnapshot,
  generateCloudDraft,
  publishCloudChannel,
  recordCloudAnalyticsEvent,
  retryCloudChannel,
  sendDeployEvent,
  submitCloudDraftReview,
  subscribeToCloudProject,
  syncCloudProject,
  unsubscribeCloudSubscriber,
  updateCloudDraft,
  updateCloudDraftReviewers,
  updateCloudHostedPageSettings,
} from '../core/cloud-client';
import { discoCloudProject, discoFeed } from '../data/disco-cloud';
import type {
  CloudProject,
  CloudSnapshot,
  CloudViewerContext,
  DiscoFeed,
  DraftBatchUpdate,
  HostedPageSettingsUpdate,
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
  const applySnapshot = useEffectEvent((snapshot: CloudSnapshot) => {
    setFeed(snapshot.feed);
    setProject(snapshot.project);
    setViewer(snapshot.viewer);
    setAnalytics(snapshot.analytics);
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
    feed,
    latestDraft: project.drafts[0],
    mutating,
    project,
    viewer,
    addChangeRequest,
    writeback,
    approveLatestDraft,
    assignDraftReviewers,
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
    unsubscribeSubscriber,
    updateDraft,
    updateHostedSettings,
    updateProjectIdentity,
    selectProject,
  };

  function selectProject(_projectSlug: string) {
    return;
  }

  async function syncProject() {
    await mutate(() => syncCloudProject());
  }

  async function ingestDeploy() {
    await mutate(() =>
      sendDeployEvent({
        provider: 'vercel',
        environment: 'production',
        commitHash: feed.entries[0]?.sources[0]?.hash,
      }),
    );
  }

  async function generateDraft() {
    await mutate(() => generateCloudDraft());
  }

  async function updateHostedSettings(payload: HostedPageSettingsUpdate) {
    await mutate(() => updateCloudHostedPageSettings(payload));
  }

  async function subscribe(email: string) {
    await mutate(() => subscribeToCloudProject(email));
  }

  async function publishChannel(channelId: string) {
    await mutate(() => publishCloudChannel(channelId));
  }

  async function retryChannel(channelId: string) {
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
    await mutate(() => updateCloudDraft(draftId, payload));
  }

  async function assignDraftReviewers(
    draftId: string,
    reviewers: Array<{ reviewerId: string; reviewerName: string }>,
  ) {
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
    await mutate(() => submitCloudDraftReview(draftId, payload));
  }

  async function addChangeRequest(
    draftId: string,
    payload: { author: string; body: string },
  ) {
    await mutate(() => addCloudChangeRequest(draftId, payload));
  }

  async function unsubscribeSubscriber(subscriberId: string) {
    await mutate(() => unsubscribeCloudSubscriber(subscriberId));
  }

  async function updateProjectIdentity(payload: {
    name?: string;
    slug?: string;
  }) {
    await mutate(() => createCloudProject(payload));
  }

  async function markRepositoryConnected() {
    await mutate(() => connectCloudRepository(project.id));
  }

  async function markDeployConfigured() {
    await mutate(() => configureCloudDeploy(project.id));
  }

  async function markChannelsConfigured() {
    await mutate(() => configureCloudChannels(project.id));
  }

  async function approveLatestDraft() {
    if (!project.drafts[0]) {
      return;
    }

    await mutate(() => approveCloudDraft(project.drafts[0].id));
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
