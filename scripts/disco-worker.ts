import {
  refreshCloudStateFromGitHub,
  runAutomationJobsWithConfig,
} from '../src/core/cloud-automation';
import {
  type CloudSnapshot,
  createCloudSnapshot,
  createGeneratedDraft,
} from '../src/core/cloud-store';
import { loadDiscoConfig } from '../src/core/config';
import { resolveGitHubServerAccessToken } from '../src/core/server-github-app-auth';
import type { CloudState } from '../src/core/types';
import {
  convexMutation,
  convexQuery,
  convexRefs,
  createServerConvexClient,
} from '../src/server/convex';
import { readDiscoServerEnv } from '../src/server/env';
import { logError, logInfo } from '../src/server/logging';
import {
  captureServerError,
  emitMetric,
  initializeObservability,
  withObservedOperation,
} from '../src/server/observability';

const env = readDiscoServerEnv();
const convex = createServerConvexClient(env.convexUrl);
const workerId = process.env.DISCO_WORKER_ID ?? `worker_${process.pid}`;
const idleDelayMs = Number(process.env.DISCO_WORKER_IDLE_DELAY_MS ?? 1500);
initializeObservability({
  serviceName: 'disco-worker',
  environment: env.nodeEnv,
  sentryDsn: env.sentryDsn,
  otlpEndpoint: env.otelExporterOtlpEndpoint,
});

await runWorkerLoop();

async function runWorkerLoop() {
  logInfo('Starting Disco worker.', {
    job_id: 'boot',
  });

  while (true) {
    const claimed = await convexMutation(convex, convexRefs.claimJob, {
      workerId,
    });

    if (!claimed) {
      await Bun.sleep(idleDelayMs);
      continue;
    }

    try {
      await withObservedOperation(
        'worker.job',
        {
          job_id: claimed.jobId,
          workspace_slug: claimed.workspaceSlug,
          project_slug: claimed.projectSlug,
        },
        () => processJob(claimed),
      );
      await convexMutation(convex, convexRefs.completeJob, {
        jobId: claimed.jobId,
        workerId,
        result: {
          kind: claimed.kind,
        },
      });
      logInfo('Completed Disco worker job.', {
        job_id: claimed.jobId,
        job_kind: claimed.kind,
        workspace_slug: claimed.workspaceSlug,
        project_slug: claimed.projectSlug,
      });
      emitMetric('worker.job.completed', 1, {
        job_id: claimed.jobId,
        job_kind: claimed.kind,
        workspace_slug: claimed.workspaceSlug,
        project_slug: claimed.projectSlug,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unknown Disco worker error.';
      const failure = await convexMutation(convex, convexRefs.failJob, {
        jobId: claimed.jobId,
        workerId,
        error: message,
      });
      logError('Disco worker job failed.', error, {
        job_id: claimed.jobId,
        job_kind: claimed.kind,
        workspace_slug: claimed.workspaceSlug,
        project_slug: claimed.projectSlug,
      });
      captureServerError(error, {
        job_id: claimed.jobId,
        job_kind: claimed.kind,
        workspace_slug: claimed.workspaceSlug,
        project_slug: claimed.projectSlug,
      });
      emitMetric('worker.job.failed', 1, {
        job_id: claimed.jobId,
        job_kind: claimed.kind,
        retry_status: failure?.status,
        workspace_slug: claimed.workspaceSlug,
        project_slug: claimed.projectSlug,
      });
      if (failure?.status === 'queued' && failure.retryAt) {
        emitMetric('worker.job.retry_scheduled', 1, {
          job_id: claimed.jobId,
          job_kind: claimed.kind,
          retry_at: failure.retryAt,
          workspace_slug: claimed.workspaceSlug,
          project_slug: claimed.projectSlug,
        });
      }
    }
  }
}

async function processJob(job: {
  jobId: string;
  kind: string;
  workspaceSlug?: string;
  projectSlug?: string;
}) {
  if (!job.workspaceSlug || !job.projectSlug) {
    return;
  }

  await convexMutation(convex, convexRefs.heartbeatJob, {
    jobId: job.jobId,
    workerId,
  });

  const snapshot = await convexQuery(convex, convexRefs.getScopedSnapshot, {
    workspaceSlug: job.workspaceSlug,
    projectSlug: job.projectSlug,
  });
  if (!snapshot) {
    return;
  }

  const config = await loadDiscoConfig(process.cwd());
  const currentState = snapshotToState(snapshot);

  let nextState = currentState;
  if (job.kind === 'sync-project' || job.kind === 'backfill-project') {
    const installationId = currentState.project.githubApp.installationId;
    const githubToken = await resolveGitHubServerAccessToken({
      installationId,
    });
    nextState = await refreshCloudStateFromGitHub(currentState, config, {
      githubToken,
      mode: job.kind === 'backfill-project' ? 'backfill' : 'auto',
    });
  }

  if (job.kind === 'generate-draft') {
    nextState = createGeneratedDraft(nextState);
  }

  if (job.kind === 'publish-draft' || job.kind === 'deliver-channel') {
    nextState = await runAutomationJobsWithConfig(nextState, config, {});
  }

  await convexMutation(convex, convexRefs.replaceSnapshot, {
    snapshot: createCloudSnapshot(nextState, snapshot.auth),
  });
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
      stateVersion: 1,
      lastPublishAt:
        snapshot.writeback?.publishedAt ?? snapshot.feed.project.publishedAt,
    },
  };
}
