import { startTransition, useEffect, useEffectEvent, useState } from 'react';

import {
  approveCloudDraft,
  fetchCloudSnapshot,
  generateCloudDraft,
  publishCloudChannel,
  sendDeployEvent,
  subscribeToCloudProject,
  syncCloudProject,
  updateCloudDraft,
  updateCloudHostedPageSettings,
} from '../core/cloud-client';
import { discoCloudProject, discoFeed } from '../data/disco-cloud';
import type {
  CloudProject,
  CloudSnapshot,
  DiscoFeed,
  DraftBatchUpdate,
  HostedPageSettingsUpdate,
} from '../lib/types';

export function useCloudProject() {
  const [feed, setFeed] = useState<DiscoFeed>(discoFeed);
  const [project, setProject] = useState<CloudProject>(discoCloudProject);
  const [apiStatus, setApiStatus] = useState<
    'loading' | 'connected' | 'fallback'
  >('loading');
  const [mutating, setMutating] = useState(false);
  const [writeback, setWriteback] = useState<CloudSnapshot['writeback']>();
  const applySnapshot = useEffectEvent((snapshot: CloudSnapshot) => {
    setFeed(snapshot.feed);
    setProject(snapshot.project);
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
    feed,
    latestDraft: project.drafts[0],
    mutating,
    project,
    writeback,
    approveLatestDraft,
    generateDraft,
    ingestDeploy,
    publishChannel,
    subscribe,
    syncProject,
    updateDraft,
    updateHostedSettings,
  };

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

  async function updateDraft(draftId: string, payload: DraftBatchUpdate) {
    await mutate(() => updateCloudDraft(draftId, payload));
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
