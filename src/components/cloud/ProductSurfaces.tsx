import type { ReactNode } from 'react';

import type { HostedSurfaceModel } from '../../core/output';
import {
  deployProviderCatalog,
  repoProviderCatalog,
} from '../../core/providers';
import type { CloudProject } from '../../lib/types';
import { formatDate } from './date';

export function ProductSurfaces(props: {
  analytics?: {
    pageViews: number;
    featuredLinkClicks: number;
    followSubmits: number;
    subscriptions: number;
    channelPublishes: number;
    deliverySuccesses: number;
    deliveryFailures: number;
  };
  hostedChannel?: CloudProject['channels'][number];
  hostedModel: HostedSurfaceModel;
  hostedPath: string;
  hostedTitle: string;
  onPublishChannel: (channelId: string) => Promise<void>;
  onRetryChannel?: (channelId: string) => Promise<void>;
  project: CloudProject;
  widgetCount: number;
  writebackCommitSha?: string;
  writebackMode?: string;
}) {
  const followMeta = resolveFollowMeta(props.hostedModel);
  const primaryDomain =
    props.hostedModel.publishing.customDomain ??
    (props.hostedModel.publishing.subdomain
      ? `${props.hostedModel.publishing.subdomain}.disco.page`
      : props.hostedPath);
  const secondaryDomain =
    props.hostedModel.publishing.customDomain &&
    props.hostedModel.publishing.subdomain
      ? `${props.hostedModel.publishing.subdomain}.disco.page`
      : props.hostedPath;
  const readinessItems = resolveSetupReadiness(props.project, props.hostedPath);
  const analyticsSnapshot = resolveAnalyticsSnapshot(props.analytics);
  const subscriberSummary = resolveSubscriberSummary(
    props.project,
    props.hostedModel,
  );

  return (
    <>
      <section className="surface-grid">
        <Panel
          eyebrow="Connected providers"
          title="GitHub and GitLab feed the core"
          body="SCM providers own commit and PR context. Deploy providers own shipped-state accuracy. Disco’s core remains provider-neutral."
        >
          <div className="provider-grid">
            {repoProviderCatalog.map((provider) => (
              <ProviderChip
                key={provider.key}
                label={provider.label}
                note={provider.notes}
                state={provider.status}
              />
            ))}
            {deployProviderCatalog.map((provider) => (
              <ProviderChip
                key={provider.key}
                label={provider.label}
                note={provider.notes}
                state={provider.status}
              />
            ))}
          </div>
        </Panel>

        <Panel
          eyebrow="Review workflow"
          title="Drafts are app-native, approvals are Git-backed"
          body="The hosted app becomes the place to review and refine changelog batches, but approved output is still durable in the repo."
        >
          <div className="review-stack">
            {props.project.drafts.map((draft) => (
              <article className="review-card" key={draft.id}>
                <div className="review-card__topline">
                  <span>{draft.status.replace('_', ' ')}</span>
                  <span>{formatDate(draft.shippedAt)}</span>
                </div>
                <strong>{draft.title}</strong>
                <p>
                  {draft.entries.length} entries ready for review and publish.
                </p>
              </article>
            ))}
          </div>
        </Panel>

        <Panel
          eyebrow="Distribution"
          title="Hosted page, embeds, and digests"
          body="A single approved batch fans out to the Disco-hosted page, embeddable widget/feed, and notification channels."
        >
          <article className="hosted-surface-card">
            <div className="hosted-surface-card__topline">
              <div className="hosted-logo-lockup">
                <span aria-hidden="true" className="hosted-logo-badge">
                  {props.hostedModel.branding.mark}
                </span>
                <div>
                  <strong>{props.hostedModel.branding.wordmark}</strong>
                  <span>{props.hostedModel.publishing.destinationLabel}</span>
                </div>
              </div>
              <span
                className={`channel-status-pill channel-status-pill--${props.hostedChannel?.status ?? 'draft'}`}
              >
                {humanizeToken(
                  props.hostedChannel?.publishStatus ??
                    props.hostedChannel?.status ??
                    'draft',
                )}
              </span>
            </div>
            <p className="hosted-surface-card__summary">
              {props.hostedModel.hero.summary}
            </p>
            <div className="hosted-domain-list hosted-domain-list--stacked">
              <DomainChip
                label={
                  props.hostedModel.publishing.customDomain
                    ? 'Custom domain'
                    : 'Primary URL'
                }
                value={primaryDomain}
              />
              <DomainChip
                label={
                  props.hostedModel.publishing.customDomain
                    ? 'Disco subdomain'
                    : 'App route'
                }
                value={secondaryDomain}
              />
            </div>
          </article>
          <div className="channel-grid">
            {props.project.channels.map((channel) => (
              <article
                className={`channel-card channel-card--${channel.status}`}
                key={channel.id}
              >
                <div className="channel-card__topline">
                  <strong>{channel.label}</strong>
                  <span
                    className={`channel-status-pill channel-status-pill--${channel.status}`}
                  >
                    {humanizeToken(channel.publishStatus ?? channel.status)}
                  </span>
                </div>
                <span>
                  {channel.destinationLabel ?? 'Awaiting destination'}
                </span>
                <span>
                  {channel.kind === 'hosted-page'
                    ? primaryDomain
                    : (channel.publishedUrl ?? channel.kind)}
                </span>
                {channel.kind === 'slack' ||
                channel.kind === 'discord' ||
                channel.kind === 'email-digest' ? (
                  <span>
                    {channel.credentialStatus === 'configured'
                      ? `${channel.kind === 'email-digest' ? 'Provider token' : 'Secure webhook'}: ${channel.credentialEndpointHint ?? 'configured'}`
                      : `${channel.kind === 'email-digest' ? 'Provider token' : 'Secure webhook'} required before delivery`}
                  </span>
                ) : null}
                <p className="channel-card__summary">
                  {channel.deliverySummary ??
                    'This surface is ready for the next approved changelog.'}
                </p>
                <div className="channel-log-list">
                  {resolveDeliveryLogs(channel).map((log) => (
                    <div
                      className="channel-log-item"
                      key={`${channel.id}-${log.title}-${log.detail}`}
                    >
                      <strong>{log.title}</strong>
                      <span>{log.detail}</span>
                    </div>
                  ))}
                </div>
                {channel.lastPublishedAt ? (
                  <span>Published {formatDate(channel.lastPublishedAt)}</span>
                ) : null}
                {channel.kind === 'hosted-page' && followMeta ? (
                  <span>{followMeta}</span>
                ) : null}
                <button
                  className="control-bar__button control-bar__button--ghost"
                  onClick={() => void props.onPublishChannel(channel.id)}
                  type="button"
                >
                  Publish {channel.label}
                </button>
                {channel.deliveryState === 'failed' && props.onRetryChannel ? (
                  <button
                    className="control-bar__button control-bar__button--ghost"
                    onClick={() => void props.onRetryChannel?.(channel.id)}
                    type="button"
                  >
                    Retry {channel.label}
                  </button>
                ) : null}
              </article>
            ))}
          </div>
          <div className="widget-preview">
            <strong>{props.hostedTitle}</strong>
            <span>{props.widgetCount} embeddable entries ready</span>
            <a className="source-link" href={props.hostedPath}>
              View hosted changelog
            </a>
          </div>
        </Panel>
      </section>

      <section className="surface-grid surface-grid--foundation">
        <Panel
          eyebrow="Setup readiness"
          title="Project foundation checks"
          body="These milestones help teams understand what still blocks a polished, production-grade Disco rollout."
        >
          <div className="foundation-list">
            {readinessItems.map((item) => (
              <div className="foundation-item" key={item.label}>
                <div>
                  <strong>{item.label}</strong>
                  <span>{item.detail}</span>
                </div>
                <span
                  className={`channel-status-pill channel-status-pill--${item.tone}`}
                >
                  {item.state}
                </span>
              </div>
            ))}
          </div>
        </Panel>

        <Panel
          eyebrow="Subscribers"
          title="Audience management snapshot"
          body="Hosted-page follow controls, digest reach, and audience status should be visible before teams lean on Disco as a real comms product."
        >
          <div className="analytics-mini-grid">
            {subscriberSummary.map((item) => (
              <div className="analytics-mini-card" key={item.label}>
                <span>{item.label}</span>
                <strong>{item.value}</strong>
              </div>
            ))}
          </div>
        </Panel>

        <Panel
          eyebrow="Analytics"
          title="Snapshot of changelog performance"
          body="These cards are UI-ready for the analytics feed the hosted product will expose."
        >
          <div className="analytics-mini-grid">
            {analyticsSnapshot.map((item) => (
              <div className="analytics-mini-card" key={item.label}>
                <span>{item.label}</span>
                <strong>{item.value}</strong>
              </div>
            ))}
          </div>
        </Panel>
      </section>

      <section className="section-heading">
        <div>
          <span className="section-heading__eyebrow">Review queue</span>
          <h2>Latest customer-facing output</h2>
          <p>
            This preview is still powered by the generated feed, but the UI now
            frames it as one outcome of the broader Disco platform, with Git
            writeback metadata showing how approved changes become durable.
          </p>
        </div>
        <div className="review-summary">
          {props.project.reviewQueue.map((decision) => (
            <div className="review-summary__item" key={decision.id}>
              <strong>{decision.reviewer}</strong>
              <span>{decision.state.replace('_', ' ')}</span>
            </div>
          ))}
          {props.writebackMode ? (
            <div className="review-summary__item">
              <strong>Writeback</strong>
              <span>
                {props.writebackMode.replace('-', ' ')}
                {props.writebackCommitSha
                  ? ` • ${props.writebackCommitSha.slice(0, 7)}`
                  : ''}
              </span>
            </div>
          ) : null}
        </div>
      </section>
    </>
  );
}

function Panel(props: {
  eyebrow: string;
  title: string;
  body: string;
  children: ReactNode;
}) {
  return (
    <article className="hero__panel panel-card">
      <span className="hero__panel-label">{props.eyebrow}</span>
      <h2>{props.title}</h2>
      <p>{props.body}</p>
      {props.children}
    </article>
  );
}

function ProviderChip(props: { label: string; note: string; state: string }) {
  return (
    <article className="provider-chip">
      <div className="provider-chip__topline">
        <strong>{props.label}</strong>
        <span>{props.state}</span>
      </div>
      <p>{props.note}</p>
    </article>
  );
}

function DomainChip({ label, value }: { label: string; value?: string }) {
  if (!value) {
    return null;
  }

  return (
    <div className="hosted-domain-chip">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function humanizeToken(value: string) {
  return value.replace(/[-_]/g, ' ');
}

function resolveFollowMeta(hostedModel: HostedSurfaceModel) {
  const followRecord = hostedModel.content.follow as unknown as Record<
    string,
    unknown
  >;
  const subscriberCount = readNumber(followRecord, [
    'subscriberCount',
    'followers',
    'followersCount',
  ]);
  const isFollowing = readBoolean(followRecord, [
    'isFollowing',
    'following',
    'isSubscribed',
    'subscribed',
  ]);
  const explicitStatus = readString(followRecord, [
    'statusLabel',
    'followStatus',
    'subscriptionStatus',
  ]);

  if (
    subscriberCount === undefined &&
    isFollowing === undefined &&
    explicitStatus === undefined
  ) {
    return undefined;
  }

  const count =
    subscriberCount === undefined
      ? undefined
      : `${formatCompactNumber(subscriberCount)} subscribers`;
  const status =
    explicitStatus ??
    (isFollowing === undefined
      ? undefined
      : isFollowing
        ? 'Following'
        : 'Not following');

  return [count, status].filter(Boolean).join(' • ');
}

function readBoolean(
  record: Record<string, unknown>,
  keys: string[],
): boolean | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'boolean') {
      return value;
    }
  }

  return undefined;
}

function readNumber(
  record: Record<string, unknown>,
  keys: string[],
): number | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }
  }

  return undefined;
}

function readString(
  record: Record<string, unknown>,
  keys: string[],
): string | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) {
      return value;
    }
  }

  return undefined;
}

function formatCompactNumber(value: number) {
  return new Intl.NumberFormat('en', {
    notation: 'compact',
    maximumFractionDigits: value >= 1000 ? 1 : 0,
  }).format(value);
}

function resolveSetupReadiness(project: CloudProject, hostedPath: string) {
  const hostedChannel = project.channels.find(
    (channel) => channel.kind === 'hosted-page',
  );
  const readinessRecord = project.projectSetup;

  return [
    buildReadinessItem(
      'Repository',
      readinessRecord.repoConnected ? 'Connected' : 'Needs attention',
      `${project.repository.owner}/${project.repository.name}`,
    ),
    buildReadinessItem(
      'Deploy tracking',
      readinessRecord.deployConfigured ? 'Ready' : 'Draft',
      readinessRecord.deployConfigured
        ? `Production deploys tracked via ${project.environments[0]?.provider ?? 'provider'}.`
        : 'Connect a deploy signal to move from git-inferred to deploy-correlated shipping.',
    ),
    buildReadinessItem(
      'Hosted route',
      readinessRecord.hostedConfigured &&
        (hostedChannel?.publishedUrl || hostedChannel?.destinationLabel)
        ? 'Ready'
        : 'Draft',
      hostedChannel?.publishedUrl ?? hostedPath,
    ),
    buildReadinessItem(
      'Review team',
      readinessRecord.reviewReady ? 'Ready' : 'Draft',
      project.reviewQueue.length > 0
        ? `${project.reviewQueue.length} reviewers in queue`
        : 'Assignments will appear when the review workflow is wired.',
    ),
    buildReadinessItem(
      'Publish path',
      readinessRecord.publishReady ? 'Ready' : 'Draft',
      readinessRecord.publishReady
        ? 'A publishable channel path is configured.'
        : 'Finish channel setup before handing Disco to a team.',
    ),
  ];
}

function buildReadinessItem(label: string, state: string, detail: string) {
  return {
    detail,
    label,
    state,
    tone:
      state.toLowerCase() === 'ready' || state.toLowerCase() === 'connected'
        ? 'live'
        : state.toLowerCase().includes('attention')
          ? 'attention'
          : 'draft',
  };
}

function resolveSubscriberSummary(
  project: CloudProject,
  hostedModel: HostedSurfaceModel,
) {
  const projectRecord = project as unknown as Record<string, unknown>;
  const subscribers =
    readArray(projectRecord, ['subscribers', 'audience'])?.length ?? 0;
  const subscriberCount =
    subscribers ||
    readNumber(projectRecord, ['subscriberCount']) ||
    readNumber(
      hostedModel.content.follow as unknown as Record<string, unknown>,
      ['subscriberCount', 'followers', 'followersCount'],
    );

  return [
    {
      label: 'Subscribers',
      value:
        subscriberCount !== undefined
          ? formatCompactNumber(subscriberCount)
          : 'Pending',
    },
    {
      label: 'Follow status',
      value: resolveFollowMeta(hostedModel) ?? 'Pending',
    },
    {
      label: 'Digest channels',
      value: String(
        project.channels.filter((channel) =>
          ['slack', 'discord', 'email-digest'].includes(channel.kind),
        ).length,
      ),
    },
  ];
}

function resolveAnalyticsSnapshot(
  analytics:
    | {
        pageViews: number;
        featuredLinkClicks: number;
        followSubmits: number;
        subscriptions: number;
        channelPublishes: number;
        deliverySuccesses: number;
        deliveryFailures: number;
      }
    | undefined,
) {
  return [
    {
      label: 'Views',
      value: analytics ? formatMetricValue(analytics.pageViews) : 'Pending',
    },
    {
      label: 'Follow submits',
      value: analytics ? formatMetricValue(analytics.followSubmits) : 'Pending',
    },
    {
      label: 'Deliveries',
      value: analytics
        ? `${analytics.deliverySuccesses}/${analytics.channelPublishes}`
        : 'Pending',
    },
  ];
}

function resolveDeliveryLogs(channel: CloudProject['channels'][number]) {
  const channelRecord = channel as unknown as Record<string, unknown>;
  const rawLogs = readArray(channelRecord, [
    'deliveryLogs',
    'logs',
    'deliveries',
  ]);

  if (rawLogs && rawLogs.length > 0) {
    return rawLogs
      .map((entry, index) => normalizeDeliveryLog(entry, index))
      .filter(Boolean)
      .slice(0, 2);
  }

  return [
    {
      title: channel.publishStatus ?? channel.status,
      detail: channel.lastPublishedAt
        ? `Last delivered ${formatDate(channel.lastPublishedAt)}`
        : 'Awaiting next publish run',
    },
  ];
}

function normalizeDeliveryLog(value: unknown, index: number) {
  const record = value as Record<string, unknown>;
  const title =
    readString(record, ['title', 'status', 'event']) ?? `Delivery ${index + 1}`;
  const detail =
    readString(record, ['detail', 'summary', 'message']) ??
    readString(record, ['at', 'timestamp']) ??
    'Channel delivery event';

  return { title, detail };
}

function formatMetricValue(value: number | undefined) {
  return value === undefined ? undefined : formatCompactNumber(value);
}

function readArray(
  record: Record<string, unknown>,
  keys: string[],
): unknown[] | undefined {
  for (const key of keys) {
    const value = record[key];
    if (Array.isArray(value)) {
      return value;
    }
  }

  return undefined;
}
