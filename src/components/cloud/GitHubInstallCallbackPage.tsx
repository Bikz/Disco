import { useEffect, useState } from 'react';

import type { CloudProject } from '../../lib/types';

export function GitHubInstallCallbackPage(props: {
  project: CloudProject;
  onCompleteInstall: (payload: {
    state?: string;
    installation_id?: string;
  }) => Promise<void>;
}) {
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>(
    'loading',
  );
  const [message, setMessage] = useState(
    'Validating the GitHub App install callback...',
  );

  useEffect(() => {
    const search = new URLSearchParams(window.location.search);
    const state = search.get('state') ?? undefined;
    const installationId = search.get('installation_id') ?? undefined;

    if (!state || !installationId) {
      setStatus('error');
      setMessage(
        'GitHub did not return the installation details Disco expected. Try starting the install flow again from the dashboard.',
      );
      return;
    }

    void props
      .onCompleteInstall({
        state,
        installation_id: installationId,
      })
      .then(() => {
        setStatus('success');
        setMessage(
          'GitHub App installation recorded. You can head back to the dashboard and continue setup.',
        );
      })
      .catch((error: unknown) => {
        setStatus('error');
        setMessage(
          error instanceof Error
            ? error.message
            : 'Disco could not record the GitHub App callback.',
        );
      });
  }, [props]);

  return (
    <main className="shell shell--auth">
      <div className="background-orbit background-orbit--left" />
      <div className="background-orbit background-orbit--right" />
      <section className="hero auth-hero">
        <div className="hero__grid">
          <div>
            <span className="hero__eyebrow">GitHub install callback</span>
            <h1>Finishing the Disco install flow</h1>
            <p className="hero__body">{message}</p>
            <p className="hero__body">
              Project: <strong>{props.project.name}</strong>
            </p>
            <div className="control-bar">
              <a className="control-bar__link" href="/">
                Return to dashboard
              </a>
            </div>
          </div>

          <article className="auth-card">
            <span className="auth-card__eyebrow">
              {status === 'loading'
                ? 'Working'
                : status === 'success'
                  ? 'Ready'
                  : 'Needs attention'}
            </span>
            <strong>
              {status === 'loading'
                ? 'Syncing install state'
                : status === 'success'
                  ? 'Install callback captured'
                  : 'Callback validation failed'}
            </strong>
            <p>
              {status === 'success'
                ? 'Disco stored the installation metadata and updated the onboarding state.'
                : status === 'loading'
                  ? 'Please wait while Disco verifies the callback state and records the installation.'
                  : 'Start a fresh install session from the GitHub onboarding panel and retry the callback.'}
            </p>
          </article>
        </div>
      </section>
    </main>
  );
}
