import type { CloudProject, CloudSnapshot, DiscoFeed } from '../../lib/types';
import { formatDate } from './date';

export function ControlPlanePanel(props: {
  apiStatus: 'loading' | 'connected' | 'fallback';
  feed: DiscoFeed;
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
