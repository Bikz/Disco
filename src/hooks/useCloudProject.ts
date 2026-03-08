import { useConvexCloudProject } from './useConvexCloudProject';
import { useLocalCloudProject } from './useLocalCloudProject';

const prefersConvex = Boolean(import.meta.env.VITE_CONVEX_URL);

export const useCloudProject = prefersConvex
  ? useConvexCloudProject
  : useLocalCloudProject;
