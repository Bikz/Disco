import { useEffect, useState } from 'react';

import type { HostedSurfaceModel } from '../../core/output';
import type {
  CloudProject,
  CloudSnapshot,
  DiscoFeed,
  HostedPageSettingsUpdate,
} from '../../lib/types';
import { formatDate } from './date';

export function ControlPlanePanel(props: {
  apiStatus: 'loading' | 'connected' | 'fallback';
  feed: DiscoFeed;
  hostedChannel?: CloudProject['channels'][number];
  hostedModel: HostedSurfaceModel;
  hostedPath: string;
  latestDraft: CloudProject['drafts'][number] | undefined;
  mutating: boolean;
  project: CloudProject;
  writeback: CloudSnapshot['writeback'];
  onApproveLatestDraft: () => Promise<void>;
  onGenerateDraft: () => Promise<void>;
  onIngestDeploy: () => Promise<void>;
  onSyncProject: () => Promise<void>;
  onUpdateHostedSettings: (payload: HostedPageSettingsUpdate) => Promise<void>;
}) {
  const [customDomain, setCustomDomain] = useState(
    props.hostedModel.publishing.customDomain ?? '',
  );
  const [subdomain, setSubdomain] = useState(
    props.hostedModel.publishing.subdomain ?? '',
  );
  const [wordmark, setWordmark] = useState(props.hostedModel.branding.wordmark);
  const [heroTitle, setHeroTitle] = useState(props.hostedModel.hero.title);
  const [heroSummary, setHeroSummary] = useState(
    props.hostedModel.hero.summary,
  );
  const [accentTone, setAccentTone] = useState(
    props.hostedModel.theme.accentTone,
  );
  const [surfaceTone, setSurfaceTone] = useState(
    props.hostedModel.theme.surfaceTone,
  );
  const [density, setDensity] = useState(props.hostedModel.theme.density);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>(
    'idle',
  );

  useEffect(() => {
    setCustomDomain(props.hostedModel.publishing.customDomain ?? '');
    setSubdomain(props.hostedModel.publishing.subdomain ?? '');
    setWordmark(props.hostedModel.branding.wordmark);
    setHeroTitle(props.hostedModel.hero.title);
    setHeroSummary(props.hostedModel.hero.summary);
    setAccentTone(props.hostedModel.theme.accentTone);
    setSurfaceTone(props.hostedModel.theme.surfaceTone);
    setDensity(props.hostedModel.theme.density);
    setSaveState('idle');
  }, [props.hostedModel]);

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
    <aside className="hero__panel">
      <span className="hero__panel-label">Control plane</span>
      <h2>{props.project.name}</h2>
      <p>
        Connected to {props.project.repository.provider} on{' '}
        {props.project.repository.branch}. Drafts are reviewed in app and
        written back to Git before publish.
      </p>
      <div className="signal-strip">
        <SignalRow
          title="Repo connection"
          detail={`${props.project.repository.owner}/${props.project.repository.name}`}
        />
        <SignalRow
          title="Environment"
          detail={`${props.project.environments[0]?.name} via ${props.project.environments[0]?.provider}`}
        />
        <SignalRow title="Review mode" detail={props.feed.project.reviewMode} />
      </div>
      <div className="hosted-identity-card">
        <div className="hosted-identity-card__topline">
          <div className="hosted-logo-lockup">
            <span
              aria-hidden="true"
              className="hosted-logo-badge hosted-logo-badge--compact"
            >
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
        <div className="hosted-domain-list">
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
      </div>
      <form
        className="settings-form"
        onSubmit={(event) => {
          event.preventDefault();
          void saveHostedSettings();
        }}
      >
        <div className="settings-form__grid">
          <label className="settings-form__field">
            <span>Custom domain</span>
            <input
              onChange={(event) => setCustomDomain(event.target.value)}
              placeholder="updates.acme.com"
              type="text"
              value={customDomain}
            />
          </label>
          <label className="settings-form__field">
            <span>Disco subdomain</span>
            <input
              onChange={(event) => setSubdomain(event.target.value)}
              placeholder="acme"
              type="text"
              value={subdomain}
            />
          </label>
          <label className="settings-form__field">
            <span>Wordmark</span>
            <input
              onChange={(event) => setWordmark(event.target.value)}
              placeholder="Acme Cloud"
              type="text"
              value={wordmark}
            />
          </label>
          <label className="settings-form__field">
            <span>Hero title</span>
            <input
              onChange={(event) => setHeroTitle(event.target.value)}
              placeholder="What shipped in Acme"
              type="text"
              value={heroTitle}
            />
          </label>
          <label className="settings-form__field">
            <span>Accent tone</span>
            <select
              onChange={(event) =>
                setAccentTone(
                  event.target.value as 'cyan' | 'lime' | 'peach' | 'rose',
                )
              }
              value={accentTone}
            >
              <option value="cyan">Cyan</option>
              <option value="lime">Lime</option>
              <option value="peach">Peach</option>
              <option value="rose">Rose</option>
            </select>
          </label>
          <label className="settings-form__field">
            <span>Surface tone</span>
            <select
              onChange={(event) =>
                setSurfaceTone(event.target.value as 'glass' | 'ink')
              }
              value={surfaceTone}
            >
              <option value="glass">Glass</option>
              <option value="ink">Ink</option>
            </select>
          </label>
          <label className="settings-form__field">
            <span>Density</span>
            <select
              onChange={(event) =>
                setDensity(event.target.value as 'airy' | 'compact')
              }
              value={density}
            >
              <option value="airy">Airy</option>
              <option value="compact">Compact</option>
            </select>
          </label>
        </div>
        <label className="settings-form__field">
          <span>Hero summary</span>
          <textarea
            onChange={(event) => setHeroSummary(event.target.value)}
            placeholder="Reviewed customer-facing updates generated from shipped code."
            rows={3}
            value={heroSummary}
          />
        </label>
        <div className="settings-form__actions">
          <button
            className="control-bar__button control-bar__button--ghost"
            disabled={props.mutating || saveState === 'saving'}
            type="submit"
          >
            {saveState === 'saving'
              ? 'Saving hosted settings...'
              : 'Save hosted settings'}
          </button>
          <span className="settings-form__status">
            {saveState === 'saved'
              ? 'Saved to Disco Cloud state'
              : 'Persisted locally in Disco Cloud state'}
          </span>
        </div>
      </form>
      <div className="control-bar">
        <a className="control-bar__link" href={props.hostedPath}>
          Open hosted page
        </a>
        <button
          disabled={props.mutating}
          onClick={() => void props.onSyncProject()}
          type="button"
        >
          Sync project
        </button>
        <button
          disabled={props.mutating}
          onClick={() => void props.onIngestDeploy()}
          type="button"
        >
          Ingest deploy
        </button>
        <button
          disabled={props.mutating}
          onClick={() => void props.onGenerateDraft()}
          type="button"
        >
          Generate draft
        </button>
      </div>
      <p className="hero__footnote">
        API status:{' '}
        {props.apiStatus === 'connected' ? 'live backend' : props.apiStatus}
      </p>
      <div className="signal-strip">
        <SignalRow
          title="Latest draft"
          detail={
            props.latestDraft ? props.latestDraft.title : 'No pending drafts'
          }
        />
        <SignalRow
          title="Latest publish"
          detail={
            props.feed.project.publishedAt
              ? formatDate(props.feed.project.publishedAt)
              : 'Not published yet'
          }
        />
        {props.latestDraft ? (
          <button
            className="control-bar__button control-bar__button--ghost"
            disabled={props.mutating}
            onClick={() => void props.onApproveLatestDraft()}
            type="button"
          >
            Approve latest draft
          </button>
        ) : null}
      </div>
      {props.writeback ? (
        <div className="writeback-card">
          <strong>Writeback result</strong>
          <span>Mode: {props.writeback.strategy.replace('-', ' ')}</span>
          <span>
            Branch:{' '}
            {props.writeback.branchUrl ? (
              <a
                className="source-link"
                href={props.writeback.branchUrl}
                rel="noreferrer"
                target="_blank"
              >
                {props.writeback.branch}
              </a>
            ) : (
              props.writeback.branch
            )}
          </span>
          <span>
            Commit:{' '}
            {props.writeback.commitSha ? (
              props.writeback.commitUrl ? (
                <a
                  className="source-link"
                  href={props.writeback.commitUrl}
                  rel="noreferrer"
                  target="_blank"
                >
                  {props.writeback.commitSha.slice(0, 7)}
                </a>
              ) : (
                props.writeback.commitSha.slice(0, 7)
              )
            ) : (
              'No new commit'
            )}
          </span>
          <span>Published: {formatDate(props.writeback.publishedAt)}</span>
          <div className="chip-row">
            {props.writeback.writtenPaths.map((entryPath) => (
              <span className="theme-chip" key={entryPath}>
                {entryPath.split('/').at(-1) ?? entryPath}
              </span>
            ))}
          </div>
        </div>
      ) : null}
    </aside>
  );

  async function saveHostedSettings() {
    setSaveState('saving');

    try {
      await props.onUpdateHostedSettings({
        customDomain,
        subdomain,
        hero: {
          title: heroTitle,
          summary: heroSummary,
        },
        branding: {
          wordmark,
        },
        theme: {
          accentTone,
          surfaceTone,
          density,
        },
      });
      setSaveState('saved');
    } finally {
      setTimeout(() => {
        setSaveState((current) => (current === 'saved' ? 'idle' : current));
      }, 1500);
    }
  }
}

function SignalRow({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="signal-strip__item">
      <strong className="signal-strip__title">{title}</strong>
      <span className="signal-strip__detail">{detail}</span>
    </div>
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
