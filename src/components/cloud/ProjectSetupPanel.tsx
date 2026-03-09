import { useEffect, useState } from 'react';

import { canPerform } from '../../core/authorization';
import type {
  CloudProject,
  CloudViewerContext,
  ProjectChannelUpdate,
  ProjectEnvironmentUpdate,
  RepositoryConnectionUpdate,
} from '../../lib/types';

export function ProjectSetupPanel(props: {
  mutating: boolean;
  onMarkChannelsConfigured: () => Promise<void>;
  onUpdateChannelCredentials: (payload: {
    id: string;
    secretValue?: string;
    clear?: boolean;
  }) => Promise<void>;
  onMarkDeployConfigured: () => Promise<void>;
  onMarkRepositoryConnected: () => Promise<void>;
  onUpdateChannelSettings: (payload: ProjectChannelUpdate) => Promise<void>;
  onUpdateDeploySettings: (payload: ProjectEnvironmentUpdate) => Promise<void>;
  onUpdateRepositorySettings: (
    payload: RepositoryConnectionUpdate,
  ) => Promise<void>;
  project: CloudProject;
  viewer: CloudViewerContext;
}) {
  const [repoProvider, setRepoProvider] = useState(
    props.project.repository.provider,
  );
  const [repoOwner, setRepoOwner] = useState(props.project.repository.owner);
  const [repoName, setRepoName] = useState(props.project.repository.name);
  const [repoBranch, setRepoBranch] = useState(props.project.repository.branch);
  const [deployProvider, setDeployProvider] = useState(
    props.project.environments[0]?.provider ?? 'none',
  );
  const [environmentName, setEnvironmentName] = useState(
    props.project.environments[0]?.name ?? 'Production',
  );
  const [channelDestinations, setChannelDestinations] = useState(() =>
    createChannelDestinations(props.project),
  );
  const [channelSecrets, setChannelSecrets] = useState<Record<string, string>>(
    {},
  );
  const canManageSetup = canPerform(
    props.viewer.membership.role,
    'project.setup',
  );
  const setupStatus = props.project.projectSetup;
  const githubReady =
    props.project.repository.provider === 'github' &&
    props.project.githubApp.status === 'installed' &&
    props.project.githubApp.webhookStatus === 'ready';

  useEffect(() => {
    setRepoProvider(props.project.repository.provider);
    setRepoOwner(props.project.repository.owner);
    setRepoName(props.project.repository.name);
    setRepoBranch(props.project.repository.branch);
    setDeployProvider(props.project.environments[0]?.provider ?? 'none');
    setEnvironmentName(props.project.environments[0]?.name ?? 'Production');
    setChannelDestinations(createChannelDestinations(props.project));
    setChannelSecrets({});
  }, [props.project]);
  const configurableChannels = props.project.channels.filter(
    (channel) =>
      channel.kind === 'slack' ||
      channel.kind === 'discord' ||
      channel.kind === 'email-digest',
  );

  return (
    <section className="surface-grid surface-grid--foundation">
      <article className="writeback-card">
        <strong>Repository setup</strong>
        <p className="writeback-card__meta">
          Point Disco at the real repo it should sync, review, and write back
          to.
        </p>
        <form
          className="settings-form"
          onSubmit={(event) => {
            event.preventDefault();
            void props.onUpdateRepositorySettings({
              provider: repoProvider,
              owner: repoOwner,
              name: repoName,
              branch: repoBranch,
            });
          }}
        >
          <div className="settings-form__pair">
            <label className="settings-form__field">
              <span>Provider</span>
              <select
                disabled={!canManageSetup || props.mutating}
                onChange={(event) =>
                  setRepoProvider(
                    (event.target
                      .value as RepositoryConnectionUpdate['provider']) ??
                      'github',
                  )
                }
                value={repoProvider}
              >
                <option value="github">GitHub</option>
                <option value="gitlab">GitLab</option>
                <option value="local">Local</option>
              </select>
            </label>
            <label className="settings-form__field">
              <span>Default branch</span>
              <input
                disabled={!canManageSetup || props.mutating}
                onChange={(event) => setRepoBranch(event.target.value)}
                type="text"
                value={repoBranch}
              />
            </label>
          </div>
          <div className="settings-form__pair">
            <label className="settings-form__field">
              <span>Owner</span>
              <input
                disabled={!canManageSetup || props.mutating}
                onChange={(event) => setRepoOwner(event.target.value)}
                type="text"
                value={repoOwner}
              />
            </label>
            <label className="settings-form__field">
              <span>Repository</span>
              <input
                disabled={!canManageSetup || props.mutating}
                onChange={(event) => setRepoName(event.target.value)}
                type="text"
                value={repoName}
              />
            </label>
          </div>
          <div className="settings-form__actions">
            <button
              className="control-bar__button control-bar__button--ghost"
              disabled={props.mutating || !canManageSetup}
              type="submit"
            >
              Save repository settings
            </button>
            <button
              className="control-bar__button control-bar__button--ghost"
              disabled={
                props.mutating || setupStatus.repoConnected || !canManageSetup
              }
              onClick={() => void props.onMarkRepositoryConnected()}
              type="button"
            >
              {setupStatus.repoConnected
                ? 'Repository connected'
                : 'Confirm repo connection'}
            </button>
          </div>
        </form>
      </article>

      <article className="writeback-card">
        <strong>Deploy setup</strong>
        <p className="writeback-card__meta">
          Choose how Disco should reason about shipped-state accuracy for this
          project.
        </p>
        <form
          className="settings-form"
          onSubmit={(event) => {
            event.preventDefault();
            void props.onUpdateDeploySettings({
              id: props.project.environments[0]?.id,
              name: environmentName,
              provider: deployProvider,
            });
          }}
        >
          <div className="settings-form__pair">
            <label className="settings-form__field">
              <span>Deploy provider</span>
              <select
                disabled={!canManageSetup || props.mutating}
                onChange={(event) =>
                  setDeployProvider(
                    (event.target
                      .value as ProjectEnvironmentUpdate['provider']) ?? 'none',
                  )
                }
                value={deployProvider}
              >
                <option value="none">Git inferred only</option>
                <option value="vercel">Vercel</option>
                <option value="render">Render</option>
                <option value="generic">Generic webhook</option>
              </select>
            </label>
            <label className="settings-form__field">
              <span>Environment</span>
              <input
                disabled={!canManageSetup || props.mutating}
                onChange={(event) => setEnvironmentName(event.target.value)}
                type="text"
                value={environmentName}
              />
            </label>
          </div>
          <div className="settings-form__actions">
            <button
              className="control-bar__button control-bar__button--ghost"
              disabled={props.mutating || !canManageSetup}
              type="submit"
            >
              Save deploy settings
            </button>
            <button
              className="control-bar__button control-bar__button--ghost"
              disabled={
                props.mutating ||
                setupStatus.deployConfigured ||
                !canManageSetup
              }
              onClick={() => void props.onMarkDeployConfigured()}
              type="button"
            >
              {setupStatus.deployConfigured
                ? 'Deploy configured'
                : 'Confirm deploy setup'}
            </button>
          </div>
        </form>
      </article>

      <article className="writeback-card">
        <strong>Distribution destinations</strong>
        <p className="writeback-card__meta">
          Configure where Disco should send notification-ready updates after
          approval.
        </p>
        <div className="settings-form__stack">
          {configurableChannels.map((channel) => (
            <div className="settings-form__stack" key={channel.id}>
              <div className="settings-form__pair">
                <label className="settings-form__field">
                  <span>{channel.label}</span>
                  <input
                    disabled={!canManageSetup || props.mutating}
                    onChange={(event) =>
                      setChannelDestinations((current) => ({
                        ...current,
                        [channel.id]: event.target.value,
                      }))
                    }
                    placeholder={resolveChannelPlaceholder(channel.kind)}
                    type="text"
                    value={channelDestinations[channel.id] ?? ''}
                  />
                </label>
                <button
                  className="control-bar__button control-bar__button--ghost"
                  disabled={props.mutating || !canManageSetup}
                  onClick={() =>
                    void props.onUpdateChannelSettings({
                      id: channel.id,
                      destinationLabel: channelDestinations[channel.id] ?? '',
                    })
                  }
                  type="button"
                >
                  Save {channel.label}
                </button>
              </div>
              {channel.kind === 'slack' ||
              channel.kind === 'discord' ||
              channel.kind === 'email-digest' ? (
                <div className="settings-form__pair">
                  <label className="settings-form__field">
                    <span>
                      {channel.kind === 'email-digest'
                        ? 'Provider token'
                        : 'Secure webhook'}
                    </span>
                    <input
                      disabled={!canManageSetup || props.mutating}
                      onChange={(event) =>
                        setChannelSecrets((current) => ({
                          ...current,
                          [channel.id]: event.target.value,
                        }))
                      }
                      placeholder={resolveChannelSecretPlaceholder(
                        channel.kind,
                      )}
                      type="password"
                      value={channelSecrets[channel.id] ?? ''}
                    />
                  </label>
                  <button
                    className="control-bar__button control-bar__button--ghost"
                    disabled={
                      props.mutating ||
                      !canManageSetup ||
                      !(channelSecrets[channel.id]?.trim().length ?? 0)
                    }
                    onClick={() =>
                      void props
                        .onUpdateChannelCredentials({
                          id: channel.id,
                          secretValue: channelSecrets[channel.id] ?? '',
                        })
                        .then(() =>
                          setChannelSecrets((current) => ({
                            ...current,
                            [channel.id]: '',
                          })),
                        )
                    }
                    type="button"
                  >
                    Save credential
                  </button>
                  {channel.credentialStatus === 'configured' ? (
                    <button
                      className="control-bar__button control-bar__button--ghost"
                      disabled={props.mutating || !canManageSetup}
                      onClick={() =>
                        void props.onUpdateChannelCredentials({
                          id: channel.id,
                          clear: true,
                        })
                      }
                      type="button"
                    >
                      Clear credential
                    </button>
                  ) : null}
                </div>
              ) : null}
              <span className="settings-form__status">
                {resolveCredentialStatus(channel)}
              </span>
            </div>
          ))}
        </div>
      </article>

      <article className="writeback-card">
        <strong>Launch readiness</strong>
        <p className="writeback-card__meta">
          Disco is sellable when setup, review, and distribution are all ready
          for a real team flow.
        </p>
        <div className="foundation-list">
          <SetupCheckpoint
            detail={
              props.project.repository.provider === 'github'
                ? `${props.project.githubApp.accountLogin ?? 'Choose an account'} • ${props.project.githubApp.repositorySelection === 'all' ? 'all repos' : 'selected repos'}`
                : 'Hosted automation is GitHub-first.'
            }
            label="GitHub App ready"
            ready={githubReady}
          />
          <SetupCheckpoint
            detail={`${props.project.repository.owner}/${props.project.repository.name}`}
            label="Repository connected"
            ready={setupStatus.repoConnected}
          />
          <SetupCheckpoint
            detail={`${environmentName} via ${deployProvider}`}
            label="Deploy mode configured"
            ready={setupStatus.deployConfigured}
          />
          <SetupCheckpoint
            detail="Hosted page, feed, widget, and notifications can be published."
            label="Channels ready"
            ready={setupStatus.publishReady}
          />
        </div>
        <div className="settings-form__actions">
          <button
            className="control-bar__button control-bar__button--ghost"
            disabled={
              props.mutating || setupStatus.publishReady || !canManageSetup
            }
            onClick={() => void props.onMarkChannelsConfigured()}
            type="button"
          >
            {setupStatus.publishReady
              ? 'Channels ready'
              : 'Confirm channel setup'}
          </button>
          <span className="settings-form__status">
            {canManageSetup
              ? 'These checkpoints power Disco’s first-run onboarding.'
              : 'A publisher or admin must finish setup.'}
          </span>
        </div>
      </article>
    </section>
  );
}

function SetupCheckpoint(props: {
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
        {props.ready ? 'ready' : 'needs setup'}
      </span>
    </div>
  );
}

function createChannelDestinations(project: CloudProject) {
  return Object.fromEntries(
    project.channels.map((channel) => [
      channel.id,
      channel.destinationLabel ?? '',
    ]),
  );
}

function resolveChannelPlaceholder(
  kind: CloudProject['channels'][number]['kind'],
) {
  if (kind === 'slack') {
    return '#product-updates or Slack webhook label';
  }

  if (kind === 'discord') {
    return 'Discord community updates';
  }

  return 'Digest audience or internal mailing list';
}

function resolveChannelSecretPlaceholder(
  kind: CloudProject['channels'][number]['kind'],
) {
  if (kind === 'email-digest') {
    return 'Email delivery provider token';
  }

  return kind === 'slack'
    ? 'https://hooks.slack.com/services/...'
    : 'https://discord.com/api/webhooks/...';
}

function resolveCredentialStatus(channel: CloudProject['channels'][number]) {
  if (
    channel.kind !== 'slack' &&
    channel.kind !== 'discord' &&
    channel.kind !== 'email-digest'
  ) {
    return 'No secure credential required for this surface.';
  }

  if (channel.credentialStatus === 'configured') {
    const endpoint = channel.credentialEndpointHint ?? 'stored credential';
    const owner = channel.credentialUpdatedBy
      ? ` by ${channel.credentialUpdatedBy}`
      : '';
    return `Secure credential configured${owner} (${endpoint}).`;
  }

  if (channel.credentialStatus === 'invalid') {
    return 'The last secure credential failed validation and needs attention.';
  }

  return 'A secure credential is required before Disco can deliver this channel.';
}
