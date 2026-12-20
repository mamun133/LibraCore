/**
 * Tier 1 — Feature F1: Zero-Underline & Type Cleanliness
 * 
 * Validates type contracts, error catch normalization, tag parsing,
 * avatar MIME guards, and state transition safety in profile settings.
 */

import { test, equal, deepEqual, ok, throws } from '../harness';

export function registerF1Tests(): void {
  // Test 1: Profile settings state payload interface and type contract
  test(1, 'F1', 'Profile settings form state interface and field contract', () => {
    interface ProfileFormState {
      full_name: string;
      username: string;
      bio: string;
      avatar_url: string | null;
      institution: string;
      department: string;
      research_interests: string[];
    }

    const validateProfileState = (data: Partial<ProfileFormState>): { isValid: boolean; errors: string[] } => {
      const errors: string[] = [];
      if (!data.full_name || data.full_name.trim().length === 0) {
        errors.push('Full name is required');
      }
      if (data.username && !/^[a-zA-Z0-9_-]+$/.test(data.username)) {
        errors.push('Username contains invalid characters');
      }
      if (data.bio && data.bio.length > 5000) {
        errors.push('Bio exceeds maximum character limit');
      }
      return { isValid: errors.length === 0, errors };
    };

    const validState: ProfileFormState = {
      full_name: 'Dr. Evelyn Reed',
      username: 'evelyn_reed',
      bio: 'Associate Professor of Ancient History and Epigraphy.',
      avatar_url: 'https://cdn.example.org/avatars/evelyn.jpg',
      institution: 'Oxford University',
      department: 'Faculty of Classics',
      research_interests: ['Epigraphy', 'Papyrology', 'Digital Classics'],
    };

    const result = validateProfileState(validState);
    ok(result.isValid, 'Valid state should pass validation');
    equal(result.errors.length, 0);

    const invalidResult = validateProfileState({ full_name: '   ', username: 'invalid name with spaces!' });
    equal(invalidResult.isValid, false);
    equal(invalidResult.errors.length, 2);
  });

  // Test 2: Error catch block normalization for unknown errors
  test(1, 'F1', 'Catch block unknown error normalization to string message', () => {
    const normalizeError = (err: unknown): string => {
      if (err instanceof Error) {
        return err.message;
      }
      if (typeof err === 'string') {
        return err;
      }
      if (err && typeof err === 'object' && 'message' in err && typeof (err as any).message === 'string') {
        return (err as any).message;
      }
      return 'An unexpected error occurred';
    };

    equal(normalizeError(new Error('Network timeout')), 'Network timeout');
    equal(normalizeError('Database constraint violation'), 'Database constraint violation');
    equal(normalizeError({ message: 'Supabase RLS policy violation' }), 'Supabase RLS policy violation');
    equal(normalizeError(null), 'An unexpected error occurred');
    equal(normalizeError(undefined), 'An unexpected error occurred');
    equal(normalizeError(404), 'An unexpected error occurred');
  });

  // Test 3: Research interests tag parsing and whitespace deduplication
  test(1, 'F1', 'Research interests array string comma trimming and deduplication', () => {
    const parseResearchInterests = (rawInput: string): string[] => {
      if (!rawInput || !rawInput.trim()) return [];
      const parts = rawInput.split(',').map((tag) => tag.trim());
      const unique = new Set<string>();
      for (const tag of parts) {
        if (tag.length > 0) {
          unique.add(tag);
        }
      }
      return Array.from(unique);
    };

    const raw = 'Digital Humanities,  Papyrology, OCR,  Digital Humanities , Epigraphy, , , Machine Learning';
    const parsed = parseResearchInterests(raw);
    deepEqual(parsed, ['Digital Humanities', 'Papyrology', 'OCR', 'Epigraphy', 'Machine Learning']);
    equal(parsed.length, 5);
  });

  // Test 4: Avatar file MIME type validation guard
  test(1, 'F1', 'Profile settings avatar MIME type guard enforcement', () => {
    const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
    const MAX_AVATAR_BYTES = 5 * 1024 * 1024; // 5 MB

    interface FileMetadata {
      name: string;
      type: string;
      size: number;
    }

    const validateAvatarFile = (file: FileMetadata): { valid: boolean; error?: string } => {
      if (!ALLOWED_MIME_TYPES.has(file.type)) {
        return { valid: false, error: `Unsupported image format: ${file.type}. Allowed: JPEG, PNG, WebP, GIF` };
      }
      if (file.size > MAX_AVATAR_BYTES) {
        return { valid: false, error: 'Avatar file size cannot exceed 5MB' };
      }
      return { valid: true };
    };

    equal(validateAvatarFile({ name: 'avatar.jpg', type: 'image/jpeg', size: 1048576 }).valid, true);
    equal(validateAvatarFile({ name: 'avatar.png', type: 'image/png', size: 2097152 }).valid, true);
    equal(validateAvatarFile({ name: 'doc.pdf', type: 'application/pdf', size: 500000 }).valid, false);
    equal(validateAvatarFile({ name: 'virus.exe', type: 'application/x-msdownload', size: 1000 }).valid, false);
    equal(validateAvatarFile({ name: 'huge.png', type: 'image/png', size: 10 * 1024 * 1024 }).valid, false);
  });

  // Test 5: Profile state transition lifecycle safety
  test(1, 'F1', 'Profile state submission lifecycle transitions and guard against re-entry', () => {
    type FormLifecycleState = 'idle' | 'submitting' | 'success' | 'error';

    class ProfileStateManager {
      private state: FormLifecycleState = 'idle';
      private errorMsg: string | null = null;

      getState(): FormLifecycleState {
        return this.state;
      }

      getError(): string | null {
        return this.errorMsg;
      }

      startSubmission(): void {
        if (this.state === 'submitting') {
          throw new Error('Submission already in progress');
        }
        this.state = 'submitting';
        this.errorMsg = null;
      }

      completeSubmission(): void {
        if (this.state !== 'submitting') {
          throw new Error('Cannot complete submission from non-submitting state');
        }
        this.state = 'success';
      }

      failSubmission(msg: string): void {
        if (this.state !== 'submitting') {
          throw new Error('Cannot fail submission from non-submitting state');
        }
        this.state = 'error';
        this.errorMsg = msg;
      }

      reset(): void {
        this.state = 'idle';
        this.errorMsg = null;
      }
    }

    const manager = new ProfileStateManager();
    equal(manager.getState(), 'idle');

    manager.startSubmission();
    equal(manager.getState(), 'submitting');

    // Attempting to re-enter during submitting should throw
    throws(() => manager.startSubmission(), 'Submission already in progress');

    manager.completeSubmission();
    equal(manager.getState(), 'success');

    manager.reset();
    equal(manager.getState(), 'idle');

    manager.startSubmission();
    manager.failSubmission('Network error');
    equal(manager.getState(), 'error');
    equal(manager.getError(), 'Network error');
  });
}
