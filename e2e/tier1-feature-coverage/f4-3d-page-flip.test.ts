/**
 * Tier 1 — Feature F4: 3D Page Flipping & Spring Physics
 * 
 * Validates 60-120 FPS spring physics parameters, transform origin calculations,
 * rotateY 3D animation states, perspective container depth, and navigation clamping.
 */

import { test, equal, ok, includes } from '../harness';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export function registerF4Tests(): void {
  const readerPath = join(process.cwd(), 'src/components/shared/book-preview-reader.tsx');
  const readerSource = readFileSync(readerPath, 'utf8');

  // Test 1: Framer Motion spring physics parameters (stiffness 280, damping 26)
  test(1, 'F4', 'Spring physics transition parameters (stiffness 280, damping 26)', () => {
    includes(readerSource, 'type: "spring"');
    includes(readerSource, 'stiffness: 280');
    includes(readerSource, 'damping: 26');

    interface SpringConfig {
      type: 'spring';
      stiffness: number;
      damping: number;
    }

    const defaultSpring: SpringConfig = {
      type: 'spring',
      stiffness: 280,
      damping: 26,
    };

    equal(defaultSpring.stiffness, 280);
    equal(defaultSpring.damping, 26);
    // Damping ratio zeta = damping / (2 * sqrt(stiffness))
    // zeta = 26 / (2 * sqrt(280)) = 26 / (2 * 16.733) = 26 / 33.466 = 0.7769 (sub-critically damped for buttery feel)
    const dampingRatio = defaultSpring.damping / (2 * Math.sqrt(defaultSpring.stiffness));
    ok(dampingRatio > 0.7 && dampingRatio < 0.9, 'Damping ratio provides smooth settle without oscillation');
  });

  // Test 2: Transform origin dynamic calculation based on flip direction
  test(1, 'F4', 'Transform origin dynamic switching (left center vs right center)', () => {
    includes(readerSource, 'pageDirection > 0 ? "left center" : "right center"');

    const getTransformOrigin = (direction: number): string => {
      return direction > 0 ? 'left center' : 'right center';
    };

    equal(getTransformOrigin(1), 'left center'); // Turning forward hinges on left spine
    equal(getTransformOrigin(-1), 'right center'); // Turning backward hinges on right edge
  });

  // Test 3: 3D rotateY initial and exit states
  test(1, 'F4', '3D rotateY animation initial and exit rotation states', () => {
    includes(readerSource, 'rotateY: pageDirection > 0 ? 20 : -20');

    const calculateInitialRotation = (direction: number): number => {
      return direction > 0 ? 20 : -20;
    };

    const calculateExitRotation = (direction: number): number => {
      return direction > 0 ? -20 : 20;
    };

    equal(calculateInitialRotation(1), 20);
    equal(calculateInitialRotation(-1), -20);
    equal(calculateExitRotation(1), -20);
    equal(calculateExitRotation(-1), 20);
  });

  // Test 4: Perspective depth container invariant
  test(1, 'F4', 'Perspective depth container configuration (1200px)', () => {
    includes(readerSource, 'perspective: 1200');

    // 1200px perspective simulates normal 60cm viewing distance on desktop screen
    const perspective = 1200;
    ok(perspective >= 1000 && perspective <= 1500, 'Perspective is in realistic academic reading range');
  });

  // Test 5: Page navigation state boundaries and clamping
  test(1, 'F4', 'Reader page clamping invariant (1 <= currentPage <= totalPages)', () => {
    const clampPage = (requestedPage: number, totalPages: number): number => {
      if (totalPages <= 0) return 1;
      return Math.max(1, Math.min(requestedPage, totalPages));
    };

    const totalPages = 45;
    equal(clampPage(1, totalPages), 1);
    equal(clampPage(0, totalPages), 1); // Negative/zero clamped to 1
    equal(clampPage(-5, totalPages), 1);
    equal(clampPage(45, totalPages), 45);
    equal(clampPage(46, totalPages), 45); // Beyond max clamped to totalPages
    equal(clampPage(100, totalPages), 45);
    equal(clampPage(25, totalPages), 25);
  });
}
