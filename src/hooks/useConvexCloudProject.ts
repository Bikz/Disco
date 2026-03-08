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

import {
  approveCloudDraft,
  fetchCloudSnapshot,
  updateCloudHostedPageSettings,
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
  DiscoFeed,
  DraftBatchUpdate,
  HostedPageSettingsUpdate,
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
    Record<string, never>,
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
    { feed: DiscoFeed },
    CloudSnapshot
  >,
  generateDraft: 'cloud:generateDraft' as unknown as CloudMutationRef<
    Record<string, never>,
    CloudSnapshot
  >,
  updateDraft: 'cloud:updateDraft' as unknown as CloudMutationRef<
    { draftId: string; updates: DraftBatchUpdate },
    CloudSnapshot
  >,
  assignReviewers: 'cloud:assignReviewers' as unknown as CloudMutationRef<
    {
      draftId: string;
      reviewers: Array<{ reviewerId: string; reviewerName: string }>;
    },
    CloudSnapshot
  >,
  submitReview: 'cloud:submitReview' as unknown as CloudMutationRef<
    {
      draftId: string;
      reviewerId: string;
      reviewerName: string;
      state: 'approved' | 'changes_requested';
      note?: string;
    },
    CloudSnapshot
  >,
  addChangeRequest: 'cloud:addChangeRequest' as unknown as CloudMutationRef<
    { draftId: string; author: string; body: string },
    CloudSnapshot
  >,
  subscribe: 'cloud:subscribe' as unknown as CloudMutationRef<
    { email: string; source?: 'hosted-page' | 'manual' },
    CloudSnapshot
  >,
  unsubscribe: 'cloud:unsubscribe' as unknown as CloudMutationRef<
    { subscriberId: string },
    CloudSnapshot
  >,
  recordEvent: 'cloud:recordEvent' as unknown as CloudMutationRef<
    {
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
    { name?: string; slug?: string },
    CloudSnapshot
  >,
  markRepositoryConnected:
    'cloud:markRepositoryConnected' as unknown as CloudMutationRef<
      Record<string, never>,
      CloudSnapshot
    >,
  markDeployConfigured:
    'cloud:markDeployConfigured' as unknown as CloudMutationRef<
      Record<string, never>,
      CloudSnapshot
    >,
  markChannelsConfigured:
    'cloud:markChannelsConfigured' as unknown as CloudMutationRef<
      Record<string, never>,
      CloudSnapshot
    >,
  ingestDeploy: 'cloud:ingestDeploy' as unknown as CloudMutationRef<
    {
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
    { channelId: string; action: 'publish' | 'retry' },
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
  const bootstrappingRef = useRef(false);
  const snapshot = useQuery(convexFns.snapshot, {});
  const seedSnapshot = useMemo(() => createSeedSnapshot(), []);

  const bootstrap = useMutation(convexFns.bootstrap);
  const replaceSnapshot = useMutation(convexFns.replaceSnapshot);
  const syncProjectMutation = useMutation(convexFns.syncProject);
  const generateDraftMutation = useMutation(convexFns.generateDraft);
  const updateDraftMutation = useMutation(convexFns.updateDraft);
  const assignReviewersMutation = useMutation(convexFns.assignReviewers);
  const submitReviewMutation = useMutation(convexFns.submitReview);
  const addChangeRequestMutation = useMutation(convexFns.addChangeRequest);
  const subscribeMutation = useMutation(convexFns.subscribe);
  const unsubscribeMutation = useMutation(convexFns.unsubscribe);
  const recordEventMutation = useMutation(convexFns.recordEvent);
  const createProjectMutation = useMutation(convexFns.createProject);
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

  const applyFallbackStatus = useEffectEvent(() => {
    startTransition(() => {
      setApiStatus('fallback');
    });
  });

  const currentSnapshot = snapshot ?? seedSnapshot;

  return {
    apiStatus:
      snapshot === undefined && apiStatus === 'loading' ? 'loading' : apiStatus,
    analytics: currentSnapshot.analytics,
    feed: currentSnapshot.feed,
    latestDraft: currentSnapshot.project.drafts[0],
    mutating,
    project: currentSnapshot.project,
    addChangeRequest,
    writeback: currentSnapshot.writeback,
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
  };

  async function syncProject() {
    await mutate(() => syncProjectMutation({ feed: discoFeed }));
  }

  async function ingestDeploy() {
    await mutate(() =>
      ingestDeployMutation({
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
    await mutate(() => generateDraftMutation({}));
  }

  async function updateHostedSettings(payload: HostedPageSettingsUpdate) {
    await mutateWithLocalSideEffect(() =>
      updateCloudHostedPageSettings(payload),
    );
  }

  async function subscribe(email: string) {
    await mutate(() =>
      subscribeMutation({
        email,
        source: 'hosted-page',
      }),
    );
  }

  async function publishChannel(channelId: string) {
    await mutate(() =>
      publishChannelMutation({
        channelId,
        action: 'publish',
      }),
    );
  }

  async function retryChannel(channelId: string) {
    await mutate(() =>
      publishChannelMutation({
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
    await mutate(() =>
      updateDraftMutation({
        draftId,
        updates: payload,
      }),
    );
  }

  async function assignDraftReviewers(
    draftId: string,
    reviewers: Array<{ reviewerId: string; reviewerName: string }>,
  ) {
    await mutate(() =>
      assignReviewersMutation({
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
    await mutate(() =>
      submitReviewMutation({
        draftId,
        reviewerId: payload.reviewerId,
        reviewerName: payload.reviewerName,
        state: payload.state,
        note: payload.note,
      }),
    );
  }

  async function addChangeRequest(
    draftId: string,
    payload: { author: string; body: string },
  ) {
    await mutate(() =>
      addChangeRequestMutation({
        draftId,
        author: payload.author,
        body: payload.body,
      }),
    );
  }

  async function unsubscribeSubscriber(subscriberId: string) {
    await mutate(() =>
      unsubscribeMutation({
        subscriberId,
      }),
    );
  }

  async function updateProjectIdentity(payload: {
    name?: string;
    slug?: string;
  }) {
    await mutate(() => createProjectMutation(payload));
  }

  async function markRepositoryConnected() {
    await mutate(() => markRepositoryConnectedMutation({}));
  }

  async function markDeployConfigured() {
    await mutate(() => markDeployConfiguredMutation({}));
  }

  async function markChannelsConfigured() {
    await mutate(() => markChannelsConfiguredMutation({}));
  }

  async function approveLatestDraft() {
    if (!currentSnapshot.project.drafts[0]) {
      return;
    }

    await mutateWithLocalSideEffect(() =>
      approveCloudDraft(currentSnapshot.project.drafts[0].id),
    );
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
    feed: discoFeed,
    project: discoCloudProject,
    approvedEntries: createSeedApprovedEntries(),
    analytics: zeroAnalytics,
    writeback: undefined,
    hosted: buildHostedSurfaceModel(discoFeed),
    widget: buildWidgetSurfaceModel(discoFeed),
  };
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
