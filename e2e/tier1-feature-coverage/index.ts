import { registerF1Tests } from './f1-type-cleanliness.test';
import { registerF2Tests } from './f2-security-sentinel.test';
import { registerF3Tests } from './f3-book-cover-2-3.test';
import { registerF4Tests } from './f4-3d-page-flip.test';
import { registerF5Tests } from './f5-precision-loader.test';
import { registerF6Tests } from './f6-multi-pdf-upload.test';
import { registerF7Tests } from './f7-multi-cover-gallery.test';
import { registerF8Tests } from './f8-audio-metadata.test';

export function registerTier1Suites(): void {
  registerF1Tests();
  registerF2Tests();
  registerF3Tests();
  registerF4Tests();
  registerF5Tests();
  registerF6Tests();
  registerF7Tests();
  registerF8Tests();
}
