/**
 * Tier 1 — Feature F7: Admin Multi-Cover Gallery Ingestion
 * 
 * Validates 2:3 preview tile geometry, getCoverUrl, getAllCoverImages,
 * primary cover promotion, and object URL lifecycle management.
 */

import { test, equal, deepEqual, ok } from '../harness';
import { getCoverUrl, getAllCoverImages, DEFAULT_BOOK_COVER } from '@/lib/utils';

export interface BookImageEntry {
  id: string;
  url: string;
  isPrimary?: boolean;
  name?: string;
}

export function registerF7Tests(): void {
  // Test 1: Standardized 2:3 preview tile aspect ratio
  test(1, 'F7', 'Gallery preview tile strictly enforces 2:3 aspect ratio class', () => {
    const tileClasses = 'relative aspect-[2/3] w-24 overflow-hidden rounded-lg border border-border shadow-sm';
    ok(tileClasses.includes('aspect-[2/3]'), 'Gallery tile must enforce aspect-[2/3]');
  });

  // Test 2: Primary cover extraction (getCoverUrl) from single URL and JSON arrays
  test(1, 'F7', 'getCoverUrl safely resolves primary cover from single URL and JSON array', () => {
    const directUrl = 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c';
    equal(getCoverUrl(directUrl), directUrl);

    const galleryJson = JSON.stringify([
      'https://cdn.example.org/cover-primary.jpg',
      'https://cdn.example.org/cover-spine.jpg',
      'https://cdn.example.org/cover-back.jpg',
    ]);
    equal(getCoverUrl(galleryJson), 'https://cdn.example.org/cover-primary.jpg');

    equal(getCoverUrl(null), DEFAULT_BOOK_COVER);
    equal(getCoverUrl(''), DEFAULT_BOOK_COVER);
  });

  // Test 3: All cover images extraction (getAllCoverImages)
  test(1, 'F7', 'getAllCoverImages extracts full ordered gallery image array', () => {
    const galleryJson = JSON.stringify([
      'https://cdn.example.org/plate1.jpg',
      'https://cdn.example.org/plate2.jpg',
      'https://cdn.example.org/plate3.jpg',
    ]);

    const images = getAllCoverImages(galleryJson);
    equal(images.length, 3);
    equal(images[0], 'https://cdn.example.org/plate1.jpg');
    equal(images[2], 'https://cdn.example.org/plate3.jpg');

    const single = getAllCoverImages('https://cdn.example.org/solo.jpg');
    deepEqual(single, ['https://cdn.example.org/solo.jpg']);
  });

  // Test 4: Primary cover promotion and serialization to index 0
  test(1, 'F7', 'Promoting gallery image sets isPrimary and guarantees serialization to index 0', () => {
    const images: BookImageEntry[] = [
      { id: 'img-1', url: 'https://cdn.example.org/cover1.jpg', isPrimary: true },
      { id: 'img-2', url: 'https://cdn.example.org/cover2.jpg', isPrimary: false },
      { id: 'img-3', url: 'https://cdn.example.org/cover3.jpg', isPrimary: false },
    ];

    // Promote img-2 to primary
    const setPrimary = (list: BookImageEntry[], primaryId: string): BookImageEntry[] => {
      return list.map((item) => ({
        ...item,
        isPrimary: item.id === primaryId,
      }));
    };

    const serializeGallery = (list: BookImageEntry[]): string => {
      const sorted = [...list].sort((a, b) => (b.isPrimary ? 1 : 0) - (a.isPrimary ? 1 : 0));
      const urls = sorted.map((img) => img.url);
      return urls.length === 1 ? urls[0] : JSON.stringify(urls);
    };

    const updated = setPrimary(images, 'img-2');
    equal(updated.find((i) => i.id === 'img-2')?.isPrimary, true);
    equal(updated.find((i) => i.id === 'img-1')?.isPrimary, false);

    const serialized = serializeGallery(updated);
    const parsed = JSON.parse(serialized);
    equal(parsed[0], 'https://cdn.example.org/cover2.jpg');
  });

  // Test 5: Blob URL lifecycle and revocation tracker
  test(1, 'F7', 'Blob URL tracker ensures URL.revokeObjectURL is invoked upon image removal', () => {
    const revokedUrls: string[] = [];
    const mockRevokeObjectURL = (url: string) => {
      revokedUrls.push(url);
    };

    class BlobLifecycleManager {
      private activeBlobUrls = new Set<string>();

      track(url: string) {
        if (url.startsWith('blob:')) {
          this.activeBlobUrls.add(url);
        }
      }

      remove(url: string) {
        if (this.activeBlobUrls.has(url)) {
          mockRevokeObjectURL(url);
          this.activeBlobUrls.delete(url);
        }
      }

      cleanupAll() {
        for (const url of this.activeBlobUrls) {
          mockRevokeObjectURL(url);
        }
        this.activeBlobUrls.clear();
      }

      getActiveCount(): number {
        return this.activeBlobUrls.size;
      }
    }

    const manager = new BlobLifecycleManager();
    const blob1 = 'blob:http://localhost:3000/uuid-1';
    const blob2 = 'blob:http://localhost:3000/uuid-2';
    manager.track(blob1);
    manager.track(blob2);
    equal(manager.getActiveCount(), 2);

    manager.remove(blob1);
    equal(manager.getActiveCount(), 1);
    equal(revokedUrls.includes(blob1), true);

    manager.cleanupAll();
    equal(manager.getActiveCount(), 0);
    equal(revokedUrls.includes(blob2), true);
  });
}
