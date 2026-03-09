import { canPerform } from '../../core/authorization';
import type {
  CloudJobRecord,
  CloudProject,
  CloudViewerContext,
  WebhookDeliveryRecord,
} from '../../lib/types';

export function AutomationHealthPanel(props: {
  jobs: CloudJobRecord[];
  mutating: boolean;
  onBackfillHistory: () => Promise<void>;
  onRunAutomationJobs: () => Promise<void>;
  onTriggerGitHubWebhook: () => Promise<void>;
  project: CloudProject;
  viewer: CloudViewerContext;
  webhookDeliveries: WebhookDeliveryRecord[];
}) {
  const canOperateAutomation = canPerform(
    props.viewer.membership.role,
    'project.sync',
  );
  const canBackfill =
    canOperateAutomation &&
    props.project.repository.provider === 'github' &&
    props.project.repository.status === 'connected';
  const latestJobs = props.jobs.slice(0, 4);
  const latestDeliveries = props.webhookDeliveries.slice(0, 4);

  return (
    <section className="surface-grid surface-grid--foundation">
      <article className="writeback-card">
        <strong>Automation health</strong>
        <p className="writeback-card__meta">
          Webhook deliveries should enqueue work quickly, and queued jobs should
          run without requiring manual changelog generation.
        </p>
        <div className="settings-form__actions">
          <button
            className="control-bar__button control-bar__button--ghost"
            disabled={props.mutating || !canOperateAutomation}
            onClick={() => void props.onTriggerGitHubWebhook()}
            type="button"
          >
            Replay sample GitHub push
          </button>
          <button
            className="control-bar__button control-bar__button--ghost"
            disabled={
              props.mutating ||
              !canOperateAutomation ||
              props.jobs.every((job) => job.status !== 'queued')
            }
            onClick={() => void props.onRunAutomationJobs()}
            type="button"
          >
            Run queued jobs
          </button>
          <button
            className="control-bar__button control-bar__button--ghost"
            disabled={props.mutating || !canBackfill}
            onClick={() => void props.onBackfillHistory()}
            type="button"
          >
            Backfill 180d
          </button>
          <span className="settings-form__status">
            {props.project.githubApp.status === 'installed'
              ? canBackfill
                ? 'Installed GitHub projects can move from webhook delivery to queued work automatically, and you can scan older history when onboarding needs a deeper rebuild.'
                : 'Installed GitHub projects can move from webhook delivery to queued work automatically once the connected repository is ready.'
              : 'Finish GitHub onboarding first, then use this panel to inspect automation health.'}
          </span>
        </div>
        <div className="foundation-list">
          <AutomationCheckpoint
            detail={`${props.webhookDeliveries.length} recent delivery${props.webhookDeliveries.length === 1 ? '' : 'ies'}`}
            label="Webhook ingress"
            ready={props.webhookDeliveries.some(
              (delivery) => delivery.status === 'processed',
            )}
          />
          <AutomationCheckpoint
            detail={`${props.jobs.filter((job) => job.status === 'queued').length} queued job${props.jobs.filter((job) => job.status === 'queued').length === 1 ? '' : 's'}`}
            label="Background jobs"
            ready={props.jobs.some((job) => job.status === 'completed')}
          />
        </div>
      </article>

      <article className="writeback-card">
        <strong>Recent deliveries</strong>
        <p className="writeback-card__meta">
          GitHub deliveries should be idempotent, verifiable, and visible in the
          control plane.
        </p>
        {latestDeliveries.length === 0 ? (
          <p className="settings-form__status">
            No webhook deliveries yet. Replay a sample push to test the
            automation path locally.
          </p>
        ) : (
          <div className="channel-log-list">
            {latestDeliveries.map((delivery) => (
              <div className="channel-log-item" key={delivery.id}>
                <div>
                  <strong>{delivery.event}</strong>
                  <span>
                    {delivery.repository ?? 'Unknown repo'} •{' '}
                    {delivery.ref ?? 'No ref'}
                  </span>
                  <span>{delivery.note ?? 'Delivery received.'}</span>
                </div>
                <span
                  className={`channel-status-pill channel-status-pill--${statusTone(delivery.status)}`}
                >
                  {delivery.status.replace('_', ' ')}
                </span>
              </div>
            ))}
          </div>
        )}
      </article>

      <article className="writeback-card">
        <strong>Recent jobs</strong>
        <p className="writeback-card__meta">
          Queued work should move from delivery to project sync and draft
          generation without losing traceability.
        </p>
        {latestJobs.length === 0 ? (
          <p className="settings-form__status">
            No jobs are queued yet. Disco will list sync and draft generation
            jobs here once webhook automation is triggered.
          </p>
        ) : (
          <div className="channel-log-list">
            {latestJobs.map((job) => (
              <div className="channel-log-item" key={job.id}>
                <div>
                  <strong>{job.kind}</strong>
                  <span>{job.summary}</span>
                  <span>
                    {job.deliveryId
                      ? `Delivery ${job.deliveryId}`
                      : 'Manual job'}
                  </span>
                </div>
                <span
                  className={`channel-status-pill channel-status-pill--${statusTone(job.status)}`}
                >
                  {job.status.replace('_', ' ')}
                </span>
              </div>
            ))}
          </div>
        )}
      </article>
    </section>
  );
}

function AutomationCheckpoint(props: {
  detail: string;
  label: string;
  ready: boolean;
}) {
  return (
    <div className="foundation-item">
      <div>
        <strong>{props.label}</strong>
        <span>{props.detail}</span>
      </div>
      <span
        className={`channel-status-pill channel-status-pill--${props.ready ? 'live' : 'attention'}`}
      >
        {props.ready ? 'ready' : 'needs attention'}
      </span>
    </div>
  );
}

function statusTone(status: string) {
  if (
    status === 'processed' ||
    status === 'completed' ||
    status === 'verified'
  ) {
    return 'live';
  }

  if (status === 'queued' || status === 'received' || status === 'running') {
    return 'draft';
  }

  return 'attention';
}
