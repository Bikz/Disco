import { getWorkspaceEntitlements } from '../../core/entitlements';
import type { CloudProject, CloudViewerContext } from '../../lib/types';

export function BillingPanel(props: {
  apiStatus: 'loading' | 'connected' | 'fallback';
  mutating: boolean;
  project: CloudProject;
  viewer: CloudViewerContext;
  onManageBilling: () => Promise<void>;
  onUpgradePlan: (plan: 'growth' | 'enterprise') => Promise<void>;
}) {
  const isAdmin = props.viewer.membership.role === 'admin';
  const plan = props.project.workspace.plan;
  const canManageBilling = props.apiStatus === 'connected' && isAdmin;
  const entitlements = getWorkspaceEntitlements(plan);

  return (
    <section className="section-heading">
      <div>
        <span className="section-heading__eyebrow">Billing</span>
        <h2>Monetize the hosted control plane</h2>
        <p>
          Git-native changelog generation stays open-core. Hosted review,
          automation, domains, and distribution become the paid surface.
        </p>
      </div>
      <div className="surface-grid">
        <article className="hero__panel panel-card">
          <span className="hero__panel-label">Current plan</span>
          <h2>{labelForPlan(plan)}</h2>
          <p>
            {plan === 'starter'
              ? 'Starter keeps one project live with hosted pages and manual publish.'
              : plan === 'growth'
                ? 'Growth unlocks automation, embeds, and collaboration features.'
                : 'Enterprise is ready for domains, scale, and bespoke rollout support.'}
          </p>
          <div className="settings-form__actions">
            <button
              className="button button--ghost"
              disabled={!canManageBilling || props.mutating}
              onClick={() => {
                void props.onManageBilling();
              }}
              type="button"
            >
              Open billing portal
            </button>
          </div>
          <ul className="meta-list">
            <li>{`${entitlements.maxProjects} active project${entitlements.maxProjects === 1 ? '' : 's'}`}</li>
            <li>
              {entitlements.manualPublishOnly
                ? 'Manual publish and feed-first distribution'
                : 'Automation and background delivery included'}
            </li>
            <li>
              {entitlements.customDomainsEnabled
                ? 'Custom domains enabled'
                : 'Custom domains locked to Enterprise'}
            </li>
          </ul>
          {!isAdmin ? (
            <span className="settings-form__status settings-form__status--attention">
              Billing changes require an admin role.
            </span>
          ) : null}
        </article>

        <article className="hero__panel panel-card">
          <span className="hero__panel-label">Growth</span>
          <h2>Automate changelogs across channels</h2>
          <p>
            Unlock scheduled automation, GitHub PR writeback, Slack and Discord
            delivery, and the embeddable widget.
          </p>
          <div className="settings-form__actions">
            <button
              className="button"
              disabled={
                !canManageBilling || props.mutating || plan === 'growth'
              }
              onClick={() => {
                void props.onUpgradePlan('growth');
              }}
              type="button"
            >
              {plan === 'growth' ? 'Current plan' : 'Upgrade to Growth'}
            </button>
          </div>
        </article>

        <article className="hero__panel panel-card">
          <span className="hero__panel-label">Enterprise</span>
          <h2>Custom domains and premium rollout support</h2>
          <p>
            Add enterprise governance, higher project limits, and custom-domain
            ready hosting for customer-facing changelog destinations.
          </p>
          <div className="settings-form__actions">
            <button
              className="button button--ghost"
              disabled={
                !canManageBilling || props.mutating || plan === 'enterprise'
              }
              onClick={() => {
                void props.onUpgradePlan('enterprise');
              }}
              type="button"
            >
              {plan === 'enterprise' ? 'Current plan' : 'Talk to Disco sales'}
            </button>
          </div>
        </article>
      </div>
    </section>
  );
}

function labelForPlan(plan: CloudProject['workspace']['plan']) {
  if (plan === 'enterprise') {
    return 'Enterprise';
  }
  if (plan === 'growth') {
    return 'Growth';
  }
  return 'Starter';
}
