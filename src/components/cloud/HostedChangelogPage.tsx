import { useEffect, useState } from 'react';

import type { HostedSurfaceModel } from '../../core/output';
import type { DiscoFeed } from '../../lib/types';
import { UpdateCard } from '../UpdateCard';
import { formatDate } from './date';

export function HostedChangelogPage(props: {
  apiStatus?: 'loading' | 'connected' | 'fallback';
  feed: DiscoFeed;
  hosted: HostedSurfaceModel;
  mutating?: boolean;
  onRecordAnalytics?: (
    kind:
      | 'page_view'
      | 'featured_link_click'
      | 'follow_submit'
      | 'subscription_success'
      | 'channel_publish'
      | 'delivery_success'
      | 'delivery_failure',
    metadata?: Record<string, string | number | boolean>,
    channelKind?: string,
  ) => Promise<void>;
  onSubscribe?: (email: string) => Promise<void>;
}) {
  const [email, setEmail] = useState('');
  const [subscriptionState, setSubscriptionState] = useState<
    'idle' | 'saving' | 'saved' | 'error'
  >('idle');
  const groupedEntries = groupEntriesByDay(props.feed.entries);
  const followMeta = resolveFollowMeta(props.hosted);
  const primaryDomain =
    props.hosted.publishing.customDomain ??
    (props.hosted.publishing.subdomain
      ? `${props.hosted.publishing.subdomain}.disco.page`
      : props.hosted.publishing.publishedUrl);
  const secondaryDomain =
    props.hosted.publishing.customDomain && props.hosted.publishing.subdomain
      ? `${props.hosted.publishing.subdomain}.disco.page`
      : `/changelog/${props.feed.project.slug}`;

  useEffect(() => {
    void props.onRecordAnalytics?.('page_view', {
      slug: props.feed.project.slug,
    });
  }, [props.feed.project.slug, props.onRecordAnalytics]);

  return (
    <main
      className={`hosted-shell hosted-shell--accent-${props.hosted.theme.accentTone} hosted-shell--surface-${props.hosted.theme.surfaceTone} hosted-shell--density-${props.hosted.theme.density}`}
    >
      <div className="background-orbit background-orbit--left" />
      <div className="background-orbit background-orbit--right" />

      <section className="page-header hosted-hero">
        <span className="page-header__eyebrow">
          {props.hosted.hero.eyebrow}
        </span>
        <a className="hosted-hero__backlink" href="/">
          Back to Disco Cloud
        </a>
        <div className="hosted-brand-marquee">
          <div className="hosted-logo-lockup">
            <span aria-hidden="true" className="hosted-logo-badge">
              {props.hosted.branding.mark}
            </span>
            <div>
              <strong>{props.hosted.branding.wordmark}</strong>
              <span>{props.hosted.publishing.destinationLabel}</span>
            </div>
          </div>
          <div className="hosted-domain-list">
            <DomainChip
              label={
                props.hosted.publishing.customDomain
                  ? 'Custom domain'
                  : 'Primary URL'
              }
              value={primaryDomain}
            />
            <DomainChip
              label={
                props.hosted.publishing.customDomain
                  ? 'Disco subdomain'
                  : 'App route'
              }
              value={secondaryDomain}
            />
          </div>
        </div>
        <h1>{props.hosted.hero.title}</h1>
        <p>{props.hosted.hero.summary}</p>
        <div className="page-header__meta">
          <span>{props.feed.overview.entries} published entries</span>
          <span>{props.feed.overview.shippingIntensity} shipping pace</span>
          <span>{props.hosted.publishing.destinationLabel}</span>
          <span>
            Updated{' '}
            {formatDate(
              props.feed.project.publishedAt ?? props.feed.project.generatedAt,
            )}
          </span>
        </div>
        <div className="hosted-highlight-grid">
          {props.hosted.highlights.map((entry) => (
            <article className="hosted-highlight-card" key={entry.id}>
              <span className="timeline-label">{entry.kind}</span>
              <strong>{entry.title}</strong>
              <p>{entry.summary}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="page-header hosted-overview">
        <article className="hosted-overview-card">
          <span className="page-header__eyebrow">About</span>
          <h2>{props.hosted.content.aboutTitle}</h2>
          <p>{props.hosted.content.aboutBody}</p>
        </article>
        <article className="hosted-overview-card">
          <span className="page-header__eyebrow">Featured links</span>
          <div className="hosted-link-list">
            {props.hosted.content.featuredLinks.length > 0 ? (
              props.hosted.content.featuredLinks.map((link) => (
                <a
                  className="hosted-feature-link"
                  href={link.url}
                  key={link.url}
                  onClick={() => {
                    void props.onRecordAnalytics?.('featured_link_click', {
                      label: link.label,
                      url: link.url,
                    });
                  }}
                  rel="noreferrer"
                  target="_blank"
                >
                  <strong>{link.label}</strong>
                  <span>{link.url}</span>
                </a>
              ))
            ) : (
              <p className="hosted-link-list__empty">
                Add featured links from Disco Cloud to send visitors to docs,
                product pages, or release resources.
              </p>
            )}
          </div>
        </article>
        <article className="hosted-follow-card">
          <span className="page-header__eyebrow">Follow</span>
          <h2>{props.hosted.content.follow.label}</h2>
          <p>{props.hosted.content.follow.text}</p>
          <div className="hosted-follow-meta">
            {followMeta.subscriberLabel ? (
              <span className="hosted-follow-pill">
                {followMeta.subscriberLabel}
              </span>
            ) : null}
            {followMeta.statusLabel ? (
              <span
                className={`channel-status-pill channel-status-pill--${followMeta.statusTone}`}
              >
                {followMeta.statusLabel}
              </span>
            ) : null}
          </div>
          {props.apiStatus === 'connected' && props.onSubscribe ? (
            <form
              className="hosted-follow-form"
              onSubmit={(event) => {
                event.preventDefault();
                void subscribe();
              }}
            >
              <input
                autoComplete="email"
                className="hosted-follow-form__input"
                disabled={!props.hosted.content.follow.enabled}
                onChange={(event) => {
                  setEmail(event.target.value);
                  if (subscriptionState !== 'idle') {
                    setSubscriptionState('idle');
                  }
                }}
                placeholder={props.hosted.content.follow.placeholder}
                type="email"
                value={email}
              />
              <button
                className="control-bar__button"
                disabled={
                  !props.hosted.content.follow.enabled ||
                  props.mutating ||
                  subscriptionState === 'saving'
                }
                type="submit"
              >
                {subscriptionState === 'saving'
                  ? 'Subscribing...'
                  : 'Follow by email'}
              </button>
            </form>
          ) : null}
          {!props.hosted.content.follow.enabled ? (
            <p className="hosted-follow-card__notice">
              Subscriber capture is currently disabled for this changelog.
            </p>
          ) : null}
          {props.hosted.content.follow.confirmationMode === 'email' &&
          props.hosted.content.follow.enabled ? (
            <p className="hosted-follow-card__notice">
              New subscribers will confirm by email before receiving digests.
            </p>
          ) : null}
          {subscriptionState === 'saved' ? (
            <p className="hosted-follow-card__notice">
              You are on the list for future changelog digests.
            </p>
          ) : null}
          {subscriptionState === 'error' ? (
            <p className="hosted-follow-card__notice hosted-follow-card__notice--error">
              Enter a valid email to follow updates.
            </p>
          ) : null}
          {props.hosted.content.follow.url ? (
            <a
              className="control-bar__link hosted-follow-card__cta"
              href={props.hosted.content.follow.url}
              rel="noreferrer"
              target="_blank"
            >
              {props.hosted.content.follow.label}
            </a>
          ) : null}
        </article>
      </section>

      {groupedEntries.map(([dayKey, entries]) => (
        <section className="page-header hosted-day" key={dayKey}>
          <div className="hosted-day__header">
            <div>
              <span className="page-header__eyebrow">Published</span>
              <h2>
                {entries[0]?.dayTitle ?? formatDate(`${dayKey}T12:00:00Z`)}
              </h2>
              <p>
                {entries[0]?.dayDescription ??
                  `A reviewed changelog batch for ${formatDate(`${dayKey}T12:00:00Z`)}.`}
              </p>
            </div>
            <div className="hosted-day__meta">
              <strong>{formatDate(`${dayKey}T12:00:00Z`)}</strong>
              <span>{entries.length} updates</span>
            </div>
          </div>
          <div className="timeline hosted-timeline">
            {entries.map((entry) => (
              <UpdateCard entry={entry} key={entry.id} />
            ))}
          </div>
        </section>
      ))}
    </main>
  );

  async function subscribe() {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !props.onSubscribe) {
      setSubscriptionState('error');
      return;
    }

    setSubscriptionState('saving');

    try {
      await props.onSubscribe(trimmedEmail);
      setEmail('');
      setSubscriptionState('saved');
    } catch {
      setSubscriptionState('error');
    }
  }
}

function groupEntriesByDay(entries: DiscoFeed['entries']) {
  const grouped = new Map<string, DiscoFeed['entries']>();

  for (const entry of entries) {
    const dayKey = entry.shippedAt.slice(0, 10);
    const group = grouped.get(dayKey) ?? [];
    group.push(entry);
    grouped.set(dayKey, group);
  }

  return [...grouped.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));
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

function resolveFollowMeta(hosted: HostedSurfaceModel) {
  const followRecord = hosted.content.follow as unknown as Record<
    string,
    unknown
  >;
  const subscriberCount = readNumber(followRecord, [
    'subscriberCount',
    'followers',
    'followersCount',
  ]);
  const isFollowing = readBoolean(followRecord, [
    'isFollowing',
    'following',
    'isSubscribed',
    'subscribed',
  ]);
  const explicitStatus = readString(followRecord, [
    'statusLabel',
    'followStatus',
    'subscriptionStatus',
  ]);

  return {
    statusLabel:
      explicitStatus ??
      (isFollowing === undefined
        ? undefined
        : isFollowing
          ? 'Following'
          : 'Not following'),
    statusTone:
      isFollowing === false
        ? 'draft'
        : isFollowing === true
          ? 'live'
          : 'attention',
    subscriberLabel:
      subscriberCount === undefined
        ? undefined
        : `${formatCompactNumber(subscriberCount)} subscribers`,
  };
}

function readBoolean(
  record: Record<string, unknown>,
  keys: string[],
): boolean | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'boolean') {
      return value;
    }
  }

  return undefined;
}

function readNumber(
  record: Record<string, unknown>,
  keys: string[],
): number | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }
  }

  return undefined;
}

function readString(
  record: Record<string, unknown>,
  keys: string[],
): string | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) {
      return value;
    }
  }

  return undefined;
}

function formatCompactNumber(value: number) {
  return new Intl.NumberFormat('en', {
    notation: 'compact',
    maximumFractionDigits: value >= 1000 ? 1 : 0,
  }).format(value);
}
