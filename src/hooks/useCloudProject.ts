import { useConvexCloudProject } from './useConvexCloudProject';
import { useLocalCloudProject } from './useLocalCloudProject';

const prefersHostedApi = Boolean(import.meta.env.VITE_DISCO_API_URL);
const prefersConvex = Boolean(import.meta.env.VITE_CONVEX_URL);

export const useCloudProject = prefersConvex
  ? useConvexCloudProject
  : prefersHostedApi
    ? useLocalCloudProject
    : useLocalCloudProject;
