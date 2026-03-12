import type { CloudSnapshot } from '../core/cloud-store';
import { DEFAULT_CONFIG, mergeConfig } from '../core/config';
import type { DiscoConfig, ResolvedChannelCredential } from '../core/types';
import { applyChannelCredentialToConfig } from './channel-credentials';

export function buildRuntimeDiscoConfig(
  snapshot: CloudSnapshot,
  options: {
    baseUrl: string;
    repoPath?: string;
    channelCredential?: ResolvedChannelCredential | null;
  },
): DiscoConfig {
  const hostedChannel = snapshot.project.channels.find(
    (channel) => channel.kind === 'hosted-page',
  );
  const feedProject = snapshot.feed.project;
  const repositoryUrl =
    snapshot.project.repository.provider === 'github'
      ? `https://github.com/${snapshot.project.repository.owner}/${snapshot.project.repository.name}`
      : undefined;

  return mergeConfig(
    applyChannelCredentialToConfig(options.channelCredential ?? null, {
      ...DEFAULT_CONFIG,
      productName: feedProject.name,
      repoPath: options.repoPath ?? process.cwd(),
      siteUrl: options.baseUrl,
      repo: {
        provider: snapshot.project.repository.provider,
        defaultBranch: snapshot.project.repository.branch,
        repositoryUrl,
      },
      outputs: {
        ...DEFAULT_CONFIG.outputs,
        hostedPage: {
          ...DEFAULT_CONFIG.outputs?.hostedPage,
          subdomain: hostedChannel?.subdomain,
          customDomain: hostedChannel?.customDomain,
          hero: hostedChannel?.heroOverrides,
          branding: hostedChannel?.brandingOverrides,
          theme: hostedChannel?.themeOverrides,
          content: hostedChannel?.contentOverrides,
        },
        notifications: {
          slack: snapshot.project.channels.some(
            (channel) => channel.kind === 'slack',
          ),
          discord: snapshot.project.channels.some(
            (channel) => channel.kind === 'discord',
          ),
          emailDigest: snapshot.project.channels.some(
            (channel) => channel.kind === 'email-digest',
          ),
        },
      },
      review: {
        ...DEFAULT_CONFIG.review,
        mode: feedProject.reviewMode,
        writebackBranch:
          snapshot.writeback?.branch ?? DEFAULT_CONFIG.review?.writebackBranch,
        writebackStrategy:
          snapshot.writeback?.strategy ??
          DEFAULT_CONFIG.review?.writebackStrategy,
      },
    }),
  );
}
