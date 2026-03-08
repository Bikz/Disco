import type { HostedSurfaceModel } from '../../core/output';
import type { CloudProject, CloudSnapshot, DiscoFeed } from '../../lib/types';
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
