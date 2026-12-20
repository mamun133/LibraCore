/**
 * Book Cover URL and Gallery Fixtures for LibraCore E2E Testing
 */

import { DEFAULT_BOOK_COVER } from '@/lib/utils';

export interface CoverFixture {
  name: string;
  input: string | null | undefined;
  expectedPrimary: string;
  expectedAllCount: number;
}

export const VALID_COVER_FIXTURES: CoverFixture[] = [
  {
    name: 'Direct HTTPS Unsplash URL',
    input: 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=600',
    expectedPrimary: 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=600',
    expectedAllCount: 1,
  },
  {
    name: 'JSON array with 3 URLs',
    input: JSON.stringify([
      'https://cdn.example.org/cover1.jpg',
      'https://cdn.example.org/cover2.jpg',
      'https://cdn.example.org/cover3.jpg',
    ]),
    expectedPrimary: 'https://cdn.example.org/cover1.jpg',
    expectedAllCount: 3,
  },
  {
    name: 'JSON array with single URL',
    input: JSON.stringify(['https://cdn.example.org/single-cover.png']),
    expectedPrimary: 'https://cdn.example.org/single-cover.png',
    expectedAllCount: 1,
  },
];

export const MALFORMED_COVER_FIXTURES: CoverFixture[] = [
  {
    name: 'Unclosed JSON array syntax',
    input: '["https://cdn.example.org/broken-cover.jpg',
    expectedPrimary: '["https://cdn.example.org/broken-cover.jpg',
    expectedAllCount: 1,
  },
  {
    name: 'JSON object instead of array',
    input: '{"url": "https://cdn.example.org/object.jpg"}',
    expectedPrimary: '{"url": "https://cdn.example.org/object.jpg"}',
    expectedAllCount: 1,
  },
  {
    name: 'Empty JSON array "[]"',
    input: '[]',
    expectedPrimary: DEFAULT_BOOK_COVER,
    expectedAllCount: 1,
  },
  {
    name: 'JSON array with numbers and nulls',
    input: '[123, null, false, "https://cdn.example.org/valid.jpg"]',
    expectedPrimary: 'https://cdn.example.org/valid.jpg',
    expectedAllCount: 1,
  },
  {
    name: 'JSON array with only empty strings',
    input: '["", "   ", ""]',
    expectedPrimary: DEFAULT_BOOK_COVER,
    expectedAllCount: 1,
  },
  {
    name: 'Null cover input',
    input: null,
    expectedPrimary: DEFAULT_BOOK_COVER,
    expectedAllCount: 1,
  },
  {
    name: 'Whitespace only cover input',
    input: '     ',
    expectedPrimary: DEFAULT_BOOK_COVER,
    expectedAllCount: 1,
  },
];
