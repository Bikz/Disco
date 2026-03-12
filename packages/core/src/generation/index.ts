export { bundleCommits } from './bundle';
export { getDayKey } from './grouping';

export function inferShippingIntensity(size: number) {
  if (size >= 50) {
    return 'loud';
  }
  if (size >= 18) {
    return 'steady';
  }
  return 'quiet';
}
