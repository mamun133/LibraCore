import { registerPairwiseTests } from './pairwise-interactions.test';
import { registerStateConcurrencyTests } from './state-concurrency.test';

export function registerTier3Suites(): void {
  registerPairwiseTests();
  registerStateConcurrencyTests();
}
