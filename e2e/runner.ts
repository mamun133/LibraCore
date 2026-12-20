#!/usr/bin/env tsx
/**
 * LibraCore Master E2E Test Runner CLI
 * 
 * Executes all 4 tiers of test suites (Features F1 through F8).
 * Supports CLI filtering by --tier and --feature.
 * 
 * Usage:
 *   npx tsx e2e/runner.ts
 *   npx tsx e2e/runner.ts --tier=1
 *   npx tsx e2e/runner.ts --feature=F2
 *   npx tsx e2e/runner.ts --tier=3 --feature=F6
 */

import { runSuites } from './harness';
import { registerTier1Suites } from './tier1-feature-coverage';
import { registerTier2Suites } from './tier2-boundary-cases';
import { registerTier3Suites } from './tier3-cross-feature';
import { registerTier4Suites } from './tier4-application-scenarios';

function parseCliArgs(): { tier?: number; feature?: string; showHelp: boolean } {
  const args = process.argv.slice(2);
  let tier: number | undefined;
  let feature: string | undefined;
  let showHelp = false;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--help' || arg === '-h') {
      showHelp = true;
    } else if (arg.startsWith('--tier=')) {
      tier = parseInt(arg.split('=')[1], 10);
    } else if (arg === '--tier' || arg === '-t') {
      tier = parseInt(args[++i], 10);
    } else if (arg.startsWith('--feature=')) {
      feature = arg.split('=')[1].toUpperCase();
    } else if (arg === '--feature' || arg === '-f') {
      feature = args[++i]?.toUpperCase();
    }
  }

  return { tier, feature, showHelp };
}

function printHelp(): void {
  console.log(`
LibraCore Automated E2E Test Suite Runner

Usage:
  npx tsx e2e/runner.ts [options]
  npm run test:e2e [-- options]

Options:
  --tier=N, -t N         Run only tests for specified tier (1, 2, 3, or 4)
  --feature=FX, -f FX    Run only tests for specified feature (F1 through F8)
  --help, -h             Display this help message and exit

Features:
  F1  Zero-Underline & Type Cleanliness
  F2  Verification Sentinel & SSRF Protection
  F3  Physical Book Cover 2:3 Architecture
  F4  3D Page Flipping & Spring Physics
  F5  Precision Viewport Centered Loader
  F6  Admin Multi-File PDF Ingestion
  F7  Admin Multi-Cover Gallery Ingestion
  F8  Admin HTML5 Audio Metadata Calculation

Tiers:
  Tier 1  Feature Coverage (Category-Partition)
  Tier 2  Boundary & Corner Cases
  Tier 3  Cross-Feature Combinations & Concurrency
  Tier 4  Real-World Application Scenarios
`);
}

async function main(): Promise<void> {
  const { tier, feature, showHelp } = parseCliArgs();

  if (showHelp) {
    printHelp();
    process.exit(0);
  }

  // Register all suites
  registerTier1Suites();
  registerTier2Suites();
  registerTier3Suites();
  registerTier4Suites();

  const result = await runSuites({ tier, feature });

  if (!result.success) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('\nFatal error executing test runner:', err);
  process.exit(1);
});
