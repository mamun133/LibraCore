/**
 * Tier 2 — Boundary Cases: Feature F7 (Admin Multi-Cover Gallery Ingestion)
 * 
 * Stresses malformed JSON gallery payloads: truncated arrays, mixed primitive types,
 * empty arrays, whitespace-only entries, prototype injection attempts, and boundary fallbacks.
 */

import { test, equal, deepEqual, ok } from '../harness';
import { getCoverUrl, getAllCoverImages, DEFAULT_BOOK_COVER } from '@/lib/utils';
import { MALFORMED_COVER_FIXTURES, VALID_COVER_FIXTURES } from '../fixtures/covers';

export function registerF7GalleryBoundaryTests(): void {
  // Boundary 1: Truncated / malformed JSON strings never throw unhandled syntax errors
  test(2, 'F7', 'Malformed JSON gallery strings gracefully fall back without throwing', () => {
    const brokenCases = [
      '["https://cdn.example.org/cover1.jpg"', // Unclosed bracket
      '["https://cdn.example.org/cover1.jpg",', // Trailing comma syntax error
      '{ "url": "https://cdn.example.org/cover1.jpg" }', // Object instead of array
      '[undefined]', // Invalid JSON token
      '{"covers": ["https://cdn.example.org/1.jpg"]}',
    ];

    for (const broken of brokenCases) {
      // getCoverUrl should return string without crashing
      const primary = getCoverUrl(broken);
      ok(typeof primary === 'string', 'Primary cover must be a string');
      ok(primary.length > 0, 'Primary cover must not be empty');

      // getAllCoverImages should return an array of strings
      const all = getAllCoverImages(broken);
      ok(Array.isArray(all), 'getAllCoverImages must return an array');
      ok(all.length >= 1, 'getAllCoverImages must return at least 1 image');
      equal(typeof all[0], 'string');
    }
  });

  // Boundary 2: Mixed primitive types (numbers, booleans, null, nested objects)
  test(2, 'F7', 'JSON gallery arrays with mixed types filter out non-string items', () => {
    const mixedPayload = JSON.stringify([
      12345,
      null,
      false,
      { malicious: 'payload' },
      'https://cdn.example.org/valid-first.jpg',
      '',
      '   ',
      'https://cdn.example.org/valid-second.jpg',
    ]);

    const all = getAllCoverImages(mixedPayload);
    // Should filter to only valid, non-empty trimmed strings
    deepEqual(all, [
      'https://cdn.example.org/valid-first.jpg',
      'https://cdn.example.org/valid-second.jpg',
    ]);
  });

  // Boundary 3: Empty array "[]" and whitespace-only elements fallback to default cover
  test(2, 'F7', 'Empty array "[]" and whitespace-only items fallback to DEFAULT_BOOK_COVER', () => {
    equal(getCoverUrl('[]'), DEFAULT_BOOK_COVER);
    deepEqual(getAllCoverImages('[]'), [DEFAULT_BOOK_COVER]);

    const whitespaceArray = JSON.stringify(['', '   ', '\t\n']);
    equal(getCoverUrl(whitespaceArray), DEFAULT_BOOK_COVER);
    deepEqual(getAllCoverImages(whitespaceArray), [DEFAULT_BOOK_COVER]);
  });

  // Boundary 4: Large gallery payloads (100+ images) parse cleanly and preserve ordering
  test(2, 'F7', 'Large multi-cover gallery payloads (100+ images) preserve ordering and performance', () => {
    const urls: string[] = [];
    for (let i = 0; i < 150; i++) {
      urls.push(`https://cdn.example.org/plates/plate-${i.toString().padStart(3, '0')}.webp`);
    }
    const massiveJson = JSON.stringify(urls);

    const primary = getCoverUrl(massiveJson);
    equal(primary, 'https://cdn.example.org/plates/plate-000.webp');

    const all = getAllCoverImages(massiveJson);
    equal(all.length, 150);
    equal(all[0], 'https://cdn.example.org/plates/plate-000.webp');
    equal(all[149], 'https://cdn.example.org/plates/plate-149.webp');
  });

  // Boundary 5: Prototype pollution and unexpected object structures do not poison array
  test(2, 'F7', 'Prototype injection and nested prototype keys are rejected by type guards', () => {
    const maliciousPayload = '[{"__proto__":{"polluted":true}}, "https://cdn.example.org/clean.jpg"]';
    
    const all = getAllCoverImages(maliciousPayload);
    equal(all.length, 1);
    equal(all[0], 'https://cdn.example.org/clean.jpg');
    // Ensure prototype was not polluted
    equal((Object.prototype as any).polluted, undefined);
  });

  // Boundary 6: Valid and malformed fixtures from covers fixture suite pass contract checks
  test(2, 'F7', 'Standard cover fixtures pass all primary and count assertions', () => {
    for (const fixture of VALID_COVER_FIXTURES) {
      const primary = getCoverUrl(fixture.input);
      equal(primary, fixture.expectedPrimary, `Primary mismatch for ${fixture.name}`);
      const all = getAllCoverImages(fixture.input);
      equal(all.length, fixture.expectedAllCount, `Count mismatch for ${fixture.name}`);
    }

    for (const fixture of MALFORMED_COVER_FIXTURES) {
      const primary = getCoverUrl(fixture.input);
      equal(primary, fixture.expectedPrimary, `Primary mismatch for ${fixture.name}`);
    }
  });
}
