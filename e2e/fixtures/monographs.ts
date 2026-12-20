/**
 * Monograph Fixtures for LibraCore E2E Testing
 */

export interface MonographFixture {
  id: string;
  title: string;
  author: string;
  authors?: string[];
  description: string;
  abstract?: string;
  file_type: 'PDF' | 'EPUB' | 'AUDIO';
  file_url: string;
  file_size_bytes: number;
  file_size?: string;
  cover_url?: string;
  category_id?: string;
  category?: { name: string; slug: string };
  published_year: number;
  duration_seconds?: number | null;
  is_featured: boolean;
  peer_review_status?: 'pending' | 'under_review' | 'accepted' | 'revision_requested';
  doi?: string;
}

export const VALID_MONOGRAPHS: Record<string, MonographFixture> = {
  standardPdf: {
    id: 'mono-001',
    title: 'Principles of Digital Humanities & Manuscript Archiving',
    author: 'Dr. Eleanor Vance',
    authors: ['Dr. Eleanor Vance', 'Prof. Marcus Brody'],
    description: 'A comprehensive study on digital preservation of ancient codices and modern scholarly workflows.',
    abstract: 'This treatise examines the intersection of digital imaging, OCR pipelines, and open scholarship...',
    file_type: 'PDF',
    file_url: 'https://cdn.example.org/monographs/principles-dh.pdf',
    file_size_bytes: 4194304, // 4 MB
    file_size: '4 MB',
    cover_url: 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=600&auto=format&fit=crop&q=80',
    category_id: 'cat-humanities',
    category: { name: 'Humanities', slug: 'humanities' },
    published_year: 2024,
    is_featured: true,
    peer_review_status: 'accepted',
    doi: '10.1000/182.dh.2024.01',
  },
  multiCoverPdf: {
    id: 'mono-002',
    title: 'The Cartography of Byzantine Monasteries',
    author: 'Dr. George Laskaris',
    authors: ['Dr. George Laskaris'],
    description: 'Cartographic illustrations and architectural blueprints of 11th century Mount Athos monasteries.',
    abstract: 'Historical analysis accompanied by high-resolution plate scans...',
    file_type: 'PDF',
    file_url: 'https://cdn.example.org/monographs/byzantine-cartography.pdf',
    file_size_bytes: 12582912, // 12 MB
    file_size: '12 MB',
    cover_url: JSON.stringify([
      'https://images.unsplash.com/photo-1512820790803-83ca734da794?w=600',
      'https://images.unsplash.com/photo-1457369804613-52c61a468e7d?w=600',
      'https://images.unsplash.com/photo-1506880018603-83d5b814b5a6?w=600',
    ]),
    category_id: 'cat-history',
    category: { name: 'History', slug: 'history' },
    published_year: 2023,
    is_featured: false,
    peer_review_status: 'accepted',
  },
  audioLectureMonograph: {
    id: 'mono-003',
    title: 'Lectures on Computational Linguistics & Epigraphy',
    author: 'Prof. Sofia Al-Mansoor',
    authors: ['Prof. Sofia Al-Mansoor'],
    description: 'Full semester audio recording series on algorithmic decipherment of undeciphered scripts.',
    abstract: 'Twelve audio lectures covering transformer applications to Aegean scripts...',
    file_type: 'AUDIO',
    file_url: 'https://cdn.example.org/audio/linguistics-lecture-series.mp3',
    file_size_bytes: 47185920, // 45 MB
    file_size: '45 MB',
    cover_url: 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=600',
    category_id: 'cat-linguistics',
    category: { name: 'Linguistics', slug: 'linguistics' },
    published_year: 2025,
    duration_seconds: 3724, // 1h 2m 4s
    is_featured: true,
    peer_review_status: 'under_review',
  },
};

export const INVALID_MONOGRAPHS: Record<string, Partial<MonographFixture>> = {
  missingTitle: {
    author: 'Anonymous',
    file_type: 'PDF',
    file_url: 'https://cdn.example.org/test.pdf',
    file_size_bytes: 1024,
  },
  invalidFileType: {
    title: 'Executable binary monograph',
    author: 'Malicious User',
    // @ts-expect-error - testing invalid file_type boundary
    file_type: 'EXE',
    file_url: 'https://cdn.example.org/exploit.exe',
    file_size_bytes: 2048,
  },
  negativeFileSize: {
    title: 'Negative physics paper',
    author: 'Paradox Scholar',
    file_type: 'PDF',
    file_url: 'https://cdn.example.org/paper.pdf',
    file_size_bytes: -500,
  },
  excessiveSize: {
    title: 'Colossal Library Archive 200GB',
    author: 'Archive Bot',
    file_type: 'PDF',
    file_url: 'https://cdn.example.org/huge.pdf',
    file_size_bytes: 214748364800, // 200GB (exceeds 100MB quota)
  },
};

export const EDGE_CASE_MONOGRAPHS: Record<string, MonographFixture> = {
  hugeAbstract: {
    id: 'mono-edge-001',
    title: 'A Treatise with an Exceptionally Long Scholarly Abstract',
    author: 'Prof. Polymath',
    description: 'Edge case test monograph with 15,000 character abstract.',
    abstract: 'Scholarly discourse '.repeat(750), // ~15,000 characters
    file_type: 'PDF',
    file_url: 'https://cdn.example.org/huge-abstract.pdf',
    file_size_bytes: 1048576,
    cover_url: '',
    published_year: 2024,
    is_featured: false,
  },
  emptyCoverString: {
    id: 'mono-edge-002',
    title: 'Monograph with Empty String Cover',
    author: 'Dr. Ghostwriter',
    description: 'Should safely fall back to DEFAULT_BOOK_COVER.',
    file_type: 'PDF',
    file_url: 'https://cdn.example.org/ghost.pdf',
    file_size_bytes: 524288,
    cover_url: '   ',
    published_year: 2021,
    is_featured: false,
  },
  zeroDurationAudio: {
    id: 'mono-edge-003',
    title: 'Brief Soundbite Monograph',
    author: 'Sound Lab',
    description: 'Zero second audio recording boundary.',
    file_type: 'AUDIO',
    file_url: 'https://cdn.example.org/zero.mp3',
    file_size_bytes: 1024,
    published_year: 2025,
    duration_seconds: 0,
    is_featured: false,
  },
};
