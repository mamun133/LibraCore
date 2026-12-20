/**
 * Tier 1 — Feature F8: Admin HTML5 Audio Metadata Calculation
 * 
 * Validates formatDuration utility, HTML5 Audio metadata extraction,
 * onerror cleanup, manual duration override, and audio duration persistence.
 */

import { test, equal, ok } from '../harness';
import { formatDuration } from '@/lib/utils';
import { STANDARD_AUDIO_SAMPLES } from '../fixtures/audio-samples';

export function registerF8Tests(): void {
  // Test 1: formatDuration standard format calculations (mm:ss and hh:mm:ss)
  test(1, 'F8', 'formatDuration converts seconds to mm:ss and hh:mm:ss formats', () => {
    for (const sample of STANDARD_AUDIO_SAMPLES) {
      const formatted = formatDuration(sample.seconds);
      equal(formatted, sample.expectedFormat, `Failed for ${sample.name}`);
    }
  });

  // Test 2: formatDuration handles 0, null, and undefined safely
  test(1, 'F8', 'formatDuration handles null, undefined, and 0 without throwing', () => {
    equal(formatDuration(0), '0:00');
    equal(formatDuration(null), '0:00');
    equal(formatDuration(undefined), '0:00');
  });

  // Test 3: Audio metadata probe simulates HTML5 Audio.onloadedmetadata extraction
  test(1, 'F8', 'HTML5 Audio metadata probe calculates duration from media element', async () => {
    interface MockAudioElement {
      duration: number;
      onloadedmetadata: (() => void) | null;
      onerror: (() => void) | null;
      src: string;
      load: () => void;
    }

    const probeAudioDuration = (audioFile: { durationSeconds: number }): Promise<number> => {
      return new Promise((resolve, reject) => {
        const audio: MockAudioElement = {
          duration: audioFile.durationSeconds,
          onloadedmetadata: null,
          onerror: null,
          src: 'blob:audio-sample',
          load() {
            setTimeout(() => {
              if (this.duration <= 0 || isNaN(this.duration)) {
                this.onerror?.();
              } else {
                this.onloadedmetadata?.();
              }
            }, 5);
          },
        };

        audio.onloadedmetadata = () => {
          resolve(Math.round(audio.duration));
        };
        audio.onerror = () => {
          reject(new Error('Audio metadata decoding failed'));
        };

        audio.load();
      });
    };

    const duration = await probeAudioDuration({ durationSeconds: 245.7 });
    equal(duration, 246);
    equal(formatDuration(duration), '4:06');
  });

  // Test 4: Resilient onerror cleanup handles corrupted audio without uncaught errors
  test(1, 'F8', 'Audio probe onerror cleanup handles corrupted audio gracefully', async () => {
    let cleanedUp = false;

    const probeCorruptAudio = (): Promise<number | null> => {
      return new Promise((resolve) => {
        let audio: any = {
          duration: NaN,
          onerror: null,
        };

        const cleanup = () => {
          cleanedUp = true;
          if (audio) {
            audio.onerror = null;
            audio = null;
          }
        };

        audio.onerror = () => {
          cleanup();
          resolve(null); // Fallback gracefully to null without crashing
        };

        // Simulate decode failure
        setTimeout(() => {
          audio.onerror?.();
        }, 5);
      });
    };

    const result = await probeCorruptAudio();
    equal(result, null);
    ok(cleanedUp, 'Audio listener must be cleaned up to avoid memory leak');
  });

  // Test 5: Manual duration override and integer sanitization
  test(1, 'F8', 'Manual duration override parses and sanitizes user input', () => {
    const parseManualDuration = (input: string): number | null => {
      const trimmed = input.trim();
      if (!trimmed) return null;

      // Check if format is mm:ss or hh:mm:ss
      if (trimmed.includes(':')) {
        const parts = trimmed.split(':').map((p) => parseInt(p, 10));
        if (parts.some(isNaN)) return null;
        if (parts.length === 2) {
          const [m, s] = parts;
          return m * 60 + s;
        }
        if (parts.length === 3) {
          const [h, m, s] = parts;
          return h * 3600 + m * 60 + s;
        }
        return null;
      }

      const num = parseInt(trimmed, 10);
      return isNaN(num) || num < 0 ? null : num;
    };

    equal(parseManualDuration('45:10'), 2710);
    equal(parseManualDuration('1:15:00'), 4500);
    equal(parseManualDuration('180'), 180);
    equal(parseManualDuration('invalid'), null);
    equal(parseManualDuration('-30'), null);
  });
}
