import { useEffect, useState } from 'react';

import { canPerform } from '../../core/authorization';
import type { HostedSurfaceModel } from '../../core/output';
import type {
  CloudProject,
  CloudSnapshot,
  CloudViewerContext,
  DiscoFeed,
  DraftChangelogBatch,
  HostedPageSettingsUpdate,
} from '../../lib/types';
import { formatDate } from './date';

export function ControlPlanePanel(props: {
  apiStatus: 'loading' | 'connected' | 'fallback';
  analytics: {
    pageViews: number;
    featuredLinkClicks: number;
    followSubmits: number;
    subscriptions: number;
    channelPublishes: number;
    deliverySuccesses: number;
    deliveryFailures: number;
  };
  feed: DiscoFeed;
  backendRuntimeLabel: string;
  hostedChannel?: CloudProject['channels'][number];
  hostedModel: HostedSurfaceModel;
  hostedPath: string;
  latestDraft: CloudProject['drafts'][number] | undefined;
  mutating: boolean;
  onAddChangeRequest: (
    draftId: string,
    payload: { author: string; body: string },
  ) => Promise<void>;
  project: CloudProject;
  writeback: CloudSnapshot['writeback'];
  onApproveLatestDraft: () => Promise<void>;
  onAssignDraftReviewers: (
    draftId: string,
    reviewers: Array<{ reviewerId: string; reviewerName: string }>,
  ) => Promise<void>;
  onGenerateDraft: () => Promise<void>;
  onIngestDeploy: () => Promise<void>;
  onMarkChannelsConfigured: () => Promise<void>;
  onMarkDeployConfigured: () => Promise<void>;
  onMarkRepositoryConnected: () => Promise<void>;
  onPublishChannel: (channelId: string) => Promise<void>;
  onRetryChannel: (channelId: string) => Promise<void>;
  onSelectProject: (projectSlug: string) => void;
  onSyncProject: () => Promise<void>;
  onSubmitReview: (
    draftId: string,
    payload: {
      reviewerId: string;
      reviewerName: string;
      state: 'approved' | 'changes_requested';
      note?: string;
    },
  ) => Promise<void>;
  onUnsubscribeSubscriber: (subscriberId: string) => Promise<void>;
  onUpdateDraft: (
    draftId: string,
    payload: {
      title?: string;
      entries?: Array<{ id: string; title?: string; summary?: string }>;
    },
  ) => Promise<void>;
  onUpdateHostedSettings: (payload: HostedPageSettingsUpdate) => Promise<void>;
  onUpdateProjectIdentity: (payload: {
    name?: string;
    slug?: string;
  }) => Promise<void>;
  onVerifyHostedDomain: () => Promise<void>;
  viewer: CloudViewerContext;
}) {
  const [projectName, setProjectName] = useState(props.project.name);
  const [projectSlug, setProjectSlug] = useState(props.project.slug);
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
  const [aboutTitle, setAboutTitle] = useState(
    props.hostedModel.content.aboutTitle,
  );
  const [aboutBody, setAboutBody] = useState(
    props.hostedModel.content.aboutBody,
  );
  const [featuredLinks, setFeaturedLinks] = useState(() =>
    normalizeFeaturedLinks(props.hostedModel.content.featuredLinks),
  );
  const [followLabel, setFollowLabel] = useState(
    props.hostedModel.content.follow.label,
  );
  const [followEnabled, setFollowEnabled] = useState(
    props.hostedModel.content.follow.enabled,
  );
  const [followUrl, setFollowUrl] = useState(
    props.hostedModel.content.follow.url ?? '',
  );
  const [followText, setFollowText] = useState(
    props.hostedModel.content.follow.text,
  );
  const [followPlaceholder, setFollowPlaceholder] = useState(
    props.hostedModel.content.follow.placeholder,
  );
  const [followConfirmationMode, setFollowConfirmationMode] = useState(
    props.hostedModel.content.follow.confirmationMode,
  );
  const [followEmailDigestDefault, setFollowEmailDigestDefault] = useState(
    props.hostedModel.content.follow.emailDigestDefault,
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
  const [verifyState, setVerifyState] = useState<
    'idle' | 'verifying' | 'verified'
  >('idle');
  const [draftTitle, setDraftTitle] = useState(props.latestDraft?.title ?? '');
  const [draftEntries, setDraftEntries] = useState(() =>
    normalizeDraftEntries(props.latestDraft),
  );
  const [draftSaveState, setDraftSaveState] = useState<
    'idle' | 'saving' | 'saved'
  >('idle');
  const [reviewerName, setReviewerName] = useState('');
  const [reviewerId, setReviewerId] = useState('');
  const [reviewNote, setReviewNote] = useState('');
  const viewerRole = props.viewer.membership.role;
  const permissions = {
    canManageProjectIdentity: canPerform(viewerRole, 'project.identity'),
    canManageHostedSettings: canPerform(viewerRole, 'project.settings'),
    canSyncProject: canPerform(viewerRole, 'project.sync'),
    canIngestDeploy: canPerform(viewerRole, 'project.deploy'),
    canGenerateDraft: canPerform(viewerRole, 'draft.generate'),
    canManageSetup: canPerform(viewerRole, 'project.setup'),
    canApproveDraft: canPerform(viewerRole, 'draft.publish'),
    canEditDraft: canPerform(viewerRole, 'draft.edit'),
    canAssignReviewers: canPerform(viewerRole, 'draft.assign'),
    canReviewDraft: canPerform(viewerRole, 'draft.review'),
    canPublishChannels: canPerform(viewerRole, 'channel.publish'),
    canManageSubscribers: canPerform(viewerRole, 'subscriber.manage'),
  };
  const roleGuidance = permissions.canPublishChannels
    ? 'This role can review, configure, and publish changelog surfaces.'
    : permissions.canEditDraft
      ? 'This role can edit and review drafts but cannot publish or change project settings.'
      : 'This role is read-only in the hosted control plane.';

  useEffect(() => {
    setReviewerName(props.viewer.user.name);
    setReviewerId(props.viewer.user.id);
  }, [props.viewer.user.id, props.viewer.user.name]);

  useEffect(() => {
    setProjectName(props.project.name);
    setProjectSlug(props.project.slug);
  }, [props.project.name, props.project.slug]);

  useEffect(() => {
    setCustomDomain(props.hostedModel.publishing.customDomain ?? '');
    setSubdomain(props.hostedModel.publishing.subdomain ?? '');
    setWordmark(props.hostedModel.branding.wordmark);
    setHeroTitle(props.hostedModel.hero.title);
    setHeroSummary(props.hostedModel.hero.summary);
    setAboutTitle(props.hostedModel.content.aboutTitle);
    setAboutBody(props.hostedModel.content.aboutBody);
    setFeaturedLinks(
      normalizeFeaturedLinks(props.hostedModel.content.featuredLinks),
    );
    setFollowLabel(props.hostedModel.content.follow.label);
    setFollowEnabled(props.hostedModel.content.follow.enabled);
    setFollowUrl(props.hostedModel.content.follow.url ?? '');
    setFollowText(props.hostedModel.content.follow.text);
    setFollowPlaceholder(props.hostedModel.content.follow.placeholder);
    setFollowConfirmationMode(
      props.hostedModel.content.follow.confirmationMode,
    );
    setFollowEmailDigestDefault(
      props.hostedModel.content.follow.emailDigestDefault,
    );
    setAccentTone(props.hostedModel.theme.accentTone);
    setSurfaceTone(props.hostedModel.theme.surfaceTone);
    setDensity(props.hostedModel.theme.density);
    setSaveState('idle');
    setVerifyState('idle');
  }, [props.hostedModel]);

  useEffect(() => {
    setDraftTitle(props.latestDraft?.title ?? '');
    setDraftEntries(normalizeDraftEntries(props.latestDraft));
    setDraftSaveState('idle');
  }, [props.latestDraft]);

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
  const followMeta = resolveHostedFollowMeta(props.hostedModel);
  const hostedPublishMeta = resolveHostedPublishMeta(
    props.hostedChannel,
    primaryDomain,
  );
  const domainVerificationMeta = resolveDomainVerificationMeta(
    props.hostedModel,
  );
  const reviewerAssignments = resolveReviewerAssignments(
    props.latestDraft,
    props.project,
  );
  const analyticsSnapshot = resolveAnalyticsSnapshot(props.analytics);
  const [changeRequestNote, setChangeRequestNote] = useState('');
  const [changeRequestState, setChangeRequestState] = useState<
    'idle' | 'saving' | 'saved'
  >('idle');

  return (
    <aside className="hero__panel">
      <span className="hero__panel-label">Control plane</span>
      <h2>{props.project.name}</h2>
      <p>
        Connected to {props.project.repository.provider} on{' '}
        {props.project.repository.branch}. Drafts are reviewed in app and
        written back to Git before publish.
      </p>
      <div className="settings-form settings-form--stacked">
        <div className="settings-form__pair">
          <div className="settings-form__meta">
            <span className="settings-form__label">Workspace</span>
            <strong>{props.viewer.workspace.name}</strong>
          </div>
          <div className="settings-form__meta">
            <span className="settings-form__label">Signed in as</span>
            <strong>{props.viewer.user.name}</strong>
            <span>{props.viewer.user.email}</span>
          </div>
        </div>
        <div className="settings-form__pair">
          <select
            aria-label="Current project"
            onChange={(event) => props.onSelectProject(event.target.value)}
            value={props.project.slug}
          >
            {props.viewer.availableProjects.map((availableProject) => (
              <option key={availableProject.id} value={availableProject.slug}>
                {availableProject.name}
              </option>
            ))}
          </select>
          <div className="settings-form__meta">
            <span className="settings-form__label">Role</span>
            <strong>{props.viewer.membership.role}</strong>
            <span>{roleGuidance}</span>
          </div>
        </div>
      </div>
      <div className="signal-strip">
        <SignalRow
          title="Repo connection"
          detail={`${props.project.repository.owner}/${props.project.repository.name}`}
        />
        <SignalRow
          title="Environment"
          detail={`${props.project.environments[0]?.name} via ${props.project.environments[0]?.provider}`}
        />
        <SignalRow title="Cloud backend" detail={props.backendRuntimeLabel} />
        <SignalRow title="Review mode" detail={props.feed.project.reviewMode} />
      </div>
      <form
        className="settings-form"
        onSubmit={(event) => {
          event.preventDefault();
          void props.onUpdateProjectIdentity({
            name: projectName,
            slug: projectSlug,
          });
        }}
      >
        <div className="settings-form__pair">
          <input
            onChange={(event) => setProjectName(event.target.value)}
            placeholder="Project name"
            type="text"
            value={projectName}
          />
          <input
            onChange={(event) => setProjectSlug(event.target.value)}
            placeholder="project-slug"
            type="text"
            value={projectSlug}
          />
        </div>
        <div className="settings-form__actions">
          <button
            className="control-bar__button control-bar__button--ghost"
            disabled={props.mutating || !permissions.canManageProjectIdentity}
            type="submit"
          >
            Save project identity
          </button>
          <span className="settings-form__status">
            Workspace, project routing, and hosted identity stay aligned with
            the current Cloud context.
          </span>
        </div>
      </form>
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
          {domainVerificationMeta ? (
            <DomainChip label="Domain status" value={domainVerificationMeta} />
          ) : null}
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
        <label className="settings-form__field">
          <span>About title</span>
          <input
            onChange={(event) => setAboutTitle(event.target.value)}
            placeholder="About Acme"
            type="text"
            value={aboutTitle}
          />
        </label>
        <label className="settings-form__field">
          <span>About body</span>
          <textarea
            onChange={(event) => setAboutBody(event.target.value)}
            placeholder="Tell visitors what this changelog is for."
            rows={4}
            value={aboutBody}
          />
        </label>
        <div className="settings-form__stack">
          <span className="settings-form__legend">Featured links</span>
          {FEATURED_LINK_SLOTS.map((slotId, index) => {
            const link = featuredLinks[index];

            return (
              <div className="settings-form__pair" key={slotId}>
                <input
                  onChange={(event) =>
                    updateFeaturedLink(index, 'label', event.target.value)
                  }
                  placeholder={`Link ${index + 1} label`}
                  type="text"
                  value={link.label}
                />
                <input
                  onChange={(event) =>
                    updateFeaturedLink(index, 'url', event.target.value)
                  }
                  placeholder={`https://example.com/${index + 1}`}
                  type="text"
                  value={link?.url ?? ''}
                />
              </div>
            );
          })}
        </div>
        <div className="settings-form__stack">
          <span className="settings-form__legend">Follow CTA</span>
          <div className="settings-form__pair">
            <label className="settings-form__checkbox">
              <input
                checked={followEnabled}
                onChange={(event) => setFollowEnabled(event.target.checked)}
                type="checkbox"
              />
              <span>Enable subscriber capture</span>
            </label>
            <label className="settings-form__checkbox">
              <input
                checked={followEmailDigestDefault}
                onChange={(event) =>
                  setFollowEmailDigestDefault(event.target.checked)
                }
                type="checkbox"
              />
              <span>Opt subscribers into email digests</span>
            </label>
          </div>
          <div className="settings-form__pair">
            <input
              onChange={(event) => setFollowLabel(event.target.value)}
              placeholder="Follow updates"
              type="text"
              value={followLabel}
            />
            <input
              onChange={(event) => setFollowUrl(event.target.value)}
              placeholder="https://updates.acme.test"
              type="text"
              value={followUrl}
            />
          </div>
          <div className="settings-form__pair">
            <input
              onChange={(event) => setFollowPlaceholder(event.target.value)}
              placeholder="you@company.com"
              type="text"
              value={followPlaceholder}
            />
            <select
              onChange={(event) =>
                setFollowConfirmationMode(
                  event.target.value as 'none' | 'email',
                )
              }
              value={followConfirmationMode}
            >
              <option value="none">No confirmation</option>
              <option value="email">Email confirmation</option>
            </select>
          </div>
          <textarea
            onChange={(event) => setFollowText(event.target.value)}
            placeholder="Explain why someone should follow this changelog."
            rows={3}
            value={followText}
          />
        </div>
        <div className="settings-form__actions">
          <button
            className="control-bar__button control-bar__button--ghost"
            disabled={
              props.mutating ||
              saveState === 'saving' ||
              !permissions.canManageHostedSettings
            }
            type="submit"
          >
            {saveState === 'saving'
              ? 'Saving hosted settings...'
              : 'Save hosted settings'}
          </button>
          <button
            className="control-bar__button control-bar__button--ghost"
            disabled={
              props.mutating ||
              verifyState === 'verifying' ||
              !permissions.canManageHostedSettings ||
              !customDomain.trim()
            }
            onClick={() => void runHostedDomainVerification()}
            type="button"
          >
            {verifyState === 'verifying'
              ? 'Checking DNS...'
              : 'Verify custom domain'}
          </button>
          <span className="settings-form__status">
            {verifyState === 'verified'
              ? 'Domain status refreshed from live DNS'
              : saveState === 'saved'
                ? 'Saved to Disco project settings'
                : 'Writes to Disco project settings and local cloud state'}
          </span>
        </div>
      </form>
      <div className="control-bar">
        <a className="control-bar__link" href={props.hostedPath}>
          Open hosted page
        </a>
        <button
          disabled={props.mutating || !permissions.canSyncProject}
          onClick={() => void props.onSyncProject()}
          type="button"
        >
          Sync project
        </button>
        <button
          disabled={props.mutating || !permissions.canIngestDeploy}
          onClick={() => void props.onIngestDeploy()}
          type="button"
        >
          Ingest deploy
        </button>
        <button
          disabled={props.mutating || !permissions.canGenerateDraft}
          onClick={() => void props.onGenerateDraft()}
          type="button"
        >
          Generate draft
        </button>
      </div>
      <div className="writeback-card">
        <strong>Project setup</strong>
        <div className="review-actions-row">
          <button
            className="control-bar__button control-bar__button--ghost"
            disabled={
              props.mutating ||
              props.project.projectSetup.repoConnected ||
              !permissions.canManageSetup
            }
            onClick={() => void props.onMarkRepositoryConnected()}
            type="button"
          >
            {props.project.projectSetup.repoConnected
              ? 'Repository connected'
              : 'Mark repo connected'}
          </button>
          <button
            className="control-bar__button control-bar__button--ghost"
            disabled={
              props.mutating ||
              props.project.projectSetup.deployConfigured ||
              !permissions.canManageSetup
            }
            onClick={() => void props.onMarkDeployConfigured()}
            type="button"
          >
            {props.project.projectSetup.deployConfigured
              ? 'Deploy configured'
              : 'Mark deploy configured'}
          </button>
          <button
            className="control-bar__button control-bar__button--ghost"
            disabled={
              props.mutating ||
              props.project.projectSetup.publishReady ||
              !permissions.canManageSetup
            }
            onClick={() => void props.onMarkChannelsConfigured()}
            type="button"
          >
            {props.project.projectSetup.publishReady
              ? 'Channels ready'
              : 'Mark channels ready'}
          </button>
        </div>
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
        <SignalRow title="Hosted publish" detail={hostedPublishMeta} />
        {domainVerificationMeta ? (
          <SignalRow
            title="Domain verification"
            detail={domainVerificationMeta}
          />
        ) : null}
        {followMeta ? (
          <SignalRow title="Hosted audience" detail={followMeta} />
        ) : null}
        {props.latestDraft ? (
          <button
            className="control-bar__button control-bar__button--ghost"
            disabled={props.mutating || !permissions.canApproveDraft}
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
          {props.writeback.pullRequestNumber ? (
            <span>
              Pull request:{' '}
              {props.writeback.pullRequestUrl ? (
                <a
                  className="source-link"
                  href={props.writeback.pullRequestUrl}
                  rel="noreferrer"
                  target="_blank"
                >
                  #{props.writeback.pullRequestNumber}
                </a>
              ) : (
                `#${props.writeback.pullRequestNumber}`
              )}
            </span>
          ) : null}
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
      {props.latestDraft ? (
        <form
          className="writeback-card"
          onSubmit={(event) => {
            event.preventDefault();
            void saveDraftEdits();
          }}
        >
          <strong>Review latest draft</strong>
          <label className="settings-form__field">
            <span>Batch title</span>
            <input
              onChange={(event) => setDraftTitle(event.target.value)}
              type="text"
              value={draftTitle}
            />
          </label>
          <div className="draft-editor-list">
            {draftEntries.map((entry) => (
              <article className="draft-editor-card" key={entry.id}>
                <label className="settings-form__field">
                  <span>Entry title</span>
                  <input
                    onChange={(event) =>
                      updateDraftEntry(entry.id, 'title', event.target.value)
                    }
                    type="text"
                    value={entry.title}
                  />
                </label>
                <label className="settings-form__field">
                  <span>Summary</span>
                  <textarea
                    onChange={(event) =>
                      updateDraftEntry(entry.id, 'summary', event.target.value)
                    }
                    rows={3}
                    value={entry.summary}
                  />
                </label>
              </article>
            ))}
          </div>
          <div className="settings-form__actions">
            <button
              className="control-bar__button control-bar__button--ghost"
              disabled={
                props.mutating ||
                draftSaveState === 'saving' ||
                !permissions.canEditDraft
              }
              type="submit"
            >
              {draftSaveState === 'saving'
                ? 'Saving draft...'
                : 'Save draft edits'}
            </button>
            <span className="settings-form__status">
              {draftSaveState === 'saved'
                ? 'Draft edits saved'
                : props.latestDraft.editedAt
                  ? `Edited ${formatDate(props.latestDraft.editedAt)}`
                  : 'Edits stay local until approval'}
            </span>
          </div>
        </form>
      ) : null}
      {props.latestDraft ? (
        <div className="writeback-card">
          <strong>Review history</strong>
          <div className="draft-diff-list">
            {summarizeDraftDiff(props.latestDraft).map((item) => (
              <div className="draft-diff-item" key={item.label}>
                <span>{item.label}</span>
                <strong>{item.value}</strong>
              </div>
            ))}
          </div>
          <div className="draft-history-list">
            {(props.latestDraft.history ?? []).map((event) => (
              <div className="draft-history-item" key={event.id}>
                <span className="draft-history-item__meta">
                  {humanizeToken(event.kind)} • {formatDate(event.at)}
                </span>
                <strong>{event.actor}</strong>
                <p>{event.summary}</p>
              </div>
            ))}
          </div>
          {props.project.publishedEntries.length > 0 ? (
            <div className="draft-history-list">
              <div className="draft-history-item">
                <span className="draft-history-item__meta">
                  Last published output
                </span>
                <strong>
                  {props.project.publishedEntries[0]?.title ??
                    'Published batch'}
                </strong>
                <p>
                  {props.project.publishedEntries.slice(0, 3).length} recent
                  published entries are available for comparison.
                </p>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
      {props.latestDraft ? (
        <div className="writeback-card">
          <strong>Reviewer assignments</strong>
          <div className="reviewer-assignment-list">
            {reviewerAssignments.map((assignment) => (
              <div className="reviewer-assignment-item" key={assignment.id}>
                <div>
                  <strong>{assignment.name}</strong>
                  <span className="writeback-card__meta">
                    {assignment.role}
                  </span>
                </div>
                <span
                  className={`channel-status-pill channel-status-pill--${assignment.tone}`}
                >
                  {assignment.state}
                </span>
              </div>
            ))}
          </div>
          <div className="settings-form__pair">
            <input
              onChange={(event) => {
                setReviewerName(event.target.value);
                if (!reviewerId) {
                  setReviewerId(
                    event.target.value
                      .trim()
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, '-'),
                  );
                }
              }}
              placeholder="Reviewer name"
              type="text"
              value={reviewerName}
            />
            <input
              onChange={(event) => setReviewerId(event.target.value)}
              placeholder="reviewer-id"
              type="text"
              value={reviewerId}
            />
          </div>
          <div className="review-actions-row">
            <button
              className="control-bar__button control-bar__button--ghost"
              disabled={
                props.mutating ||
                !props.latestDraft ||
                !reviewerId.trim() ||
                !reviewerName.trim() ||
                !permissions.canAssignReviewers
              }
              onClick={() => {
                if (!props.latestDraft) {
                  return;
                }

                void props.onAssignDraftReviewers(props.latestDraft.id, [
                  {
                    reviewerId: reviewerId.trim(),
                    reviewerName: reviewerName.trim(),
                  },
                ]);
              }}
              type="button"
            >
              Assign reviewer
            </button>
          </div>
          <label className="settings-form__field">
            <span>Reviewing as</span>
            <input
              disabled
              type="text"
              value={`${props.viewer.user.name} • ${props.viewer.user.email}`}
            />
          </label>
          <label className="settings-form__field">
            <span>Review note</span>
            <textarea
              onChange={(event) => setReviewNote(event.target.value)}
              placeholder="Approval note or requested changes."
              rows={3}
              value={reviewNote}
            />
          </label>
          <label className="settings-form__field">
            <span>Change request</span>
            <textarea
              onChange={(event) => {
                setChangeRequestNote(event.target.value);
                if (changeRequestState !== 'idle') {
                  setChangeRequestState('idle');
                }
              }}
              placeholder="Ask for copy edits, launch criteria, or scope changes."
              rows={3}
              value={changeRequestNote}
            />
          </label>
          <div className="review-actions-row">
            <button
              className="control-bar__button control-bar__button--ghost"
              disabled={
                props.mutating ||
                !props.latestDraft ||
                !changeRequestNote.trim() ||
                !permissions.canReviewDraft
              }
              onClick={async () => {
                if (!props.latestDraft || !changeRequestNote.trim()) {
                  return;
                }
                setChangeRequestState('saving');
                try {
                  await props.onAddChangeRequest(props.latestDraft.id, {
                    author: props.viewer.user.name,
                    body: changeRequestNote.trim(),
                  });
                  setChangeRequestNote('');
                  setChangeRequestState('saved');
                } finally {
                  setTimeout(() => {
                    setChangeRequestState((current) =>
                      current === 'saved' ? 'idle' : current,
                    );
                  }, 1500);
                }
              }}
              type="button"
            >
              Request changes
            </button>
            <button
              className="control-bar__button control-bar__button--ghost"
              disabled={
                props.mutating ||
                !props.latestDraft ||
                !permissions.canReviewDraft
              }
              onClick={() => {
                if (!props.latestDraft) {
                  return;
                }

                void props.onSubmitReview(props.latestDraft.id, {
                  reviewerId: props.viewer.user.id,
                  reviewerName: props.viewer.user.name,
                  state: 'approved',
                  note: reviewNote.trim() || undefined,
                });
              }}
              type="button"
            >
              Approve as reviewer
            </button>
            <span className="settings-form__status">
              {props.latestDraft.publishReadiness?.ready
                ? 'Ready for publish.'
                : (props.latestDraft.publishReadiness?.reason ??
                  'Awaiting reviewer approval.')}
            </span>
          </div>
          {(props.latestDraft.reviewComments ?? []).length > 0 ? (
            <div className="draft-history-list">
              {props.latestDraft.reviewComments?.slice(-3).map((comment) => (
                <div className="draft-history-item" key={comment.id}>
                  <span className="draft-history-item__meta">
                    {humanizeToken(comment.kind)} •{' '}
                    {formatDate(comment.createdAt)}
                  </span>
                  <strong>{comment.author}</strong>
                  <p>{comment.body}</p>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
      <div className="writeback-card">
        <strong>Distribution status</strong>
        {props.project.channels.map((channel) => (
          <div className="writeback-card__channel" key={channel.id}>
            <div>
              <span>{channel.label}</span>
              <span className="writeback-card__meta">
                {humanizeToken(channel.publishStatus ?? channel.status)}
                {channel.lastPublishedAt
                  ? ` • ${formatDate(channel.lastPublishedAt)}`
                  : ''}
              </span>
            </div>
            <button
              className="control-bar__button control-bar__button--ghost"
              disabled={props.mutating || !permissions.canPublishChannels}
              onClick={() => void props.onPublishChannel(channel.id)}
              type="button"
            >
              Publish
            </button>
            {channel.deliveryState === 'failed' ? (
              <button
                className="control-bar__button control-bar__button--ghost"
                disabled={props.mutating || !permissions.canPublishChannels}
                onClick={() => void props.onRetryChannel(channel.id)}
                type="button"
              >
                Retry
              </button>
            ) : null}
          </div>
        ))}
      </div>
      <div className="writeback-card">
        <strong>Analytics snapshot</strong>
        <div className="analytics-mini-grid">
          {analyticsSnapshot.map((item) => (
            <div className="analytics-mini-card" key={item.label}>
              <span>{item.label}</span>
              <strong>{item.value}</strong>
            </div>
          ))}
        </div>
      </div>
      <div className="writeback-card">
        <strong>Subscribers</strong>
        <div className="draft-history-list">
          {props.project.subscribers.length > 0 ? (
            props.project.subscribers.slice(0, 5).map((subscriber) => (
              <div className="draft-history-item" key={subscriber.id}>
                <span className="draft-history-item__meta">
                  {humanizeToken(subscriber.status)} •{' '}
                  {formatDate(
                    subscriber.unsubscribedAt ??
                      subscriber.confirmedAt ??
                      subscriber.createdAt,
                  )}
                </span>
                <strong>{subscriber.email}</strong>
                <p>
                  Source: {subscriber.source}
                  {subscriber.deliveryPreferences?.emailDigest
                    ? ' • Email digest enabled'
                    : ''}
                </p>
                {subscriber.status === 'active' ? (
                  <button
                    className="control-bar__button control-bar__button--ghost"
                    disabled={
                      props.mutating || !permissions.canManageSubscribers
                    }
                    onClick={() =>
                      void props.onUnsubscribeSubscriber(subscriber.id)
                    }
                    type="button"
                  >
                    Unsubscribe
                  </button>
                ) : null}
              </div>
            ))
          ) : (
            <div className="draft-history-item">
              <span className="draft-history-item__meta">Audience</span>
              <strong>No subscribers yet</strong>
              <p>The hosted page follow form will populate this list.</p>
            </div>
          )}
        </div>
      </div>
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
        content: {
          aboutTitle,
          aboutBody,
          featuredLinks: featuredLinks.filter(
            (link) => link.label.trim() && link.url.trim(),
          ),
          follow: {
            enabled: followEnabled,
            label: followLabel,
            url: followUrl,
            text: followText,
            confirmationMode: followConfirmationMode,
            emailDigestDefault: followEmailDigestDefault,
            placeholder: followPlaceholder,
          },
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

  async function runHostedDomainVerification() {
    if (!customDomain.trim()) {
      return;
    }

    setVerifyState('verifying');

    try {
      await props.onVerifyHostedDomain();
      setVerifyState('verified');
    } finally {
      setTimeout(() => {
        setVerifyState((current) =>
          current === 'verified' ? 'idle' : current,
        );
      }, 1500);
    }
  }

  function updateFeaturedLink(
    index: number,
    key: 'label' | 'url',
    value: string,
  ) {
    setFeaturedLinks((current) =>
      current.map((link, currentIndex) =>
        currentIndex === index ? { ...link, [key]: value } : link,
      ),
    );
  }

  async function saveDraftEdits() {
    if (!props.latestDraft) {
      return;
    }

    setDraftSaveState('saving');

    try {
      await props.onUpdateDraft(props.latestDraft.id, {
        title: draftTitle,
        entries: draftEntries.map((entry) => ({
          id: entry.id,
          title: entry.title,
          summary: entry.summary,
        })),
      });
      setDraftSaveState('saved');
    } finally {
      setTimeout(() => {
        setDraftSaveState((current) =>
          current === 'saved' ? 'idle' : current,
        );
      }, 1500);
    }
  }

  function updateDraftEntry(
    entryId: string,
    key: 'title' | 'summary',
    value: string,
  ) {
    setDraftEntries((current) =>
      current.map((entry) =>
        entry.id === entryId ? { ...entry, [key]: value } : entry,
      ),
    );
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

function normalizeFeaturedLinks(
  links: HostedSurfaceModel['content']['featuredLinks'],
) {
  return Array.from(
    { length: 3 },
    (_, index) => links[index] ?? { label: '', url: '' },
  );
}

const FEATURED_LINK_SLOTS = ['primary', 'secondary', 'tertiary'] as const;

function normalizeDraftEntries(draft: DraftChangelogBatch | undefined) {
  return (draft?.entries ?? []).map((entry) => ({
    id: entry.id,
    title: entry.title,
    summary: entry.summary,
  }));
}

function summarizeDraftDiff(draft: DraftChangelogBatch) {
  const generatedTitle = draft.generatedTitle ?? draft.title;
  const generatedEntries = draft.generatedEntries ?? draft.entries;
  const titleChanged = generatedTitle !== draft.title;
  const titleEdits = draft.entries.filter((entry) => {
    const generatedEntry = generatedEntries.find(
      (candidate) => candidate.id === entry.id,
    );
    return generatedEntry && generatedEntry.title !== entry.title;
  }).length;
  const summaryEdits = draft.entries.filter((entry) => {
    const generatedEntry = generatedEntries.find(
      (candidate) => candidate.id === entry.id,
    );
    return generatedEntry && generatedEntry.summary !== entry.summary;
  }).length;

  return [
    {
      label: 'Batch title',
      value: titleChanged ? 'Edited' : 'Unchanged',
    },
    {
      label: 'Entry titles',
      value: titleEdits > 0 ? `${titleEdits} edited` : 'Unchanged',
    },
    {
      label: 'Summaries',
      value: summaryEdits > 0 ? `${summaryEdits} edited` : 'Unchanged',
    },
  ];
}

function resolveHostedPublishMeta(
  channel: CloudProject['channels'][number] | undefined,
  primaryDomain: string,
) {
  if (!channel) {
    return `Preview route on ${primaryDomain}`;
  }

  const destination = channel.destinationLabel ?? primaryDomain;
  const publishedAt = channel.lastPublishedAt
    ? `Published ${formatDate(channel.lastPublishedAt)}`
    : humanizeToken(channel.publishStatus ?? channel.status);

  return `${publishedAt} • ${destination}`;
}

function resolveHostedFollowMeta(hostedModel: HostedSurfaceModel) {
  const followRecord = hostedModel.content.follow as unknown as Record<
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

  if (
    subscriberCount === undefined &&
    isFollowing === undefined &&
    explicitStatus === undefined
  ) {
    return undefined;
  }

  const status =
    explicitStatus ??
    (isFollowing === undefined
      ? undefined
      : isFollowing
        ? 'Following'
        : 'Not following');
  const count =
    subscriberCount === undefined
      ? undefined
      : `${formatCompactNumber(subscriberCount)} subscribers`;

  return [count, status].filter(Boolean).join(' • ');
}

function resolveDomainVerificationMeta(hostedModel: HostedSurfaceModel) {
  if (!hostedModel.publishing.customDomain) {
    return undefined;
  }

  const status = hostedModel.publishing.domainStatus;
  if (!status) {
    return 'Pending verification';
  }

  if (status === 'verified') {
    return 'Verified and ready for traffic';
  }

  if (status === 'pending-verification') {
    return 'Pending verification';
  }

  return 'Needs attention';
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

function resolveReviewerAssignments(
  draft: DraftChangelogBatch | undefined,
  project: CloudProject,
) {
  const draftRecord = draft as unknown as Record<string, unknown>;
  const rawAssignments =
    readArray(draftRecord, ['reviewerAssignments', 'reviewers', 'assignees']) ??
    [];

  if (rawAssignments.length > 0) {
    return rawAssignments
      .map((entry, index) => normalizeReviewerAssignment(entry, index))
      .filter(
        (
          assignment,
        ): assignment is {
          id: string;
          name: string;
          role: string;
          state: string;
          tone: string;
        } => Boolean(assignment),
      );
  }

  const fallback = project.reviewQueue.slice(0, 3).map((decision, index) => ({
    id: decision.id,
    name: decision.reviewer,
    role: index === 0 ? 'Primary reviewer' : 'Reviewer',
    state: decision.state.replace(/_/g, ' '),
    tone: decision.state === 'approved' ? 'live' : 'draft',
  }));

  return fallback.length > 0
    ? fallback
    : [
        {
          id: 'reviewer-ready',
          name: 'Reviewer assignment ready',
          role: 'Pending backend data',
          state: 'pending',
          tone: 'draft',
        },
      ];
}

function normalizeReviewerAssignment(value: unknown, index: number) {
  const record = value as Record<string, unknown>;
  const name = readString(record, ['name', 'reviewer', 'label']);
  if (!name) {
    return null;
  }

  const rawState =
    readString(record, ['state', 'status', 'decision']) ?? 'pending';
  return {
    id: readString(record, ['id']) ?? `assignment-${index}`,
    name,
    role: readString(record, ['role', 'title']) ?? 'Reviewer',
    state: rawState.replace(/_/g, ' '),
    tone:
      rawState === 'approved'
        ? 'live'
        : rawState === 'changes_requested'
          ? 'attention'
          : 'draft',
  };
}

function resolveAnalyticsSnapshot(analytics: {
  pageViews: number;
  featuredLinkClicks: number;
  followSubmits: number;
  subscriptions: number;
  channelPublishes: number;
  deliverySuccesses: number;
  deliveryFailures: number;
}) {
  return [
    {
      label: 'Views',
      value: formatMetricValue(analytics.pageViews) ?? '0',
    },
    {
      label: 'Subscriptions',
      value: formatMetricValue(analytics.subscriptions) ?? '0',
    },
    {
      label: 'Deliveries',
      value: `${analytics.deliverySuccesses}/${analytics.channelPublishes}`,
    },
  ];
}

function formatMetricValue(value: number | undefined) {
  return value === undefined ? undefined : formatCompactNumber(value);
}

function readArray(
  record: Record<string, unknown>,
  keys: string[],
): unknown[] | undefined {
  for (const key of keys) {
    const value = record[key];
    if (Array.isArray(value)) {
      return value;
    }
  }

  return undefined;
}
