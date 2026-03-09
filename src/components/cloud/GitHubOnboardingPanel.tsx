import { useEffect, useMemo, useState } from 'react';

import { canPerform } from '../../core/authorization';
import type {
  CloudProject,
  CloudViewerContext,
  GitHubAppOnboardingUpdate,
} from '../../lib/types';

export function GitHubOnboardingPanel(props: {
  onDiscoverGitHubRepositories: () => Promise<void>;
  mutating: boolean;
  onPrepareGitHubAppInstall: () => Promise<string | undefined>;
  onUpdateGitHubAppSettings: (
    payload: GitHubAppOnboardingUpdate,
  ) => Promise<void>;
  project: CloudProject;
  viewer: CloudViewerContext;
}) {
  const [status, setStatus] = useState(props.project.githubApp.status);
  const [accountLogin, setAccountLogin] = useState(
    props.project.githubApp.accountLogin ?? '',
  );
  const [accountType, setAccountType] = useState(
    props.project.githubApp.accountType ?? 'organization',
  );
  const [installationId, setInstallationId] = useState(
    props.project.githubApp.installationId ?? '',
  );
  const [repositorySelection, setRepositorySelection] = useState(
    props.project.githubApp.repositorySelection,
  );
  const [selectedRepositories, setSelectedRepositories] = useState(
    props.project.githubApp.selectedRepositories.join('\n'),
  );
  const [webhookStatus, setWebhookStatus] = useState(
    props.project.githubApp.webhookStatus,
  );

  useEffect(() => {
    setStatus(props.project.githubApp.status);
    setAccountLogin(props.project.githubApp.accountLogin ?? '');
    setAccountType(props.project.githubApp.accountType ?? 'organization');
    setInstallationId(props.project.githubApp.installationId ?? '');
    setRepositorySelection(props.project.githubApp.repositorySelection);
    setSelectedRepositories(
      props.project.githubApp.selectedRepositories.join('\n'),
    );
    setWebhookStatus(props.project.githubApp.webhookStatus);
  }, [props.project.githubApp]);

  const canManageSetup = canPerform(
    props.viewer.membership.role,
    'project.setup',
  );
  const githubEnabled = props.project.repository.provider === 'github';
  const selectedRepositoryCount = useMemo(
    () =>
      selectedRepositories
        .split('\n')
        .map((repository) => repository.trim())
        .filter(Boolean).length,
    [selectedRepositories],
  );
  const installLabel =
    status === 'installed'
      ? 'Installed'
      : status === 'installing'
        ? 'Install in progress'
        : status === 'attention'
          ? 'Needs attention'
          : status === 'ready-to-install'
            ? 'Ready to install'
            : 'Not configured';
  const webhookLabel =
    webhookStatus === 'ready'
      ? 'Webhook ready'
      : webhookStatus === 'missing'
        ? 'Webhook missing'
        : 'Webhook unknown';

  return (
    <section className="surface-grid surface-grid--foundation">
      <article className="writeback-card">
        <strong>GitHub App onboarding</strong>
        <p className="writeback-card__meta">
          Connect the Disco GitHub App so hosted sync, webhook automation, and
          repo-scoped writeback all point at the same installation context.
        </p>
        <div className="settings-form__actions">
          <span
            className={`channel-status-pill channel-status-pill--${statusTone(status)}`}
          >
            {installLabel}
          </span>
          <span
            className={`channel-status-pill channel-status-pill--${statusToneForWebhook(webhookStatus)}`}
          >
            {webhookLabel}
          </span>
        </div>
        {!githubEnabled ? (
          <p className="settings-form__status">
            Switch the repository provider to GitHub to activate hosted app
            onboarding.
          </p>
        ) : null}
        {props.project.githubApp.lastError ? (
          <p className="settings-form__status settings-form__status--attention">
            {props.project.githubApp.lastError}
          </p>
        ) : null}
        <form
          className="settings-form"
          onSubmit={(event) => {
            event.preventDefault();
            void props.onUpdateGitHubAppSettings({
              status,
              accountLogin,
              accountType,
              installationId,
              repositorySelection,
              selectedRepositories:
                repositorySelection === 'all'
                  ? []
                  : selectedRepositories
                      .split('\n')
                      .map((repository) => repository.trim())
                      .filter(Boolean),
              webhookStatus,
            });
          }}
        >
          <div className="settings-form__pair">
            <label className="settings-form__field">
              <span>Install status</span>
              <select
                disabled={!githubEnabled || !canManageSetup || props.mutating}
                onChange={(event) =>
                  setStatus(
                    event.target.value as NonNullable<
                      GitHubAppOnboardingUpdate['status']
                    >,
                  )
                }
                value={status}
              >
                <option value="ready-to-install">Ready to install</option>
                <option value="installing">Install in progress</option>
                <option value="installed">Installed</option>
                <option value="attention">Needs attention</option>
                <option value="not-configured">Not configured</option>
              </select>
            </label>
            <label className="settings-form__field">
              <span>Webhook status</span>
              <select
                disabled={!githubEnabled || !canManageSetup || props.mutating}
                onChange={(event) =>
                  setWebhookStatus(
                    event.target.value as NonNullable<
                      GitHubAppOnboardingUpdate['webhookStatus']
                    >,
                  )
                }
                value={webhookStatus}
              >
                <option value="missing">Missing</option>
                <option value="ready">Ready</option>
                <option value="unknown">Unknown</option>
              </select>
            </label>
          </div>
          <div className="settings-form__pair">
            <label className="settings-form__field">
              <span>GitHub account</span>
              <input
                disabled={!githubEnabled || !canManageSetup || props.mutating}
                onChange={(event) => setAccountLogin(event.target.value)}
                placeholder="acme-inc"
                type="text"
                value={accountLogin}
              />
            </label>
            <label className="settings-form__field">
              <span>Account type</span>
              <select
                disabled={!githubEnabled || !canManageSetup || props.mutating}
                onChange={(event) =>
                  setAccountType(
                    event.target.value as NonNullable<
                      GitHubAppOnboardingUpdate['accountType']
                    >,
                  )
                }
                value={accountType}
              >
                <option value="organization">Organization</option>
                <option value="user">User</option>
              </select>
            </label>
          </div>
          <div className="settings-form__pair">
            <label className="settings-form__field">
              <span>Installation ID</span>
              <input
                disabled={!githubEnabled || !canManageSetup || props.mutating}
                onChange={(event) => setInstallationId(event.target.value)}
                placeholder="12345678"
                type="text"
                value={installationId}
              />
            </label>
            <label className="settings-form__field">
              <span>Repository selection</span>
              <select
                disabled={!githubEnabled || !canManageSetup || props.mutating}
                onChange={(event) =>
                  setRepositorySelection(
                    event.target.value as NonNullable<
                      GitHubAppOnboardingUpdate['repositorySelection']
                    >,
                  )
                }
                value={repositorySelection}
              >
                <option value="selected">Selected repositories</option>
                <option value="all">All repositories</option>
              </select>
            </label>
          </div>
          <label className="settings-form__field">
            <span>Selected repositories</span>
            <textarea
              className="settings-form__textarea"
              disabled={
                !githubEnabled ||
                !canManageSetup ||
                props.mutating ||
                repositorySelection === 'all'
              }
              onChange={(event) => setSelectedRepositories(event.target.value)}
              placeholder="acme/web-app&#10;acme/marketing-site"
              rows={4}
              value={selectedRepositories}
            />
          </label>
          <div className="settings-form__actions">
            <button
              className="control-bar__button control-bar__button--ghost"
              disabled={!githubEnabled || !canManageSetup || props.mutating}
              onClick={() => {
                void props.onPrepareGitHubAppInstall().then((installUrl) => {
                  if (installUrl) {
                    window.open(installUrl, '_blank', 'noopener,noreferrer');
                  }
                });
              }}
              type="button"
            >
              Prepare install session
            </button>
            <button
              className="control-bar__button control-bar__button--ghost"
              disabled={
                !githubEnabled ||
                !canManageSetup ||
                props.mutating ||
                status !== 'installed' ||
                accountLogin.trim().length === 0
              }
              onClick={() => {
                void props.onDiscoverGitHubRepositories();
              }}
              type="button"
            >
              Discover repositories
            </button>
            <button
              className="control-bar__button control-bar__button--ghost"
              disabled={!githubEnabled || !canManageSetup || props.mutating}
              type="submit"
            >
              Save GitHub onboarding
            </button>
            {props.project.githubApp.installUrl ? (
              <a
                className="control-bar__button control-bar__button--ghost"
                href={props.project.githubApp.installUrl}
                rel="noreferrer"
                target="_blank"
              >
                Open install flow
              </a>
            ) : null}
            <span className="settings-form__status">
              {repositorySelection === 'all'
                ? 'This installation is configured for all repositories in the selected account.'
                : `${selectedRepositoryCount} selected repo${selectedRepositoryCount === 1 ? '' : 's'} will be available to Disco.`}
            </span>
            <span className="settings-form__status">
              {props.project.githubApp.callbackState
                ? `Prepared install callback at ${props.project.githubApp.installStartedAt ?? 'an unknown time'}.`
                : 'Prepare an install session before opening the GitHub App flow so Disco can verify the callback.'}
            </span>
            <span className="settings-form__status">
              {props.project.githubApp.lastSyncedAt
                ? `Repository discovery last synced at ${props.project.githubApp.lastSyncedAt}.`
                : 'Run repository discovery after install to prefill the repositories this GitHub App can access.'}
            </span>
          </div>
        </form>
      </article>
    </section>
  );
}

function statusTone(status: NonNullable<GitHubAppOnboardingUpdate['status']>) {
  if (status === 'installed') {
    return 'live';
  }

  if (status === 'installing' || status === 'ready-to-install') {
    return 'draft';
  }

  return 'attention';
}

function statusToneForWebhook(
  status: NonNullable<GitHubAppOnboardingUpdate['webhookStatus']>,
) {
  if (status === 'ready') {
    return 'live';
  }

  if (status === 'unknown') {
    return 'draft';
  }

  return 'attention';
}
