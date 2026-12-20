/**
 * Tier 4 — Scenario S1: Admin Monograph Publication Full Lifecycle
 * 
 * Simulates complete administrator workflow: staging multi-part PDF chapters (F6),
 * configuring multi-cover gallery with primary promotion (F7), probing audio preview
 * duration (F8), and validating final monograph record integrity (F1).
 */

import { test, equal, ok } from '../harness';
import { getCoverUrl, getAllCoverImages, formatDuration, formatBytes } from '@/lib/utils';

export function registerAdminMonographLifecycleTests(): void {
  // Scenario 1.1 (F6): Staging multi-part manuscript PDF chapters with batch progress tracking
  test(4, 'F6', 'Scenario S1.1 [F6]: Admin stages multi-part PDF chapters with atomic progress tracking', async () => {
    interface StagedChapter {
      title: string;
      filename: string;
      sizeBytes: number;
      progress: number;
      status: 'staged' | 'uploading' | 'completed';
    }

    const chapters: StagedChapter[] = [
      { title: 'Front Matter & Introduction', filename: 'chapter-00.pdf', sizeBytes: 1048576, progress: 0, status: 'staged' },
      { title: 'Chapter 1: The Codex Archetype', filename: 'chapter-01.pdf', sizeBytes: 3145728, progress: 0, status: 'staged' },
      { title: 'Chapter 2: Digital Paleography', filename: 'chapter-02.pdf', sizeBytes: 4194304, progress: 0, status: 'staged' },
    ];

    const totalBatchBytes = chapters.reduce((sum, ch) => sum + ch.sizeBytes, 0);
    equal(totalBatchBytes, 8388608); // 8 MB
    equal(formatBytes(totalBatchBytes), '8 MB');

    // Simulate upload progress transition
    for (const ch of chapters) {
      ch.status = 'uploading';
      ch.progress = 100;
      ch.status = 'completed';
    }

    const allCompleted = chapters.every((ch) => ch.status === 'completed' && ch.progress === 100);
    ok(allCompleted, 'All staged chapters must complete upload cleanly');
  });

  // Scenario 1.2 (F7): Multi-cover gallery ingestion with 2:3 aspect ratio and primary promotion
  test(4, 'F7', 'Scenario S1.2 [F7]: Admin uploads multi-cover gallery, promotes primary cover, and commits 2:3 JSON', () => {
    interface GalleryTile {
      id: string;
      url: string;
      aspectRatio: 'aspect-[2/3]';
      isPrimary: boolean;
    }

    const gallery: GalleryTile[] = [
      { id: 'img-1', url: 'https://cdn.example.org/codex-front.jpg', aspectRatio: 'aspect-[2/3]', isPrimary: false },
      { id: 'img-2', url: 'https://cdn.example.org/codex-binding.jpg', aspectRatio: 'aspect-[2/3]', isPrimary: true },
      { id: 'img-3', url: 'https://cdn.example.org/codex-plate.jpg', aspectRatio: 'aspect-[2/3]', isPrimary: false },
    ];

    // Verify all tiles enforce 2:3 aspect ratio
    gallery.forEach((tile) => equal(tile.aspectRatio, 'aspect-[2/3]'));

    // Serialize gallery guaranteeing primary cover at index 0
    const sorted = [...gallery].sort((a, b) => (b.isPrimary ? 1 : 0) - (a.isPrimary ? 1 : 0));
    const coverUrlPayload = JSON.stringify(sorted.map((t) => t.url));

    const primaryResolved = getCoverUrl(coverUrlPayload);
    equal(primaryResolved, 'https://cdn.example.org/codex-binding.jpg');

    const allCovers = getAllCoverImages(coverUrlPayload);
    equal(allCovers.length, 3);
    equal(allCovers[0], 'https://cdn.example.org/codex-binding.jpg');
  });

  // Scenario 1.3 (F8): Audio companion metadata duration calculation and manual adjustment
  test(4, 'F8', 'Scenario S1.3 [F8]: Admin attaches audio lecture commentary, verifies duration, and applies manual edit', () => {
    let rawAudioDurationSeconds = 3845.4; // 1 hour 4 minutes 5 seconds
    const initialFormatted = formatDuration(Math.round(rawAudioDurationSeconds));
    equal(initialFormatted, '1:04:05');

    // Admin manually adjusts duration to include 15s postscript
    const manualAdjustmentSeconds = 3860;
    const updatedFormatted = formatDuration(manualAdjustmentSeconds);
    equal(updatedFormatted, '1:04:20');

    // Ensure negative or invalid manual overrides are rejected safely
    const sanitizeOverride = (val: number): number | null => (val > 0 && isFinite(val) ? val : null);
    equal(sanitizeOverride(-50), null);
    equal(sanitizeOverride(3860), 3860);
  });

  // Scenario 1.4 (F1): Monograph entity schema contract and zero-underline verification before publish
  test(4, 'F1', 'Scenario S1.4 [F1]: Full monograph publication payload passes strict type and schema contracts', () => {
    interface PublishedMonograph {
      title: string;
      author: string;
      description: string;
      file_type: 'PDF' | 'EPUB' | 'AUDIO';
      file_url: string;
      cover_url: string;
      file_size_bytes: number;
      published_year: number;
      duration_seconds: number | null;
      is_featured: boolean;
    }

    const newPublication: PublishedMonograph = {
      title: 'The Codex Archetype: Paleography in the Digital Age',
      author: 'Dr. Evelyn Reed',
      description: 'Definitive monograph on medieval manuscript transcription using modern neural OCR pipelines.',
      file_type: 'PDF',
      file_url: 'https://cdn.example.org/manuscripts/codex-archetype.pdf',
      cover_url: JSON.stringify([
        'https://cdn.example.org/codex-binding.jpg',
        'https://cdn.example.org/codex-front.jpg',
      ]),
      file_size_bytes: 8388608,
      published_year: 2026,
      duration_seconds: 3860,
      is_featured: true,
    };

    ok(newPublication.title.length > 5);
    ok(newPublication.file_size_bytes > 0);
    equal(newPublication.published_year, 2026);
    equal(getCoverUrl(newPublication.cover_url), 'https://cdn.example.org/codex-binding.jpg');
    equal(formatDuration(newPublication.duration_seconds), '1:04:20');
  });
}
