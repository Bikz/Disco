import { publishToChannel } from '../core/channel-publishers';
import { refreshCloudStateFromGitHub } from '../core/cloud-automation';
import { publishApprovedDraft } from '../core/cloud-publish';
import {
  type CloudSnapshot,
  createCloudSnapshot,
  createGeneratedDraft,
  publishChannel,
} from '../core/cloud-store';
import { resolveGitHubServerAccessToken } from '../core/server-github-app-auth';
import type { CloudState, ResolvedChannelCredential } from '../core/types';
import {
  decryptChannelCredential,
  requiresSecureChannelCredential,
} from './channel-credentials';
import { convexMutation, convexQuery, convexRefs } from './convex';
import type { DiscoServerEnv } from './env';
import { syncPublicArtifacts } from './public-artifacts';
import { buildRuntimeDiscoConfig } from './runtime-config';

type WorkerJob = {
  jobId: string;
  kind: string;
  payload?: Record<string, unknown>;
  workspaceSlug?: string;
  projectSlug?: string;
};

export async function processWorkerJob(
  convex: Parameters<typeof convexQuery>[0],
  env: DiscoServerEnv,
  job: WorkerJob,
  options: {
    fetchImpl?: typeof fetch;
    repoRoot?: string;
    now?: () => string;
  } = {},
) {
  if (!job.workspaceSlug || !job.projectSlug) {
    return;
  }

  const snapshot = await convexQuery(convex, convexRefs.getScopedSnapshot, {
    workspaceSlug: job.workspaceSlug,
    projectSlug: job.projectSlug,
  });
  if (!snapshot) {
    return;
  }

  const now = options.now ?? (() => new Date().toISOString());
  const repoRoot = options.repoRoot ?? process.cwd();
  const currentState = snapshotToState(snapshot);

  if (job.kind === 'sync-project' || job.kind === 'backfill-project') {
    const nextState = await refreshCloudStateFromGitHub(
      currentState,
      buildRuntimeDiscoConfig(snapshot, {
        baseUrl: env.baseUrl,
        repoPath: repoRoot,
      }),
      {
        githubToken: await resolveGitHubServerAccessToken({
          installationId: currentState.project.githubApp.installationId,
        }),
        mode: job.kind === 'backfill-project' ? 'backfill' : 'auto',
        fetchImpl: options.fetchImpl,
      },
    );
    await convexMutation(convex, convexRefs.replaceSnapshot, {
      snapshot: createCloudSnapshot(nextState, snapshot.auth),
    });
    return;
  }

  if (job.kind === 'generate-draft') {
    await convexMutation(convex, convexRefs.replaceSnapshot, {
      snapshot: createCloudSnapshot(
        createGeneratedDraft(currentState),
        snapshot.auth,
      ),
    });
    return;
  }

  if (job.kind === 'publish-draft') {
    const draftId =
      typeof job.payload?.draftId === 'string'
        ? job.payload.draftId
        : undefined;
    if (!draftId) {
      throw new Error('Publish jobs require a draft id.');
    }

    const githubToken =
      currentState.project.repository.provider === 'github'
        ? await resolveGitHubServerAccessToken({
            installationId: currentState.project.githubApp.installationId,
          })
        : undefined;
    const result = await publishApprovedDraft(
      currentState,
      buildRuntimeDiscoConfig(snapshot, {
        baseUrl: env.baseUrl,
        repoPath: repoRoot,
      }),
      draftId,
      repoRoot,
      now(),
      {
        githubToken,
        fetchImpl: options.fetchImpl,
      },
    );
    const nextSnapshot = createCloudSnapshot(result.state, snapshot.auth);
    await convexMutation(convex, convexRefs.replaceSnapshot, {
      snapshot: nextSnapshot,
    });
    await syncPublicArtifacts(convex, nextSnapshot, env.baseUrl);
    return;
  }

  if (job.kind === 'deliver-channel') {
    const channelId =
      typeof job.payload?.channelId === 'string'
        ? job.payload.channelId
        : undefined;
    const action =
      job.payload?.action === 'retry' ? 'retry' : ('publish' as const);
    if (!channelId) {
      throw new Error('Channel delivery jobs require a channel id.');
    }

    const channel = snapshot.project.channels.find(
      (candidate) => candidate.id === channelId,
    );
    if (!channel) {
      throw new Error(`Channel ${channelId} not found.`);
    }

    const credential = await resolveChannelCredentialForWorker(
      convex,
      env,
      snapshot,
      channelId,
      channel.kind,
    );
    const runtimeConfig = buildRuntimeDiscoConfig(snapshot, {
      baseUrl: env.baseUrl,
      repoPath: repoRoot,
      channelCredential: credential,
    });
    const result = await publishToChannel(
      snapshot,
      channel,
      runtimeConfig,
      credential
        ? credential.kind === 'email-digest'
          ? {
              providerToken: credential.secret,
            }
          : {
              webhookUrl: credential.secret,
            }
        : {},
    );
    const nextState = publishChannel(currentState, channelId, now(), {
      action,
      status: result.status,
      summary: result.summary,
      error: result.error,
    });
    const nextSnapshot = createCloudSnapshot(nextState, snapshot.auth);
    await convexMutation(convex, convexRefs.replaceSnapshot, {
      snapshot: nextSnapshot,
    });
    if (
      channel.kind === 'hosted-page' ||
      channel.kind === 'embed-feed' ||
      channel.kind === 'widget'
    ) {
      await syncPublicArtifacts(convex, nextSnapshot, env.baseUrl);
    }
    return;
  }
}

async function resolveChannelCredentialForWorker(
  convex: Parameters<typeof convexQuery>[0],
  env: DiscoServerEnv,
  snapshot: CloudSnapshot,
  channelId: string,
  channelKind: CloudSnapshot['project']['channels'][number]['kind'],
): Promise<ResolvedChannelCredential | null> {
  if (
    !(
      channelKind === 'slack' ||
      channelKind === 'discord' ||
      channelKind === 'email-digest'
    )
  ) {
    return null;
  }
  if (!requiresSecureChannelCredential(channelKind)) {
    return null;
  }

  const credential = await convexQuery(
    convex,
    convexRefs.getChannelCredential,
    {
      workspaceSlug: snapshot.viewer.workspace.slug,
      projectSlug: snapshot.project.slug,
      channelId,
    },
  );
  if (!credential) {
    return null;
  }

  return {
    channelId,
    kind: channelKind,
    credentialKind: credential.credentialKind,
    secret: decryptChannelCredential(
      credential.encryptedValue,
      env.channelCredentialsSecret ?? env.sessionSecret,
    ),
    label: credential.endpointHint,
    endpointHint: credential.endpointHint,
    updatedAt: credential.updatedAt,
  };
}

function snapshotToState(snapshot: CloudSnapshot): CloudState {
  return {
    feed: snapshot.feed,
    project: snapshot.project,
    viewer: snapshot.viewer,
    approvedEntries: snapshot.approvedEntries,
    webhookDeliveries: snapshot.webhookDeliveries,
    jobs: snapshot.jobs,
    analyticsEvents: [],
    lastWriteback: snapshot.writeback,
    metadata: {
      stateVersion: snapshot.metadata?.stateVersion ?? 1,
      lastPublishAt:
        snapshot.metadata?.lastPublishAt ??
        snapshot.writeback?.publishedAt ??
        snapshot.feed.project.publishedAt,
      lastGitHubSyncAt:
        snapshot.metadata?.lastGitHubSyncAt ??
        snapshot.project.githubApp.lastSyncedAt,
      lastGitHubSyncHeadSha: snapshot.metadata?.lastGitHubSyncHeadSha,
    },
  };
}
