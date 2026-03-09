import type { DiscoAuthSession } from '../../lib/types';

interface SessionCardProps {
  runtimeLabel: string;
  session: DiscoAuthSession;
  syncing: boolean;
  error?: string;
  hostedSignOutUrl?: string;
  onSignOut: () => void;
}

export function SessionCard(props: SessionCardProps) {
  const isHostedSession = props.session.mode === 'hosted';

  return (
    <section
      aria-busy={props.syncing}
      aria-live="polite"
      className="auth-card auth-card--active"
    >
      <div>
        <span className="auth-card__eyebrow">Session</span>
        <strong>{props.session.user?.name}</strong>
        <p>
          Signed in through{' '}
          {isHostedSession ? 'hosted authentication' : 'demo access'} for{' '}
          <strong>{props.runtimeLabel}</strong>. Review and publish events will
          use this identity.
        </p>
      </div>
      <div className="auth-card__actions">
        <span className="auth-card__meta">
          {props.session.user?.email} · {props.session.role}
        </span>
        {isHostedSession ? (
          props.hostedSignOutUrl ? (
            <a
              className="button button--secondary"
              href={props.hostedSignOutUrl}
            >
              Sign out
            </a>
          ) : (
            <button
              className="button button--secondary"
              onClick={props.onSignOut}
              type="button"
            >
              Sign out
            </button>
          )
        ) : (
          <button
            className="button button--secondary"
            onClick={props.onSignOut}
            type="button"
          >
            Sign out
          </button>
        )}
      </div>
      {props.error ? (
        <p className="auth-card__error" role="alert">
          {props.error}
        </p>
      ) : null}
    </section>
  );
}
