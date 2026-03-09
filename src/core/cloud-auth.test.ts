import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createCloudProject, createCloudViewerContext } from './cloud';
import {
  buildDiscoAuthSession,
  canClaimWorkspaceOwnership,
  createCloudAuthSnapshot,
  isFallbackAuthSubject,
} from './cloud-auth';
import { mergeConfig } from './config';
import { bundleCommits } from './generation';
import type { RepoCommitRecord } from './types';

const commits: RepoCommitRecord[] = [
  {
    hash: 'seed123',
    subject: 'feat: launch hosted changelog page',
    body: '',
    author: 'Disco',
    committedAt: '2026-03-08T15:00:00.000Z',
    files: ['src/app/changelog/page.tsx'],
    type: 'feat',
    scope: null,
  },
];

describe('cloud-auth', () => {
  test('detects demo and local auth subjects as fallback identities', () => {
    assert.equal(isFallbackAuthSubject('demo:operator@acme.test'), true);
    assert.equal(isFallbackAuthSubject('local:operator'), true);
    assert.equal(
      isFallbackAuthSubject('https://auth.disco.test|user_123'),
      false,
    );
    assert.equal(isFallbackAuthSubject(undefined), true);
  });

  test('allows hosted ownership claim when the workspace owner is still demo-backed', () => {
    assert.equal(canClaimWorkspaceOwnership('demo:operator@acme.test'), true);
    assert.equal(canClaimWorkspaceOwnership('local:operator'), true);
    assert.equal(
      canClaimWorkspaceOwnership('https://auth.disco.test|owner_1'),
      false,
    );
  });

  test('prefers hosted auth sessions when the backend reports a hosted viewer', () => {
    const config = mergeConfig({
      productName: 'Acme',
      repoPath: '../acme',
    });
    const feed = {
      project: {
        name: 'Acme',
        slug: 'acme',
        targetRepo: '../acme',
        generatedAt: '2026-03-08T15:30:00.000Z',
        publishedAt: '2026-03-08T16:00:00.000Z',
        sourceOfTruth: 'git' as const,
        reviewMode: 'app-writeback' as const,
      },
      overview: {
        entries: 1,
        commitsConsidered: 1,
        customerVisibleCommits: 1,
        shippingIntensity: 'quiet' as const,
        mode: 'deploy' as const,
        shippedAccuracy: 'git-inferred' as const,
      },
      entries: bundleCommits(commits, config),
    };
    const project = createCloudProject(feed, undefined, config);
    const viewer = createCloudViewerContext(project, {
      ...createCloudViewerContext(project),
      user: {
        ...createCloudViewerContext(project).user,
        name: 'Avery Product',
        email: 'avery@acme.test',
        authSubject: 'https://auth.disco.test|user_123',
      },
    });

    const session = buildDiscoAuthSession(
      viewer,
      createCloudAuthSnapshot(
        'convex',
        'authenticated',
        'hosted',
        'https://auth.disco.test|user_123',
      ),
      {
        status: 'signed-out',
        mode: 'demo',
      },
    );

    assert.equal(session.status, 'signed-in');
    assert.equal(session.mode, 'hosted');
    assert.equal(session.user?.email, 'avery@acme.test');
  });

  test('keeps fallback demo session when hosted auth is unavailable', () => {
    const session = buildDiscoAuthSession(
      createCloudViewerContext(
        createCloudProject(
          {
            project: {
              name: 'Acme',
              slug: 'acme',
              targetRepo: '../acme',
              generatedAt: '2026-03-08T15:30:00.000Z',
              publishedAt: '2026-03-08T16:00:00.000Z',
              sourceOfTruth: 'git' as const,
              reviewMode: 'app-writeback' as const,
            },
            overview: {
              entries: 1,
              commitsConsidered: 1,
              customerVisibleCommits: 1,
              shippingIntensity: 'quiet' as const,
              mode: 'deploy' as const,
              shippedAccuracy: 'git-inferred' as const,
            },
            entries: bundleCommits(
              commits,
              mergeConfig({ productName: 'Acme', repoPath: '../acme' }),
            ),
          },
          undefined,
          mergeConfig({ productName: 'Acme', repoPath: '../acme' }),
        ),
      ),
      createCloudAuthSnapshot('none', 'unauthenticated', 'fallback'),
      {
        status: 'signed-in',
        mode: 'demo',
        role: 'admin',
        user: {
          name: 'Demo Operator',
          email: 'demo@acme.test',
          authSubject: 'demo:demo@acme.test',
        },
      },
    );

    assert.equal(session.mode, 'demo');
    assert.equal(session.user?.email, 'demo@acme.test');
  });
});
