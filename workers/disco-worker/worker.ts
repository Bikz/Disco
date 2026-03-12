import {
  convexMutation,
  convexRefs,
  createServerConvexClient,
} from '../../src/server/convex';
import { readDiscoServerEnv } from '../../src/server/env';
import { logError, logInfo } from '../../src/server/logging';
import {
  captureServerError,
  emitMetric,
  initializeObservability,
  withObservedOperation,
} from '../../src/server/observability';
import { processWorkerJob } from '../../src/server/worker-jobs';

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

export async function main() {
  await runWorkerLoop();
}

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
        async () => {
          await convexMutation(convex, convexRefs.heartbeatJob, {
            jobId: claimed.jobId,
            workerId,
          });
          await processWorkerJob(convex, env, claimed, {
            fetchImpl: fetch,
            repoRoot: process.cwd(),
            now: () => new Date().toISOString(),
          });
        },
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

await main();
