import { type ReactNode, startTransition, useEffect, useState } from 'react';

import { UpdateCard } from './components/UpdateCard';
import {
  approveCloudDraft,
  fetchCloudSnapshot,
  generateCloudDraft,
  sendDeployEvent,
  syncCloudProject,
} from './core/cloud-client';
import {
  buildHostedSurfaceModel,
  buildWidgetSurfaceModel,
} from './core/output';
import { deployProviderCatalog, repoProviderCatalog } from './core/providers';
import { discoCloudProject, discoFeed } from './data/disco-cloud';
import type { CloudProject, CloudSnapshot, DiscoFeed } from './lib/types';

export default function App() {
  const [feed, setFeed] = useState<DiscoFeed>(discoFeed);
  const [project, setProject] = useState<CloudProject>(discoCloudProject);
  const [apiStatus, setApiStatus] = useState<
    'loading' | 'connected' | 'fallback'
  >('loading');
  const [mutating, setMutating] = useState(false);
  const [writeback, setWriteback] = useState<CloudSnapshot['writeback']>();

  useEffect(() => {
    let cancelled = false;

    fetchCloudSnapshot()
      .then((snapshot) => {
        if (cancelled) {
          return;
        }

        startTransition(() => {
          setFeed(snapshot.feed);
          setProject(snapshot.project);
          setWriteback(snapshot.writeback);
          setApiStatus('connected');
        });
      })
      .catch(() => {
        if (cancelled) {
          return;
        }

        setApiStatus('fallback');
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const hostedModel = buildHostedSurfaceModel(feed);
  const widgetModel = buildWidgetSurfaceModel(feed);
  const latestDraft = project.drafts[0];

  return (
    <main className="shell">
      <div className="background-orbit background-orbit--left" />
      <div className="background-orbit background-orbit--right" />

      <section className="hero page-header">
        <span className="hero__eyebrow">Disco Cloud</span>
        <div className="hero__grid">
          <div>
            <p className="hero__kicker">
              The mintlify pattern, rebuilt for changelogs.
            </p>
            <h1>Ship once. Publish everywhere.</h1>
            <p className="hero__body">
              Disco turns Git and deploy history into reviewable, publishable
              changelogs. The open-source core stays Git-native. The hosted
              layer handles preview, approval, hosted pages, embeds, and
              distribution.
            </p>
            <div className="hero__metrics">
              <MetricCard label="Workspaces" value="Git-backed" />
              <MetricCard
                label="Deploy accuracy"
                value={feed.overview.shippedAccuracy}
              />
              <MetricCard
                label="Channels"
                value={`${project.channels.length} live surfaces`}
              />
            </div>
          </div>

          <aside className="hero__panel">
            <span className="hero__panel-label">Control plane</span>
            <h2>{project.name}</h2>
            <p>
              Connected to {project.repository.provider} on{' '}
              {project.repository.branch}. Drafts are reviewed in app and
              written back to Git before publish.
            </p>
            <div className="signal-strip">
              <SignalRow
                title="Repo connection"
                detail={`${project.repository.owner}/${project.repository.name}`}
              />
              <SignalRow
                title="Environment"
                detail={`${project.environments[0]?.name} via ${project.environments[0]?.provider}`}
              />
              <SignalRow title="Review mode" detail={feed.project.reviewMode} />
            </div>
            <div className="control-bar">
              <button
                disabled={mutating}
                onClick={() => mutate(async () => syncCloudProject())}
                type="button"
              >
                Sync project
              </button>
              <button
                disabled={mutating}
                onClick={() =>
                  mutate(async () =>
                    sendDeployEvent({
                      provider: 'vercel',
                      environment: 'production',
                      commitHash: feed.entries[0]?.sources[0]?.hash,
                    }),
                  )
                }
                type="button"
              >
                Ingest deploy
              </button>
              <button
                disabled={mutating}
                onClick={() => mutate(async () => generateCloudDraft())}
                type="button"
              >
                Generate draft
              </button>
            </div>
            <p className="hero__footnote">
              API status:{' '}
              {apiStatus === 'connected' ? 'live backend' : apiStatus}
            </p>
            <div className="signal-strip">
              <SignalRow
                title="Latest draft"
                detail={latestDraft ? latestDraft.title : 'No pending drafts'}
              />
              <SignalRow
                title="Latest publish"
                detail={
                  feed.project.publishedAt
                    ? formatDate(feed.project.publishedAt)
                    : 'Not published yet'
                }
              />
              {latestDraft ? (
                <button
                  className="control-bar__button control-bar__button--ghost"
                  disabled={mutating}
                  onClick={() =>
                    mutate(async () => approveCloudDraft(latestDraft.id))
                  }
                  type="button"
                >
                  Approve latest draft
                </button>
              ) : null}
            </div>
            {writeback ? (
              <div className="writeback-card">
                <strong>Writeback result</strong>
                <span>Branch: {writeback.branch}</span>
                <span>Commit: {writeback.commitSha ?? 'No new commit'}</span>
                <span>Published: {formatDate(writeback.publishedAt)}</span>
                <div className="chip-row">
                  {writeback.writtenPaths.map((entryPath) => (
                    <span className="theme-chip" key={entryPath}>
                      {entryPath.split('/').at(-1) ?? entryPath}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
          </aside>
        </div>
      </section>

      <section className="section-heading">
        <div>
          <span className="section-heading__eyebrow">Product surfaces</span>
          <h2>From repo signal to customer story</h2>
          <p>
            Disco now models the hosted control plane, provider abstractions,
            and the public outputs teams actually ship.
          </p>
        </div>
        <div className="console">
          <div className="console__header">
            <span>Command line</span>
            <span>Stable entrypoints</span>
          </div>
          <div className="console__body">
            {[
              'disco init',
              'disco generate',
              'disco preview',
              'disco publish',
              'disco backfill',
              'disco validate-config',
              'disco webhook deliver',
            ].map((command, index) => (
              <div className="console__line" key={command}>
                <span>{String(index + 1).padStart(2, '0')}</span>
                <span>{command}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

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
            {project.drafts.map((draft) => (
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
          <div className="channel-grid">
            {project.channels.map((channel) => (
              <article
                className={`channel-card channel-card--${channel.status}`}
                key={channel.id}
              >
                <strong>{channel.label}</strong>
                <span>{channel.kind}</span>
              </article>
            ))}
          </div>
          <div className="widget-preview">
            <strong>{hostedModel.hero.title}</strong>
            <span>{widgetModel.count} embeddable entries ready</span>
          </div>
        </Panel>
      </section>

      <section className="section-heading">
        <div>
          <span className="section-heading__eyebrow">Review queue</span>
          <h2>Latest customer-facing output</h2>
          <p>
            This preview is still powered by the generated feed, but the UI now
            frames it as one outcome of the broader Disco platform.
          </p>
        </div>
        <div className="review-summary">
          {project.reviewQueue.map((decision) => (
            <div className="review-summary__item" key={decision.id}>
              <strong>{decision.reviewer}</strong>
              <span>{decision.state.replace('_', ' ')}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="timeline">
        {feed.entries.slice(0, 6).map((entry) => (
          <UpdateCard entry={entry} key={entry.id} />
        ))}
      </section>
    </main>
  );

  async function mutate(fn: () => Promise<CloudSnapshot>) {
    setMutating(true);

    try {
      const snapshot = await fn();
      setFeed(snapshot.feed);
      setProject(snapshot.project);
      setWriteback(snapshot.writeback);
      setApiStatus('connected');
    } catch {
      setApiStatus('fallback');
    } finally {
      setMutating(false);
    }
  }
}

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <article className="metric-card">
      <span>{label}</span>
      <strong>{value}</strong>
    </article>
  );
}

function SignalRow({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="signal-strip__item">
      <strong className="signal-strip__title">{title}</strong>
      <span className="signal-strip__detail">{detail}</span>
    </div>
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

function formatDate(value: string) {
  return new Intl.DateTimeFormat('en', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(value));
}
