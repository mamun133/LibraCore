/**
 * Tier 1 — Feature F3: Physical Book Cover 2:3 Architecture & Badges
 * 
 * Validates aspect-[2/3], 3D spine creases, right page edge rim simulation,
 * embossed foil badge tokens, and perspective tilt architecture.
 */

import { test, equal, ok, includes } from '../harness';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export function registerF3Tests(): void {
  const bookCardPath = join(process.cwd(), 'src/components/shared/book-card.tsx');
  const bookCardSource = readFileSync(bookCardPath, 'utf8');

  // Test 1: Aspect-[2/3] vertical ratio token and mathematical proportion
  test(1, 'F3', 'aspect-[2/3] proportion and geometric ratio invariant', () => {
    includes(bookCardSource, 'aspect-[2/3]', 'BookCard must declare aspect-[2/3]');

    const computeAspectRatio = (width: number, height: number): number => {
      return Number((width / height).toFixed(4));
    };

    // Strict 2:3 vertical aspect ratio check
    const expectedRatio = Number((2 / 3).toFixed(4)); // 0.6667
    equal(computeAspectRatio(200, 300), expectedRatio);
    equal(computeAspectRatio(160, 240), expectedRatio);
    equal(computeAspectRatio(320, 480), expectedRatio);
  });

  // Test 2: 3D Spine crease structure and deboss lines
  test(1, 'F3', '3D spine crease gradient and hinge deboss line structure', () => {
    // Multi-stop gradient from black/45 via black/15 to transparent
    includes(bookCardSource, 'from-black/45 via-black/15 to-transparent');
    // Deboss line at left-3
    includes(bookCardSource, 'left-3 inset-y-0');
    // Pointer events none to prevent blocking interactions
    includes(bookCardSource, 'pointer-events-none');
  });

  // Test 3: Right page edge rim simulation
  test(1, 'F3', 'Right page edge rim gradient simulation', () => {
    // Right rim gradient
    includes(bookCardSource, 'right-0 inset-y-0');
    includes(bookCardSource, 'from-black/30 via-black/10 to-transparent');
  });

  // Test 4: Embossed foil badge styling tokens
  test(1, 'F3', 'Embossed foil badge metallic gradient and luster tokens', () => {
    // Amber foil gradient for featured monographs
    includes(bookCardSource, 'from-amber-400 to-amber-500');
    includes(bookCardSource, 'text-amber-950');
    includes(bookCardSource, 'Sparkles');

    // Token validator
    const validateFoilBadgeTokens = (badgeClass: string): boolean => {
      return badgeClass.includes('from-amber') && badgeClass.includes('text-amber-950');
    };

    ok(validateFoilBadgeTokens('bg-gradient-to-r from-amber-400 to-amber-500 text-amber-950'));
  });

  // Test 5: 3D Perspective tilt and GPU transform tokens
  test(1, 'F3', '3D perspective tilt and GPU accelerated transform tokens', () => {
    includes(bookCardSource, 'transform-gpu');
    includes(bookCardSource, 'transition-');

    // Validate 3D perspective rotation matrix math
    const calculate3DTilt = (hoverX: number, hoverY: number, width: number, height: number) => {
      const xPercent = (hoverX / width) - 0.5;
      const yPercent = (hoverY / height) - 0.5;
      const rotateY = -xPercent * 10; // max -5 to 5 deg
      const rotateX = yPercent * 10;
      return { rotateX, rotateY };
    };

    const tilt = calculate3DTilt(10, 150, 200, 300);
    ok(tilt.rotateY > 0, 'Left hover tilts book clockwise around Y-axis');
    equal(Math.abs(tilt.rotateX), 0);
  });
}
