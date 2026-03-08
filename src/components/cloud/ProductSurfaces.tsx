import type { ReactNode } from 'react';

import type { HostedSurfaceModel } from '../../core/output';
import {
  deployProviderCatalog,
  repoProviderCatalog,
} from '../../core/providers';
import type { CloudProject } from '../../lib/types';
import { formatDate } from './date';

export function ProductSurfaces(props: {
  hostedChannel?: CloudProject['channels'][number];
  hostedModel: HostedSurfaceModel;
  hostedPath: string;
  hostedTitle: string;
  project: CloudProject;
  widgetCount: number;
  writebackCommitSha?: string;
  writebackMode?: string;
}) {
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
