import { spawnSync } from 'node:child_process';

import type { DiscoConfig, RepoCommitRecord } from './types';

export async function collectCommits(
  repoPath: string,
  config: DiscoConfig,
): Promise<RepoCommitRecord[]> {
  const days = config.bundling?.days ?? 120;
  const maxEntries = config.bundling?.maxEntries ?? 36;
  const mode = config.bundling?.mode ?? 'deploy';
  const maxCount = maxEntries * (mode === 'deploy' ? 4 : 14);
  return collectCommitsInWindow(repoPath, days, maxCount);
}

export async function collectCommitsInWindow(
  repoPath: string,
  days: number,
  maxCount: number,
): Promise<RepoCommitRecord[]> {
  const format = '%H%x1f%s%x1f%an%x1f%aI%x1f%b%x1e';

  const result = spawnSync(
    'git',
    [
      '-C',
      repoPath,
      'log',
      `--since=${days}.days`,
      `--max-count=${maxCount}`,
      `--pretty=format:${format}`,
      '--no-merges',
    ],
    { encoding: 'utf8' },
  );

  if (result.status !== 0) {
    throw new Error(result.stderr || `git log failed for ${repoPath}`);
  }

  const commits = result.stdout
    .split('\x1e')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map(parseCommitRecord);

  return commits.map((commit) => ({
    ...commit,
    files: listCommitFiles(repoPath, commit.hash),
  }));
}

export function parseCommitRecord(rawRecord: string): RepoCommitRecord {
  const [meta] = rawRecord.split('\n');
  const [hash, subject, author, committedAt, body] = meta.split('\x1f');
  const { type, scope } = parseSubject(subject);

  return {
    hash,
    subject,
    body: body?.trim() ?? '',
    author,
    committedAt,
    files: [],
    type,
    scope,
  };
}

export function parseSubject(subject: string) {
  const match =
    /^(?<type>[a-zA-Z]+)(?:\((?<scope>[^)]+)\))?!?: (?<message>.+)$/.exec(
      subject,
    );
  if (!match?.groups) {
    return { type: 'fix', scope: null };
  }

  return {
    type: match.groups.type.toLowerCase(),
    scope: match.groups.scope ?? null,
  };
}

function listCommitFiles(repoPath: string, hash: string) {
  const result = spawnSync(
    'git',
    ['-C', repoPath, 'show', '--pretty=format:', '--name-only', hash],
    { encoding: 'utf8' },
  );

  if (result.status !== 0) {
    return [];
  }

  return result.stdout
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}
