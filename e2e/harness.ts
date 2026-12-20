/**
 * LibraCore E2E Test Harness & Assertion Framework
 * 
 * Hermetic, zero-dependency, ultra-fast test harness designed for
 * testing LibraCore features F1 through F8 across Tiers 1-4.
 */

export type FeatureId = 'F1' | 'F2' | 'F3' | 'F4' | 'F5' | 'F6' | 'F7' | 'F8';
export type TierId = 1 | 2 | 3 | 4;

export interface TestCase {
  id: string;
  name: string;
  feature: FeatureId;
  tier: TierId;
  fn: () => void | Promise<void>;
}

export interface TestResult {
  test: TestCase;
  passed: boolean;
  durationMs: number;
  error?: Error;
}

export class AssertionError extends Error {
  actual?: unknown;
  expected?: unknown;

  constructor(message: string, actual?: unknown, expected?: unknown) {
    super(message);
    this.name = 'AssertionError';
    this.actual = actual;
    this.expected = expected;
  }
}

// ---------------------------------------------------------------------------
// Assertion Library
// ---------------------------------------------------------------------------

export function assert(condition: unknown, message?: string): asserts condition {
  if (!condition) {
    throw new AssertionError(message || 'Assertion failed: expected condition to be truthy', condition, true);
  }
}

export function ok(condition: unknown, message?: string): asserts condition {
  assert(condition, message);
}

export function equal<T>(actual: T, expected: T, message?: string): void {
  if (actual !== expected) {
    throw new AssertionError(
      message || `Expected strictly equal:\n  Actual:   ${JSON.stringify(actual)}\n  Expected: ${JSON.stringify(expected)}`,
      actual,
      expected
    );
  }
}

export function notEqual<T>(actual: T, expected: T, message?: string): void {
  if (actual === expected) {
    throw new AssertionError(
      message || `Expected values not to equal: ${JSON.stringify(actual)}`,
      actual,
      expected
    );
  }
}

export function deepEqual<T>(actual: T, expected: T, message?: string): void {
  const actualStr = JSON.stringify(actual, Object.keys(actual as any || {}).sort());
  const expectedStr = JSON.stringify(expected, Object.keys(expected as any || {}).sort());
  if (actualStr !== expectedStr) {
    throw new AssertionError(
      message || `Expected deep equal:\n  Actual:   ${actualStr}\n  Expected: ${expectedStr}`,
      actual,
      expected
    );
  }
}

export function match(actual: string, pattern: RegExp, message?: string): void {
  if (!pattern.test(actual)) {
    throw new AssertionError(
      message || `Expected "${actual}" to match pattern ${pattern}`,
      actual,
      pattern
    );
  }
}

export function includes<T>(collection: string | readonly T[] | T[], item: T | string, message?: string): void {
  if (typeof collection === 'string') {
    if (!collection.includes(item as string)) {
      throw new AssertionError(
        message || `Expected string "${collection}" to contain "${item}"`,
        collection,
        item
      );
    }
  } else if (Array.isArray(collection)) {
    if (!collection.includes(item as T)) {
      throw new AssertionError(
        message || `Expected array to contain ${JSON.stringify(item)}`,
        collection,
        item
      );
    }
  } else {
    throw new AssertionError(`Target is neither string nor array`, collection, item);
  }
}

export function throws(
  fn: () => unknown,
  expectedError?: RegExp | string | ((err: unknown) => boolean),
  message?: string
): void {
  let threw = false;
  let caughtError: unknown;
  try {
    fn();
  } catch (err) {
    threw = true;
    caughtError = err;
  }

  if (!threw) {
    throw new AssertionError(message || 'Expected function to throw an error, but it returned normally');
  }

  if (expectedError) {
    verifyErrorMatch(caughtError, expectedError, message);
  }
}

export async function rejects(
  asyncFn: () => Promise<unknown>,
  expectedError?: RegExp | string | ((err: unknown) => boolean),
  message?: string
): Promise<void> {
  let threw = false;
  let caughtError: unknown;
  try {
    await asyncFn();
  } catch (err) {
    threw = true;
    caughtError = err;
  }

  if (!threw) {
    throw new AssertionError(message || 'Expected promise to reject, but it resolved successfully');
  }

  if (expectedError) {
    verifyErrorMatch(caughtError, expectedError, message);
  }
}

function verifyErrorMatch(
  error: unknown,
  expected: RegExp | string | ((err: unknown) => boolean),
  message?: string
): void {
  const errMsg = error instanceof Error ? error.message : String(error);
  if (typeof expected === 'string') {
    if (!errMsg.includes(expected)) {
      throw new AssertionError(
        message || `Expected error message "${errMsg}" to contain "${expected}"`,
        errMsg,
        expected
      );
    }
  } else if (expected instanceof RegExp) {
    if (!expected.test(errMsg)) {
      throw new AssertionError(
        message || `Expected error message "${errMsg}" to match pattern ${expected}`,
        errMsg,
        expected
      );
    }
  } else if (typeof expected === 'function') {
    if (!expected(error)) {
      throw new AssertionError(message || `Error matcher function returned false for error: ${errMsg}`);
    }
  }
}

// ---------------------------------------------------------------------------
// Test Registry & Runner
// ---------------------------------------------------------------------------

const registry: TestCase[] = [];

export function registerTest(
  feature: FeatureId,
  tier: TierId,
  name: string,
  fn: () => void | Promise<void>
): void {
  const id = `[Tier ${tier}][${feature}] ${name}`;
  registry.push({ id, name, feature, tier, fn });
}

export function test(
  tier: TierId,
  feature: FeatureId,
  name: string,
  fn: () => void | Promise<void>
): void {
  registerTest(feature, tier, name, fn);
}

export function getRegisteredTests(): readonly TestCase[] {
  return registry;
}

export function clearRegistry(): void {
  registry.length = 0;
}

// ---------------------------------------------------------------------------
// Matrix Reporting & Runner Execution
// ---------------------------------------------------------------------------

const FEATURE_NAMES: Record<FeatureId, string> = {
  F1: 'Zero-Underline & Type Cleanliness',
  F2: 'Security Sentinel & SSRF Protection',
  F3: 'Physical Book Cover 2:3 Architecture',
  F4: '3D Page Flipping & Spring Physics',
  F5: 'Precision Viewport Centered Loader',
  F6: 'Admin Multi-File PDF Ingestion',
  F7: 'Admin Multi-Cover Gallery Ingestion',
  F8: 'Admin HTML5 Audio Metadata Calc',
};

const ANSI = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  cyan: '\x1b[36m',
  yellow: '\x1b[33m',
  magenta: '\x1b[35m',
};

export async function runSuites(options?: {
  tier?: number;
  feature?: string;
  silent?: boolean;
}): Promise<{ total: number; passed: number; failed: number; durationMs: number; success: boolean }> {
  const startTime = performance.now();
  let testsToRun = [...registry];

  if (options?.tier) {
    testsToRun = testsToRun.filter((t) => t.tier === options.tier);
  }
  if (options?.feature) {
    const featUpper = options.feature.toUpperCase();
    testsToRun = testsToRun.filter((t) => t.feature === featUpper);
  }

  if (!options?.silent) {
    console.log(`\n${ANSI.cyan}${ANSI.bold}======================================================================${ANSI.reset}`);
    console.log(`${ANSI.cyan}${ANSI.bold}  LIBRIS-AI / LIBRACORE E2E AUTOMATED TEST SUITE${ANSI.reset}`);
    console.log(`${ANSI.cyan}${ANSI.bold}======================================================================${ANSI.reset}`);
    if (options?.tier || options?.feature) {
      console.log(`${ANSI.dim}Filters active: ${options.tier ? `Tier=${options.tier} ` : ''}${options.feature ? `Feature=${options.feature}` : ''}${ANSI.reset}\n`);
    } else {
      console.log(`${ANSI.dim}Running all registered test suites hermetically...${ANSI.reset}\n`);
    }
  }

  const results: TestResult[] = [];
  let passedCount = 0;
  let failedCount = 0;

  for (const testCase of testsToRun) {
    const testStart = performance.now();
    try {
      await testCase.fn();
      const durationMs = performance.now() - testStart;
      results.push({ test: testCase, passed: true, durationMs });
      passedCount++;
      if (!options?.silent) {
        console.log(
          `  ${ANSI.green}✔${ANSI.reset} ${ANSI.bold}[Tier ${testCase.tier}][${testCase.feature}]${ANSI.reset} ${testCase.name} ${ANSI.dim}(${durationMs.toFixed(2)}ms)${ANSI.reset}`
        );
      }
    } catch (err) {
      const durationMs = performance.now() - testStart;
      const error = err instanceof Error ? err : new Error(String(err));
      results.push({ test: testCase, passed: false, durationMs, error });
      failedCount++;
      if (!options?.silent) {
        console.log(
          `  ${ANSI.red}✖${ANSI.reset} ${ANSI.bold}[Tier ${testCase.tier}][${testCase.feature}]${ANSI.reset} ${testCase.name} ${ANSI.dim}(${durationMs.toFixed(2)}ms)${ANSI.reset}`
        );
        console.log(`    ${ANSI.red}${error.stack || error.message}${ANSI.reset}`);
      }
    }
  }

  const totalDurationMs = performance.now() - startTime;

  if (!options?.silent) {
    printFeatureMatrix(results);
    console.log(`\n${ANSI.bold}Summary:${ANSI.reset} ${ANSI.green}${passedCount} passed${ANSI.reset}, ${failedCount > 0 ? `${ANSI.red}${failedCount} failed${ANSI.reset}` : '0 failed'} in ${totalDurationMs.toFixed(2)}ms`);
    console.log(`${ANSI.bold}Exit Code:${ANSI.reset} ${failedCount === 0 ? `${ANSI.green}0${ANSI.reset}` : `${ANSI.red}1${ANSI.reset}`}\n`);
  }

  return {
    total: testsToRun.length,
    passed: passedCount,
    failed: failedCount,
    durationMs: totalDurationMs,
    success: failedCount === 0,
  };
}

export function printFeatureMatrix(results: TestResult[]): void {
  console.log(`\n${ANSI.cyan}${ANSI.bold}======================================================================${ANSI.reset}`);
  console.log(`${ANSI.cyan}${ANSI.bold}  FEATURE COVERAGE & TIER MATRIX${ANSI.reset}`);
  console.log(`${ANSI.cyan}${ANSI.bold}======================================================================${ANSI.reset}`);

  const features: FeatureId[] = ['F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8'];

  // Pad helper
  const pad = (str: string, len: number) => str.padEnd(len);
  const padCenter = (str: string, len: number) => {
    const totalPad = len - str.length;
    const left = Math.floor(totalPad / 2);
    const right = totalPad - left;
    return ' '.repeat(Math.max(0, left)) + str + ' '.repeat(Math.max(0, right));
  };

  console.log(`┌──────────────────────────────────────────┬────────┬────────┬────────┬────────┬────────┬────────┐`);
  console.log(`│ ${pad('Feature Description', 40)} │ ${padCenter('Tier 1', 6)} │ ${padCenter('Tier 2', 6)} │ ${padCenter('Tier 3', 6)} │ ${padCenter('Tier 4', 6)} │ ${padCenter('Total', 6)} │ ${padCenter('Status', 6)} │`);
  console.log(`├──────────────────────────────────────────┼────────┼────────┼────────┼────────┼────────┼────────┤`);

  const tierTotals = { 1: { pass: 0, total: 0 }, 2: { pass: 0, total: 0 }, 3: { pass: 0, total: 0 }, 4: { pass: 0, total: 0 } };
  let grandPassed = 0;
  let grandTotal = 0;

  for (const f of features) {
    const fResults = results.filter((r) => r.test.feature === f);
    const counts: Record<number, { pass: number; total: number }> = {
      1: { pass: 0, total: 0 },
      2: { pass: 0, total: 0 },
      3: { pass: 0, total: 0 },
      4: { pass: 0, total: 0 },
    };

    for (const r of fResults) {
      counts[r.test.tier].total++;
      if (r.passed) counts[r.test.tier].pass++;
    }

    for (const t of [1, 2, 3, 4] as const) {
      tierTotals[t].total += counts[t].total;
      tierTotals[t].pass += counts[t].pass;
    }

    const fTotal = counts[1].total + counts[2].total + counts[3].total + counts[4].total;
    const fPassed = counts[1].pass + counts[2].pass + counts[3].pass + counts[4].pass;
    grandTotal += fTotal;
    grandPassed += fPassed;

    const allPassed = fTotal > 0 && fPassed === fTotal;
    const statusStr = fTotal === 0 ? ' N/A  ' : allPassed ? `${ANSI.green} PASS ${ANSI.reset}` : `${ANSI.red} FAIL ${ANSI.reset}`;
    const nameLabel = `${f}: ${FEATURE_NAMES[f]}`;

    console.log(
      `│ ${pad(nameLabel, 40)} │ ${padCenter(`${counts[1].pass}/${counts[1].total}`, 6)} │ ${padCenter(`${counts[2].pass}/${counts[2].total}`, 6)} │ ${padCenter(`${counts[3].pass}/${counts[3].total}`, 6)} │ ${padCenter(`${counts[4].pass}/${counts[4].total}`, 6)} │ ${padCenter(`${fPassed}/${fTotal}`, 6)} │ ${statusStr} │`
    );
  }

  console.log(`├──────────────────────────────────────────┼────────┼────────┼────────┼────────┼────────┼────────┤`);
  const grandStatus = grandTotal > 0 && grandPassed === grandTotal ? `${ANSI.green} PASS ${ANSI.reset}` : `${ANSI.red} FAIL ${ANSI.reset}`;
  console.log(
    `│ ${pad('TOTALS', 40)} │ ${padCenter(`${tierTotals[1].pass}/${tierTotals[1].total}`, 6)} │ ${padCenter(`${tierTotals[2].pass}/${tierTotals[2].total}`, 6)} │ ${padCenter(`${tierTotals[3].pass}/${tierTotals[3].total}`, 6)} │ ${padCenter(`${tierTotals[4].pass}/${tierTotals[4].total}`, 6)} │ ${padCenter(`${grandPassed}/${grandTotal}`, 6)} │ ${grandStatus} │`
  );
  console.log(`└──────────────────────────────────────────┴────────┴────────┴────────┴────────┴────────┴────────┘`);
}
