export { bundleCommits } from './generation/bundle';
export { getDayKey } from './generation/grouping';

export function inferShippingIntensity(size: number) {
  if (size >= 50) {
    return 'loud';
  }
  if (size >= 18) {
    return 'steady';
  }
  return 'quiet';
}
