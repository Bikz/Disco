import { resolveDiscoCloudRuntime } from '../core/convex-runtime';
import { useConvexCloudProject } from './useConvexCloudProject';
import { useDisabledCloudProject } from './useDisabledCloudProject';
import { useLocalCloudProject } from './useLocalCloudProject';

const runtime = resolveDiscoCloudRuntime(import.meta.env);

export const useCloudProject =
  runtime.mode === 'convex-ready'
    ? useConvexCloudProject
    : runtime.mode === 'production-misconfigured'
      ? useDisabledCloudProject
      : runtime.apiUrl
        ? useLocalCloudProject
        : useLocalCloudProject;
