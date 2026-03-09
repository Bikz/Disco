import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from 'node:http';
import {
  buildHostedSurfaceModel,
  buildWidgetSurfaceModel,
} from '../../src/core/output';
import { resolveGitHubServerAccessToken } from '../../src/core/server-github-app-auth';
import { fetchGitHubRepositories } from '../../src/core/server-github-repositories';
import { verifyGitHubWebhookSignature } from '../../src/core/server-webhooks';
import type { DraftBatchUpdate } from '../../src/core/types';
import {
  createGitHubLogoutResponse,
  createGitHubOAuthCallbackResponse,
  createGitHubOAuthStartResponse,
} from '../../src/server/auth/github-oauth';
import { resolveHostedSession } from '../../src/server/auth/session';
import {
  createStripeBillingPortalSession,
  createStripeCheckoutSession,
  parseStripeWebhookEvent,
  resolvePlanFromPriceId,
  verifyStripeWebhookSignature,
} from '../../src/server/billing/stripe';
import {
  convexMutation,
  convexQuery,
  convexRefs,
  createServerConvexClient,
} from '../../src/server/convex';
import { readDiscoServerEnv } from '../../src/server/env';
import {
  badRequest,
  html,
  json,
  notFound,
  unauthorized,
  withCors,
} from '../../src/server/http';
import { createRequestId, logError, logInfo } from '../../src/server/logging';

const env = readDiscoServerEnv();
const convex = createServerConvexClient(env.convexUrl);

const port = Number(process.env.PORT ?? 8787);
const server = createServer(async (request, response) => {
  const startedAt = Date.now();
  const requestId = createRequestId();
  const url = new URL(
    request.url ?? '/',
    env.baseUrl || `http://localhost:${port}`,
  );

  if (request.method === 'OPTIONS') {
    const preflight = withCors(new Response(null, { status: 204 }));
    await writeWebResponse(response, preflight);
    return;
  }

  try {
    const body =
      request.method === 'GET' || request.method === 'HEAD'
        ? undefined
        : await readIncomingBody(request);
    const webRequest = new Request(url, {
      method: request.method,
      headers: request.headers as HeadersInit,
      body,
    });
    const webResponse = await routeRequest(webRequest, url, requestId);
    const responseWithCors = withCors(webResponse);
    logInfo('Handled API request.', {
      request_id: requestId,
      route: url.pathname,
      method: request.method,
      status: responseWithCors.status,
      duration_ms: Date.now() - startedAt,
    });
    await writeWebResponse(response, responseWithCors);
  } catch (error) {
    logError('Disco API request failed.', error, {
      request_id: requestId,
      route: url.pathname,
      method: request.method,
      duration_ms: Date.now() - startedAt,
    });
    await writeWebResponse(
      response,
      withCors(
        json(
          { error: error instanceof Error ? error.message : 'Server error.' },
          { status: 500 },
        ),
      ),
    );
  }
});

server.listen(port, () => {
  console.log(`Disco API listening on http://localhost:${port}`);
});

async function routeRequest(request: Request, url: URL, requestId: string) {
  if (request.method === 'GET' && url.pathname === '/api/health') {
    return json({ ok: true, requestId });
  }

  if (request.method === 'GET' && url.pathname === '/api/auth/github/start') {
    const workspaceSlug =
      url.searchParams.get('workspaceSlug') ?? 'demo-workspace';
    const projectSlug = url.searchParams.get('projectSlug') ?? undefined;
    const returnTo = url.searchParams.get('returnTo') ?? undefined;
    return createGitHubOAuthStartResponse({
      env,
      workspaceSlug,
      projectSlug,
      returnTo,
    });
  }

  if (
    request.method === 'GET' &&
    url.pathname === '/api/auth/github/callback'
  ) {
    return createGitHubOAuthCallbackResponse({
      client: convex,
      env,
      request,
    });
  }

  if (
    (request.method === 'POST' || request.method === 'GET') &&
    url.pathname === '/api/auth/logout'
  ) {
    return createGitHubLogoutResponse({
      client: convex,
      env,
      request,
    });
  }

  if (request.method === 'GET' && url.pathname === '/api/me') {
    const session = await resolveHostedSession({
      client: convex,
      request,
      env,
    });
    if (!session) {
      return unauthorized('Sign in with GitHub to access Disco Cloud.');
    }

    return json({
      authenticated: true,
      session,
    });
  }

  if (
    request.method === 'GET' &&
    url.pathname === '/api/github/installations'
  ) {
    const session = await requireSession(request);
    const installations = await convexQuery(
      convex,
      convexRefs.listGitHubInstallations,
      {
        workspaceSlug: session.workspaceSlug,
      },
    );
    return json({ installations });
  }

  if (
    request.method === 'POST' &&
    url.pathname === '/api/github/install/start'
  ) {
    const session = await requireSession(request);
    const installUrl = new URL(
      'https://github.com/apps/disco-cloud/installations/new',
    );
    installUrl.searchParams.set('state', session.workspaceSlug);
    return json({ installUrl: installUrl.toString() });
  }

  if (request.method === 'POST' && url.pathname === '/api/webhooks/github') {
    const deliveryId = request.headers.get('x-github-delivery');
    const event = request.headers.get('x-github-event') ?? 'push';
    if (!deliveryId) {
      return badRequest('A GitHub delivery id is required.');
    }

    const rawPayload = await request.text();
    const signatureStatus = verifyGitHubWebhookSignature(
      rawPayload,
      request.headers.get('x-hub-signature-256') ?? undefined,
      env.githubWebhookSecret,
    );
    if (signatureStatus === 'invalid') {
      return unauthorized('GitHub webhook signature verification failed.');
    }

    const existing = await convexQuery(convex, convexRefs.getWebhookDelivery, {
      provider: 'github',
      deliveryId,
    });
    if (existing) {
      await convexMutation(convex, convexRefs.recordWebhookDelivery, {
        provider: 'github',
        workspaceId:
          typeof existing.workspaceId === 'string'
            ? existing.workspaceId
            : undefined,
        projectId:
          typeof existing.projectId === 'string'
            ? existing.projectId
            : undefined,
        deliveryId,
        event,
        repository:
          typeof existing.repository === 'string'
            ? existing.repository
            : undefined,
        ref: typeof existing.ref === 'string' ? existing.ref : undefined,
        compareBaseSha:
          typeof existing.compareBaseSha === 'string'
            ? existing.compareBaseSha
            : undefined,
        compareHeadSha:
          typeof existing.compareHeadSha === 'string'
            ? existing.compareHeadSha
            : undefined,
        receivedAt: new Date().toISOString(),
        status: 'duplicate',
        signatureStatus,
        jobIds: Array.isArray(existing.jobIds)
          ? existing.jobIds.filter(
              (value): value is string => typeof value === 'string',
            )
          : [],
        note: 'Duplicate GitHub delivery ignored.',
      });
      return json(
        {
          accepted: true,
          duplicate: true,
          delivery: existing,
          queuedJobs: [],
        },
        { status: 202 },
      );
    }

    const parsed = rawPayload.length > 0 ? JSON.parse(rawPayload) : {};
    const wrapped = isWrappedGitHubWebhookPayload(parsed) ? parsed : null;
    const payload = wrapped?.payload ?? parsed;
    const repository =
      resolveGitHubRepositoryFullName(payload) ?? wrapped?.repository;
    const workspaceSlug = wrapped?.workspaceSlug;
    const projectSlug = wrapped?.projectSlug;
    const compareBaseSha = resolveGitHubCompareBaseSha(payload);
    const compareHeadSha = resolveGitHubCompareHeadSha(payload);

    const queuedJobs: Array<{ jobId: string }> = [];
    if (workspaceSlug) {
      if (
        (event === 'installation' || event === 'installation_repositories') &&
        payload &&
        typeof payload === 'object'
      ) {
        const installation = extractGitHubInstallationDetails(payload);
        if (installation) {
          const token = await resolveGitHubServerAccessToken({
            installationId: installation.installationId,
          });
          const repositories = token
            ? await fetchGitHubRepositories({
                accountLogin: installation.accountLogin,
                accountType: installation.accountType,
                installationId: installation.installationId,
                token,
              })
            : [];
          await convexMutation(convex, convexRefs.saveGitHubInstallation, {
            workspaceSlug,
            projectSlug,
            installationId: installation.installationId,
            accountLogin: installation.accountLogin,
            accountType: installation.accountType,
            repositorySelection: installation.repositorySelection,
            repositories,
          });
        }
      }

      if (projectSlug && event === 'push') {
        queuedJobs.push(
          await convexMutation(convex, convexRefs.enqueueJob, {
            workspaceSlug,
            projectSlug,
            kind: 'sync-project',
            payload: {
              event,
              repository,
              compareBaseSha,
              compareHeadSha,
            },
            deliveryId,
          }),
        );
        queuedJobs.push(
          await convexMutation(convex, convexRefs.enqueueJob, {
            workspaceSlug,
            projectSlug,
            kind: 'generate-draft',
            payload: {
              event,
            },
            deliveryId: `${deliveryId}:draft`,
          }),
        );
      }
    }

    await convexMutation(convex, convexRefs.recordWebhookDelivery, {
      provider: 'github',
      deliveryId,
      event,
      repository,
      ref: resolveGitHubRef(payload) ?? wrapped?.ref,
      compareBaseSha,
      compareHeadSha,
      receivedAt: new Date().toISOString(),
      status: queuedJobs.length > 0 ? 'queued' : 'received',
      signatureStatus,
      jobIds: queuedJobs.map((job) => job.jobId),
      note:
        queuedJobs.length > 0
          ? `Queued ${queuedJobs.length} worker job${queuedJobs.length === 1 ? '' : 's'}.`
          : 'Stored webhook delivery without an attached Disco project scope.',
    });

    return json(
      {
        accepted: true,
        duplicate: false,
        queuedJobs,
      },
      { status: 202 },
    );
  }

  if (request.method === 'POST' && url.pathname === '/api/webhooks/stripe') {
    if (!env.stripeWebhookSecret) {
      return badRequest('Stripe webhook handling is not configured.');
    }

    const payload = await request.text();
    verifyStripeWebhookSignature({
      payload,
      signatureHeader: request.headers.get('stripe-signature'),
      webhookSecret: env.stripeWebhookSecret,
    });

    const event = parseStripeWebhookEvent(payload);
    const object = event.data.object;
    const workspaceSlug = resolveStripeWorkspaceSlug(object);
    const kind = mapStripeEventKind(event.type);

    await convexMutation(convex, convexRefs.recordBillingEvent, {
      externalEventId: event.id,
      kind,
      status: 'received',
      occurredAt: new Date(event.created * 1000).toISOString(),
    });

    if (workspaceSlug) {
      const priceId = resolveStripePriceId(object);
      if (priceId) {
        await convexMutation(convex, convexRefs.saveBillingState, {
          workspaceSlug,
          customerId: resolveStripeCustomerId(object) ?? '',
          subscriptionId: resolveStripeSubscriptionId(object),
          priceId,
          status: resolveStripeStatus(object),
          plan: resolvePlanFromPriceId(priceId, {
            starter: env.stripePriceIdStarter,
            growth: env.stripePriceIdGrowth,
            enterprise: env.stripePriceIdEnterprise,
          }),
        });
      }
    }

    await convexMutation(convex, convexRefs.recordBillingEvent, {
      externalEventId: event.id,
      kind,
      status: 'processed',
      occurredAt: new Date(event.created * 1000).toISOString(),
      processedAt: new Date().toISOString(),
    });

    return json({ accepted: true }, { status: 202 });
  }

  if (
    request.method === 'POST' &&
    url.pathname === '/api/internal/jobs/claim'
  ) {
    const payload = (await request.json().catch(() => ({}))) as {
      workerId?: string;
    };
    const job = await convexMutation(convex, convexRefs.claimJob, {
      workerId: payload.workerId ?? `worker_${requestId}`,
    });
    return json({ job });
  }

  const heartbeatMatch = url.pathname.match(
    /^\/api\/internal\/jobs\/([^/]+)\/heartbeat$/u,
  );
  if (request.method === 'POST' && heartbeatMatch) {
    const payload = (await request.json()) as { workerId: string };
    return json(
      await convexMutation(convex, convexRefs.heartbeatJob, {
        jobId: heartbeatMatch[1] ?? '',
        workerId: payload.workerId,
      }),
    );
  }

  const completeMatch = url.pathname.match(
    /^\/api\/internal\/jobs\/([^/]+)\/complete$/u,
  );
  if (request.method === 'POST' && completeMatch) {
    const payload = (await request.json()) as {
      workerId: string;
      result?: Record<string, unknown>;
    };
    return json(
      await convexMutation(convex, convexRefs.completeJob, {
        jobId: completeMatch[1] ?? '',
        workerId: payload.workerId,
        result: payload.result,
      }),
    );
  }

  const failMatch = url.pathname.match(
    /^\/api\/internal\/jobs\/([^/]+)\/fail$/u,
  );
  if (request.method === 'POST' && failMatch) {
    const payload = (await request.json()) as {
      workerId: string;
      error: string;
    };
    return json(
      await convexMutation(convex, convexRefs.failJob, {
        jobId: failMatch[1] ?? '',
        workerId: payload.workerId,
        error: payload.error,
      }),
    );
  }

  const projectMatch = url.pathname.match(
    /^\/api\/workspaces\/([^/]+)\/projects\/([^/]+)$/u,
  );
  if (request.method === 'GET' && projectMatch) {
    const snapshot = await convexQuery(convex, convexRefs.getScopedSnapshot, {
      workspaceSlug: decodeURIComponent(projectMatch[1] ?? ''),
      projectSlug: decodeURIComponent(projectMatch[2] ?? ''),
    });
    if (!snapshot) {
      return notFound('Project not found.');
    }
    return json(snapshot);
  }

  const syncMatch = url.pathname.match(
    /^\/api\/workspaces\/([^/]+)\/projects\/([^/]+)\/sync$/u,
  );
  if (request.method === 'POST' && syncMatch) {
    await requireSession(request);
    const job = await convexMutation(convex, convexRefs.enqueueJob, {
      workspaceSlug: decodeURIComponent(syncMatch[1] ?? ''),
      projectSlug: decodeURIComponent(syncMatch[2] ?? ''),
      kind: 'sync-project',
    });
    return json({ queued: true, job }, { status: 202 });
  }

  const generateMatch = url.pathname.match(
    /^\/api\/workspaces\/([^/]+)\/projects\/([^/]+)\/drafts\/generate$/u,
  );
  if (request.method === 'POST' && generateMatch) {
    await requireSession(request);
    const job = await convexMutation(convex, convexRefs.enqueueJob, {
      workspaceSlug: decodeURIComponent(generateMatch[1] ?? ''),
      projectSlug: decodeURIComponent(generateMatch[2] ?? ''),
      kind: 'generate-draft',
    });
    return json({ queued: true, job }, { status: 202 });
  }

  const backfillMatch = url.pathname.match(
    /^\/api\/workspaces\/([^/]+)\/projects\/([^/]+)\/backfill$/u,
  );
  if (request.method === 'POST' && backfillMatch) {
    await requireSession(request);
    const job = await convexMutation(convex, convexRefs.enqueueJob, {
      workspaceSlug: decodeURIComponent(backfillMatch[1] ?? ''),
      projectSlug: decodeURIComponent(backfillMatch[2] ?? ''),
      kind: 'backfill-project',
    });
    return json({ queued: true, job }, { status: 202 });
  }

  const draftMatch = url.pathname.match(/^\/api\/drafts\/([^/]+)$/u);
  if ((request.method === 'PATCH' || request.method === 'POST') && draftMatch) {
    const session = await requireSession(request);
    const payload = (await request
      .json()
      .catch(() => ({}))) as DraftBatchUpdate & {
      workspaceSlug?: string;
      projectSlug?: string;
    };
    const workspaceSlug = payload.workspaceSlug ?? session.workspaceSlug;
    const projectSlug = payload.projectSlug ?? session.projectSlug;
    if (!workspaceSlug || !projectSlug) {
      return badRequest(
        'Draft editing requires a scoped workspace and project.',
      );
    }

    return json(
      await convexMutation(convex, convexRefs.updateDraft, {
        workspaceSlug,
        projectSlug,
        draftId: decodeURIComponent(draftMatch[1] ?? ''),
        updates: payload,
      }),
    );
  }

  const reviewersMatch = url.pathname.match(
    /^\/api\/drafts\/([^/]+)\/reviewers$/u,
  );
  if (request.method === 'POST' && reviewersMatch) {
    const session = await requireSession(request);
    const payload = (await request.json().catch(() => ({}))) as {
      workspaceSlug?: string;
      projectSlug?: string;
      reviewers?: Array<{ reviewerId: string; reviewerName: string }>;
    };
    const workspaceSlug = payload.workspaceSlug ?? session.workspaceSlug;
    const projectSlug = payload.projectSlug ?? session.projectSlug;
    if (!workspaceSlug || !projectSlug) {
      return badRequest(
        'Reviewer assignment requires a scoped workspace and project.',
      );
    }

    return json(
      await convexMutation(convex, convexRefs.assignReviewers, {
        workspaceSlug,
        projectSlug,
        draftId: decodeURIComponent(reviewersMatch[1] ?? ''),
        reviewers: payload.reviewers ?? [],
      }),
    );
  }

  const reviewsMatch = url.pathname.match(/^\/api\/drafts\/([^/]+)\/reviews$/u);
  if (request.method === 'POST' && reviewsMatch) {
    const session = await requireSession(request);
    const payload = (await request.json().catch(() => ({}))) as {
      workspaceSlug?: string;
      projectSlug?: string;
      reviewerId?: string;
      reviewerName?: string;
      state?: 'approved' | 'changes_requested';
      note?: string;
    };
    const workspaceSlug = payload.workspaceSlug ?? session.workspaceSlug;
    const projectSlug = payload.projectSlug ?? session.projectSlug;
    if (!workspaceSlug || !projectSlug) {
      return badRequest('Review submission requires a scoped project.');
    }

    return json(
      await convexMutation(convex, convexRefs.submitReview, {
        workspaceSlug,
        projectSlug,
        draftId: decodeURIComponent(reviewsMatch[1] ?? ''),
        reviewerId: payload.reviewerId ?? session.userId,
        reviewerName: payload.reviewerName ?? session.user.name,
        state: payload.state ?? 'approved',
        note: payload.note,
      }),
    );
  }

  const approveMatch = url.pathname.match(/^\/api\/drafts\/([^/]+)\/approve$/u);
  if (request.method === 'POST' && approveMatch) {
    const session = await requireSession(request);
    const payload = (await request.json().catch(() => ({}))) as {
      workspaceSlug?: string;
      projectSlug?: string;
      note?: string;
    };
    const workspaceSlug = payload.workspaceSlug ?? session.workspaceSlug;
    const projectSlug = payload.projectSlug ?? session.projectSlug;
    if (!workspaceSlug || !projectSlug) {
      return badRequest('Draft approval requires a scoped project.');
    }

    return json(
      await convexMutation(convex, convexRefs.submitReview, {
        workspaceSlug,
        projectSlug,
        draftId: decodeURIComponent(approveMatch[1] ?? ''),
        reviewerId: session.userId,
        reviewerName: session.user.name,
        state: 'approved',
        note: payload.note,
      }),
    );
  }

  const publishMatch = url.pathname.match(/^\/api\/drafts\/([^/]+)\/publish$/u);
  if (request.method === 'POST' && publishMatch) {
    const session = await requireSession(request);
    const payload = (await request.json().catch(() => ({}))) as {
      workspaceSlug?: string;
      projectSlug?: string;
    };
    const workspaceSlug = payload.workspaceSlug ?? session.workspaceSlug;
    const projectSlug = payload.projectSlug ?? session.projectSlug;
    if (!workspaceSlug || !projectSlug) {
      return badRequest('Draft publishing requires a scoped project.');
    }

    const job = await convexMutation(convex, convexRefs.enqueueJob, {
      workspaceSlug,
      projectSlug,
      kind: 'publish-draft',
      payload: {
        draftId: decodeURIComponent(publishMatch[1] ?? ''),
      },
    });
    return json({ queued: true, job }, { status: 202 });
  }

  const channelPublishMatch = url.pathname.match(
    /^\/api\/channels\/([^/]+)\/publish$/u,
  );
  if (request.method === 'POST' && channelPublishMatch) {
    const session = await requireSession(request);
    const payload = (await request.json().catch(() => ({}))) as {
      workspaceSlug?: string;
      projectSlug?: string;
    };
    const workspaceSlug = payload.workspaceSlug ?? session.workspaceSlug;
    const projectSlug = payload.projectSlug ?? session.projectSlug;
    if (!workspaceSlug || !projectSlug) {
      return badRequest('Channel publishing requires a scoped project.');
    }

    const job = await convexMutation(convex, convexRefs.enqueueJob, {
      workspaceSlug,
      projectSlug,
      kind: 'deliver-channel',
      payload: {
        channelId: decodeURIComponent(channelPublishMatch[1] ?? ''),
        action: 'publish',
      },
    });
    return json({ queued: true, job }, { status: 202 });
  }

  const channelRetryMatch = url.pathname.match(
    /^\/api\/channels\/([^/]+)\/retry$/u,
  );
  if (request.method === 'POST' && channelRetryMatch) {
    const session = await requireSession(request);
    const payload = (await request.json().catch(() => ({}))) as {
      workspaceSlug?: string;
      projectSlug?: string;
    };
    const workspaceSlug = payload.workspaceSlug ?? session.workspaceSlug;
    const projectSlug = payload.projectSlug ?? session.projectSlug;
    if (!workspaceSlug || !projectSlug) {
      return badRequest('Channel retry requires a scoped project.');
    }

    const job = await convexMutation(convex, convexRefs.enqueueJob, {
      workspaceSlug,
      projectSlug,
      kind: 'deliver-channel',
      payload: {
        channelId: decodeURIComponent(channelRetryMatch[1] ?? ''),
        action: 'retry',
      },
    });
    return json({ queued: true, job }, { status: 202 });
  }

  if (request.method === 'POST' && url.pathname === '/api/billing/checkout') {
    const session = await requireWorkspaceAdmin(request);
    const payload = (await request.json().catch(() => ({}))) as {
      plan?: 'starter' | 'growth' | 'enterprise';
    };
    const plan = payload.plan ?? 'growth';
    const priceId = resolvePlanPriceId(plan);
    if (!env.stripeSecretKey || !priceId) {
      return badRequest('Stripe billing is not configured.');
    }

    const billing = await convexQuery(convex, convexRefs.getWorkspaceBilling, {
      workspaceSlug: session.workspaceSlug,
    });
    const url = await createStripeCheckoutSession({
      secretKey: env.stripeSecretKey,
      priceId,
      plan,
      workspaceSlug: session.workspaceSlug,
      customerEmail: session.user.email,
      existingCustomerId: billing?.customerId,
      baseUrl: env.baseUrl,
    });
    return json({ url }, { status: 200 });
  }

  if (request.method === 'POST' && url.pathname === '/api/billing/portal') {
    const session = await requireWorkspaceAdmin(request);
    if (!env.stripeSecretKey) {
      return badRequest('Stripe billing is not configured.');
    }

    const billing = await convexQuery(convex, convexRefs.getWorkspaceBilling, {
      workspaceSlug: session.workspaceSlug,
    });
    if (!billing?.customerId) {
      return badRequest('No Stripe customer is connected to this workspace.');
    }

    const url = await createStripeBillingPortalSession({
      secretKey: env.stripeSecretKey,
      customerId: billing.customerId,
      baseUrl: env.baseUrl,
      workspaceSlug: session.workspaceSlug,
    });
    return json({ url }, { status: 200 });
  }

  const changelogMatch = url.pathname.match(/^\/changelog\/([^/]+)\/([^/]+)$/u);
  if (request.method === 'GET' && changelogMatch) {
    const workspaceSlug = decodeURIComponent(changelogMatch[1] ?? '');
    const projectSlug = decodeURIComponent(changelogMatch[2] ?? '');
    const snapshot = await convexQuery(convex, convexRefs.getScopedSnapshot, {
      workspaceSlug,
      projectSlug,
    });
    if (!snapshot) {
      return html('<h1>Not found</h1>', { status: 404 });
    }

    const hostedChannel = snapshot.project.channels.find(
      (channel) => channel.kind === 'hosted-page',
    );
    const hosted = buildHostedSurfaceModel(
      snapshot.feed,
      undefined,
      hostedChannel,
    );

    return html(
      renderHostedHtml(
        snapshot.feed.project.name,
        hosted.hero.title,
        hosted.hero.summary,
        `/public/${workspaceSlug}/${projectSlug}/feed.json`,
      ),
    );
  }

  const feedMatch = url.pathname.match(
    /^\/public\/([^/]+)\/([^/]+)\/feed\.json$/u,
  );
  if (request.method === 'GET' && feedMatch) {
    const workspaceSlug = decodeURIComponent(feedMatch[1] ?? '');
    const projectSlug = decodeURIComponent(feedMatch[2] ?? '');
    const snapshot = await convexQuery(convex, convexRefs.getScopedSnapshot, {
      workspaceSlug,
      projectSlug,
    });
    if (!snapshot) {
      return notFound('Feed not found.');
    }
    return json(snapshot.feed, {
      headers: { 'cache-control': 'public, max-age=60, s-maxage=300' },
    });
  }

  const widgetMatch = url.pathname.match(
    /^\/public\/([^/]+)\/([^/]+)\/widget\.json$/u,
  );
  if (request.method === 'GET' && widgetMatch) {
    const workspaceSlug = decodeURIComponent(widgetMatch[1] ?? '');
    const projectSlug = decodeURIComponent(widgetMatch[2] ?? '');
    const snapshot = await convexQuery(convex, convexRefs.getScopedSnapshot, {
      workspaceSlug,
      projectSlug,
    });
    if (!snapshot) {
      return notFound('Widget data not found.');
    }
    const widget = buildWidgetSurfaceModel(snapshot.feed);
    return json(widget, {
      headers: { 'cache-control': 'public, max-age=60, s-maxage=300' },
    });
  }

  if (request.method === 'GET' && url.pathname === '/widget.js') {
    return new Response(buildWidgetLoaderScript(env.baseUrl), {
      headers: {
        'content-type': 'application/javascript; charset=utf-8',
        'cache-control': 'public, max-age=300',
      },
    });
  }

  return notFound();
}

async function requireSession(request: Request) {
  const session = await resolveHostedSession({ client: convex, request, env });
  if (!session) {
    throw new Error('Hosted sign-in is required.');
  }
  return session;
}

async function requireWorkspaceAdmin(request: Request) {
  const session = await requireSession(request);
  if (session.role !== 'admin') {
    throw new Error('Only Disco workspace admins can manage billing.');
  }
  return session;
}

function renderHostedHtml(
  productName: string,
  title: string,
  summary: string,
  feedUrl: string,
) {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)} · ${escapeHtml(productName)}</title>
    <meta name="description" content="${escapeHtml(summary)}" />
    <style>
      body { font-family: ui-sans-serif, system-ui, sans-serif; background: #08141b; color: #f5fbff; margin: 0; padding: 48px 24px; }
      main { max-width: 820px; margin: 0 auto; }
      a { color: #7fe7ff; }
      .eyebrow { text-transform: uppercase; letter-spacing: 0.12em; font-size: 12px; opacity: 0.7; }
      .card { background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.08); border-radius: 20px; padding: 24px; margin-top: 24px; }
    </style>
  </head>
  <body>
    <main>
      <div class="eyebrow">Disco hosted changelog</div>
      <h1>${escapeHtml(title)}</h1>
      <p>${escapeHtml(summary)}</p>
      <div class="card">
        <strong>Public feed</strong>
        <p><a href="${feedUrl}">${feedUrl}</a></p>
      </div>
    </main>
  </body>
</html>`;
}

function isWrappedGitHubWebhookPayload(value: unknown): value is {
  workspaceSlug?: string;
  projectSlug?: string;
  repository?: string;
  ref?: string;
  payload?: Record<string, unknown>;
} {
  return Boolean(value && typeof value === 'object' && 'payload' in value);
}

function resolveGitHubRepositoryFullName(payload: unknown) {
  if (!payload || typeof payload !== 'object') {
    return undefined;
  }

  const repository = (payload as { repository?: { full_name?: string } })
    .repository;
  return typeof repository?.full_name === 'string'
    ? repository.full_name
    : undefined;
}

function resolveGitHubRef(payload: unknown) {
  if (!payload || typeof payload !== 'object') {
    return undefined;
  }

  const ref = (payload as { ref?: string }).ref;
  return typeof ref === 'string' ? ref : undefined;
}

function resolveGitHubCompareBaseSha(payload: unknown) {
  if (!payload || typeof payload !== 'object') {
    return undefined;
  }

  const before = (payload as { before?: string }).before;
  return typeof before === 'string' ? before : undefined;
}

function resolveGitHubCompareHeadSha(payload: unknown) {
  if (!payload || typeof payload !== 'object') {
    return undefined;
  }

  const after = (payload as { after?: string }).after;
  return typeof after === 'string' ? after : undefined;
}

function extractGitHubInstallationDetails(payload: unknown) {
  if (!payload || typeof payload !== 'object') {
    return undefined;
  }

  const installation = (
    payload as {
      installation?: {
        id?: number | string;
        account?: { login?: string; type?: string };
        repository_selection?: 'selected' | 'all';
      };
    }
  ).installation;
  const accountLogin = installation?.account?.login;
  const accountType = installation?.account?.type;
  const installationId =
    typeof installation?.id === 'number' || typeof installation?.id === 'string'
      ? String(installation.id)
      : undefined;

  if (
    !installationId ||
    typeof accountLogin !== 'string' ||
    (accountType !== 'User' && accountType !== 'Organization')
  ) {
    return undefined;
  }

  return {
    installationId,
    accountLogin,
    accountType:
      accountType === 'Organization'
        ? ('organization' as const)
        : ('user' as const),
    repositorySelection: installation?.repository_selection ?? 'selected',
  };
}

function buildWidgetLoaderScript(baseUrl: string) {
  return `(function(){const script=document.currentScript;const project=script?.dataset?.discoProject;if(!project)return;const target=document.createElement('div');target.className='disco-widget';script.parentNode?.insertBefore(target,script);fetch('${baseUrl}/public/'+project+'/widget.json').then(function(r){return r.json()}).then(function(payload){target.innerHTML='<div style="font-family:ui-sans-serif,system-ui;padding:16px;border:1px solid #dce7ef;border-radius:16px;background:#fff;color:#0b1b24"><strong>'+payload.title+'</strong><p style="margin:8px 0 0">'+payload.subtitle+'</p></div>'}).catch(function(){target.innerHTML='<div style="font-family:ui-sans-serif,system-ui;padding:16px;border:1px solid #dce7ef;border-radius:16px;background:#fff;color:#0b1b24">Unable to load Disco widget.</div>'})})();`;
}

function resolvePlanPriceId(plan: 'starter' | 'growth' | 'enterprise') {
  if (plan === 'enterprise') {
    return env.stripePriceIdEnterprise;
  }
  if (plan === 'growth') {
    return env.stripePriceIdGrowth;
  }
  return env.stripePriceIdStarter;
}

function resolveStripeWorkspaceSlug(object: Record<string, unknown>) {
  const metadata = readStripeMetadata(object);
  return metadata.workspaceSlug;
}

function resolveStripePriceId(object: Record<string, unknown>) {
  const metadata = readStripeMetadata(object);
  if (metadata.priceId) {
    return metadata.priceId;
  }

  const items = ((
    object.items as { data?: Array<Record<string, unknown>> } | undefined
  )?.data ?? []) as Array<Record<string, unknown>>;
  const price = items[0]?.price as { id?: string } | undefined;
  return price?.id;
}

function resolveStripeCustomerId(object: Record<string, unknown>) {
  const customer = object.customer;
  return typeof customer === 'string' ? customer : undefined;
}

function resolveStripeSubscriptionId(object: Record<string, unknown>) {
  const subscription = object.subscription ?? object.id;
  return typeof subscription === 'string' ? subscription : undefined;
}

function resolveStripeStatus(object: Record<string, unknown>) {
  const status = object.status;
  return typeof status === 'string' ? status : 'active';
}

function mapStripeEventKind(eventType: string) {
  switch (eventType) {
    case 'checkout.session.completed':
      return 'checkout_completed' as const;
    case 'customer.updated':
      return 'customer_updated' as const;
    case 'customer.subscription.created':
      return 'subscription_created' as const;
    case 'customer.subscription.updated':
      return 'subscription_updated' as const;
    case 'customer.subscription.deleted':
      return 'subscription_deleted' as const;
    case 'invoice.paid':
      return 'invoice_paid' as const;
    default:
      return 'invoice_payment_failed' as const;
  }
}

function readStripeMetadata(object: Record<string, unknown>) {
  const metadata =
    (object.metadata as Record<string, unknown> | undefined) ?? {};
  return {
    workspaceSlug:
      typeof metadata.workspaceSlug === 'string'
        ? metadata.workspaceSlug
        : undefined,
    priceId:
      typeof metadata.priceId === 'string' ? metadata.priceId : undefined,
  };
}

function escapeHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

async function readIncomingBody(request: IncomingMessage) {
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }

  if (chunks.length === 0) {
    return undefined;
  }

  return Buffer.concat(chunks);
}

async function writeWebResponse(
  response: ServerResponse,
  webResponse: Response,
) {
  response.statusCode = webResponse.status;
  webResponse.headers.forEach((value, key) => {
    response.setHeader(key, value);
  });
  const body = await webResponse.arrayBuffer();
  response.end(Buffer.from(body));
}
