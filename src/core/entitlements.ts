import type {
  HostedPageSettingsUpdate,
  OutputChannelKind,
  Workspace,
} from './types';

export interface WorkspaceEntitlements {
  plan: Workspace['plan'];
  maxProjects: number;
  automationEnabled: boolean;
  widgetEnabled: boolean;
  advancedChannelsEnabled: boolean;
  customDomainsEnabled: boolean;
  pullRequestWritebackEnabled: boolean;
  manualPublishOnly: boolean;
}

export function getWorkspaceEntitlements(
  plan: Workspace['plan'],
): WorkspaceEntitlements {
  if (plan === 'enterprise') {
    return {
      plan,
      maxProjects: 25,
      automationEnabled: true,
      widgetEnabled: true,
      advancedChannelsEnabled: true,
      customDomainsEnabled: true,
      pullRequestWritebackEnabled: true,
      manualPublishOnly: false,
    };
  }

  if (plan === 'growth') {
    return {
      plan,
      maxProjects: 5,
      automationEnabled: true,
      widgetEnabled: true,
      advancedChannelsEnabled: true,
      customDomainsEnabled: false,
      pullRequestWritebackEnabled: true,
      manualPublishOnly: false,
    };
  }

  return {
    plan,
    maxProjects: 1,
    automationEnabled: false,
    widgetEnabled: false,
    advancedChannelsEnabled: false,
    customDomainsEnabled: false,
    pullRequestWritebackEnabled: false,
    manualPublishOnly: true,
  };
}

export function canUseWidget(plan: Workspace['plan']) {
  return getWorkspaceEntitlements(plan).widgetEnabled;
}

export function canUseCustomDomains(plan: Workspace['plan']) {
  return getWorkspaceEntitlements(plan).customDomainsEnabled;
}

export function canUseAutomation(plan: Workspace['plan']) {
  return getWorkspaceEntitlements(plan).automationEnabled;
}

export function canUsePullRequestWriteback(plan: Workspace['plan']) {
  return getWorkspaceEntitlements(plan).pullRequestWritebackEnabled;
}

export function canPublishChannelKind(
  plan: Workspace['plan'],
  kind: OutputChannelKind,
) {
  if (kind === 'hosted-page' || kind === 'embed-feed') {
    return true;
  }

  if (kind === 'widget') {
    return canUseWidget(plan);
  }

  return getWorkspaceEntitlements(plan).advancedChannelsEnabled;
}

export function validateHostedSettingsForPlan(
  plan: Workspace['plan'],
  settings: HostedPageSettingsUpdate,
) {
  if (settings.customDomain?.trim() && !canUseCustomDomains(plan)) {
    throw new Error(
      'Custom domains are available on Disco Enterprise plans only.',
    );
  }
}
