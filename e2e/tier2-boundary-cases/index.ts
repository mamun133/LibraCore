import { registerF1BoundaryTests } from './f1-boundaries.test';
import { registerF2AdversarialTests } from './f2-ssrf-adversarial.test';
import { registerF3BoundaryTests } from './f3-aspect-ratio-limits.test';
import { registerF4BoundaryTests } from './f4-spring-physics-limits.test';
import { registerF5CenteringTests } from './f5-centering-extremes.test';
import { registerF6BoundaryTests } from './f6-batch-upload-edge-cases.test';
import { registerF7GalleryBoundaryTests } from './f7-gallery-malformed-json.test';
import { registerF8AudioBoundaryTests } from './f8-audio-extreme-durations.test';

export function registerTier2Suites(): void {
  registerF1BoundaryTests();
  registerF2AdversarialTests();
  registerF3BoundaryTests();
  registerF4BoundaryTests();
  registerF5CenteringTests();
  registerF6BoundaryTests();
  registerF7GalleryBoundaryTests();
  registerF8AudioBoundaryTests();
}
