/**
 * Tier 1 — Feature F2: Verification Sentinel & Security Hardening
 * 
 * Validates SSRF protection on /api/pdf/proxy, protocol restrictions,
 * cloud metadata blocking, and ESLint / Next.js Image sentinel rules.
 */

import { test, equal, ok } from '../harness';
import { GET } from '@/app/api/pdf/proxy/route';
import { isRestrictedHost } from '@/lib/ssrf';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

// Export production isRestrictedHost as isPrivateOrReservedHost for test suite compatibility
export const isPrivateOrReservedHost = isRestrictedHost;

export function registerF2Tests(): void {
  // Test 1: PDF Proxy route rejects missing or empty 'url' query parameter
  test(1, 'F2', 'PDF Proxy route rejects missing url query parameter with 400', async () => {
    const req = new Request('http://localhost:3000/api/pdf/proxy');
    const res = await GET(req as any);
    equal(res.status, 400);
    const data = await res.json();
    ok(data.error.includes("Missing required 'url'"));
  });

  // Test 2: PDF Proxy route rejects unsupported non-HTTP protocols
  test(1, 'F2', 'PDF Proxy rejects non-HTTP/HTTPS protocols (file://, gopher://)', async () => {
    const protocols = ['file:///etc/passwd', 'gopher://127.0.0.1:25', 'ftp://vault/doc.pdf'];
    for (const target of protocols) {
      const req = new Request(`http://localhost:3000/api/pdf/proxy?url=${encodeURIComponent(target)}`);
      const res = await GET(req as any);
      equal(res.status, 400);
      const data = await res.json();
      ok(data.error.includes('Only HTTP and HTTPS are permitted') || data.error.includes('protocol'));
    }
  });

  // Test 3: SSRF Sentinel blocks loopback addresses (127.0.0.1, localhost)
  test(1, 'F2', 'SSRF Sentinel blocks loopback addresses and hostnames', () => {
    equal(isPrivateOrReservedHost('127.0.0.1'), true);
    equal(isPrivateOrReservedHost('localhost'), true);
    equal(isPrivateOrReservedHost('127.0.0.2'), true);
    equal(isPrivateOrReservedHost('sub.localhost'), true);
    equal(isPrivateOrReservedHost('[::1]'), true);
    equal(isPrivateOrReservedHost('books.google.com'), false);
  });

  // Test 4: SSRF Sentinel blocks private subnets and cloud metadata IMDS
  test(1, 'F2', 'SSRF Sentinel blocks private subnets (10/8, 172.16/12, 192.168/16) and IMDS', () => {
    equal(isPrivateOrReservedHost('10.0.1.5'), true);
    equal(isPrivateOrReservedHost('172.20.0.1'), true);
    equal(isPrivateOrReservedHost('192.168.1.1'), true);
    equal(isPrivateOrReservedHost('169.254.169.254'), true);
    equal(isPrivateOrReservedHost('metadata.google.internal'), true);
    equal(isPrivateOrReservedHost('raw.githubusercontent.com'), false);
  });

  // Test 5: Static code audit verifies zero raw <img> tags exist in src/
  test(1, 'F2', 'Static audit confirms zero raw <img> tags across src/ directory', () => {
    const srcDir = join(process.cwd(), 'src');
    const rawImgRegex = /<img(?:\s+[^>]*?)?\/?>/i;
    const violations: string[] = [];

    function scanDir(dir: string): void {
      const files = readdirSync(dir);
      for (const file of files) {
        const fullPath = join(dir, file);
        const st = statSync(fullPath);
        if (st.isDirectory()) {
          scanDir(fullPath);
        } else if (/\.(tsx|jsx)$/.test(file)) {
          const content = readFileSync(fullPath, 'utf8');
          // Check for raw img tag, excluding comments or mentions in strings
          const lines = content.split('\n');
          lines.forEach((line, lineIdx) => {
            const trimmed = line.trim();
            if (trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*')) {
              return;
            }
            if (rawImgRegex.test(line)) {
              // Ensure it is not NextImage or Image or a comment
              if (!line.includes('<Image') && !line.includes('<NextImage')) {
                violations.push(`${fullPath}:${lineIdx + 1}: ${trimmed}`);
              }
            }
          });
        }
      }
    }

    scanDir(srcDir);
    equal(violations.length, 0, `Expected 0 raw <img> tags in src/, but found: ${violations.join(', ')}`);
  });
}
