import { useEffect, useState } from 'react';

import type { CloudRole, DiscoAuthSession } from '../../lib/types';

interface AuthGateProps {
  runtimeLabel: string;
  session: DiscoAuthSession;
  syncing: boolean;
  error?: string;
  hostedAuthRequired: boolean;
  hostedSignInUrl?: string;
  defaultName: string;
  defaultEmail: string;
  onSignIn: (input: { name: string; email: string; role: CloudRole }) => void;
}

const roleOptions: CloudRole[] = ['admin', 'publisher', 'editor', 'viewer'];

export function AuthGate(props: AuthGateProps) {
  const [name, setName] = useState(props.defaultName);
  const [email, setEmail] = useState(props.defaultEmail);
  const [role, setRole] = useState<CloudRole>('admin');
  const prefersHostedSignIn = Boolean(props.hostedSignInUrl);

  useEffect(() => {
    setName(props.defaultName);
    setEmail(props.defaultEmail);
    setRole('admin');
  }, [props.defaultEmail, props.defaultName]);

  if (props.hostedAuthRequired || props.session.mode === 'hosted') {
    return (
      <main className="shell shell--auth">
        <div className="background-orbit background-orbit--left" />
        <div className="background-orbit background-orbit--right" />
        <section className="hero auth-hero">
          <span className="hero__eyebrow">Disco Cloud</span>
          <div className="hero__grid">
            <div>
              <p className="hero__kicker">Hosted authentication detected.</p>
              <h1>Finalize your Disco workspace access.</h1>
              <p className="hero__body">
                {props.hostedAuthRequired
                  ? 'This Disco Cloud environment requires hosted sign-in before the dashboard can load.'
                  : 'Convex auth is connected for this runtime. Disco is checking your workspace membership and syncing your hosted identity before the dashboard loads.'}
              </p>
            </div>

            <section
              aria-busy={props.syncing}
              aria-live="polite"
              className="auth-card"
            >
              <span className="auth-card__eyebrow">Hosted access</span>
              <p className="auth-card__hint">
                Runtime: <strong>{props.runtimeLabel}</strong>
              </p>
              <p className="auth-card__hint">
                {props.syncing
                  ? 'Syncing your hosted identity now.'
                  : props.hostedAuthRequired
                    ? 'Demo access is disabled here. Continue with hosted sign-in to access Disco Cloud.'
                    : 'Waiting for hosted workspace access to finish hydrating.'}
              </p>
              {props.hostedSignInUrl ? (
                <a className="button" href={props.hostedSignInUrl}>
                  Sign in with GitHub
                </a>
              ) : null}
              {props.error ? (
                <p className="auth-card__error" role="alert">
                  {props.error}
                </p>
              ) : null}
            </section>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="shell shell--auth">
      <div className="background-orbit background-orbit--left" />
      <div className="background-orbit background-orbit--right" />
      <section className="hero auth-hero">
        <span className="hero__eyebrow">Disco Cloud</span>
        <div className="hero__grid">
          <div>
            <p className="hero__kicker">Review before publish.</p>
            <h1>Sign in to keep every changelog action attributable.</h1>
            <p className="hero__body">
              {prefersHostedSignIn
                ? 'This environment can use real GitHub sign-in. Demo access stays available only as an explicit local fallback.'
                : 'Disco is moving toward full hosted authentication. This repo still supports a persistent local demo session so reviewer assignments, approvals, and publish actions stay attributable while the hosted path is being wired.'}
            </p>
          </div>

          {prefersHostedSignIn ? (
            <section aria-busy={props.syncing} className="auth-card">
              <span className="auth-card__eyebrow">GitHub access</span>
              <p className="auth-card__hint">
                Use GitHub to access Disco Cloud and keep review history tied to
                a real operator identity.
              </p>
              <p className="auth-card__hint">
                Runtime: <strong>{props.runtimeLabel}</strong>
              </p>
              {props.error ? (
                <p className="auth-card__error" role="alert">
                  {props.error}
                </p>
              ) : null}
              <div className="auth-card__actions">
                <a className="button" href={props.hostedSignInUrl}>
                  Sign in with GitHub
                </a>
              </div>
            </section>
          ) : (
            <form
              aria-busy={props.syncing}
              className="auth-card"
              onSubmit={(event) => {
                event.preventDefault();
                props.onSignIn({ name, email, role });
              }}
            >
              <span className="auth-card__eyebrow">Demo access</span>
              <label>
                Name
                <input
                  autoComplete="name"
                  name="name"
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Disco operator"
                  required
                  type="text"
                  value={name}
                />
              </label>
              <label>
                Email
                <input
                  autoComplete="email"
                  name="email"
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="operator@acme.test"
                  required
                  type="email"
                  value={email}
                />
              </label>
              <label>
                Role
                <select
                  name="role"
                  onChange={(event) => setRole(event.target.value as CloudRole)}
                  value={role}
                >
                  {roleOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>
              <p className="auth-card__hint">
                Runtime: <strong>{props.runtimeLabel}</strong>
              </p>
              {props.error ? (
                <p className="auth-card__error" role="alert">
                  {props.error}
                </p>
              ) : null}
              <button
                className="button"
                disabled={!name.trim() || !email.trim() || props.syncing}
                type="submit"
              >
                {props.syncing ? 'Starting session...' : 'Continue to Disco'}
              </button>
            </form>
          )}
        </div>
      </section>
    </main>
  );
}
