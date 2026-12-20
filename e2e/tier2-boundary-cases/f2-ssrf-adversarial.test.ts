/**
 * Tier 2 — Boundary Cases: Feature F2 (Security Sentinel & SSRF Protection)
 * 
 * Stresses adversarial SSRF bypass vectors: hex/octal encoded IPs,
 * IPv6 loopbacks, cloud metadata IMDS, credential-embedded URLs, and rebinding.
 */

import { test, equal } from '../harness';
import { isRestrictedHost } from '@/lib/ssrf';

export function registerF2AdversarialTests(): void {
  // Boundary 1: Hexadecimal and octal IP address encodings
  test(2, 'F2', 'SSRF Sentinel blocks hex and octal encoded IP addresses', () => {
    // 0x7f000001 = 127.0.0.1 in hex
    equal(isRestrictedHost('0x7f000001'), true);
    // 0177.0.0.1 = 127.0.0.1 in octal
    equal(isRestrictedHost('0177.0.0.1'), true);
    // 0x7f.0.0.1 = mixed hex/decimal
    equal(isRestrictedHost('0x7f.0.0.1'), true);
    // 2130706433 = 127.0.0.1 in decimal integer
    equal(isRestrictedHost('2130706433'), true);
    // 127.1 = 127.0.0.1 in shorthand
    equal(isRestrictedHost('127.1'), true);
  });

  // Boundary 2: IPv6 loopbacks and IPv4-mapped IPv6 addresses
  test(2, 'F2', 'SSRF Sentinel blocks IPv6 loopbacks and mapped addresses', () => {
    equal(isRestrictedHost('[::1]'), true);
    equal(isRestrictedHost('::1'), true);
    equal(isRestrictedHost('[::ffff:127.0.0.1]'), true);
    equal(isRestrictedHost('::ffff:127.0.0.1'), true);
    equal(isRestrictedHost('[::ffff:7f00:1]'), true);
    equal(isRestrictedHost('::ffff:7f00:1'), true);
    equal(isRestrictedHost('[fe80::1ff:feee:a4a0]'), true);
    equal(isRestrictedHost('[2607:f8b0:4005:805::200e]'), false); // Public Google IPv6
  });

  // Boundary 3: Cloud instance metadata service (IMDS) endpoints
  test(2, 'F2', 'SSRF Sentinel blocks AWS, GCP, and Azure instance metadata services', () => {
    const checkUrlHost = (urlStr: string): boolean => {
      const u = new URL(urlStr);
      return isRestrictedHost(u.hostname);
    };

    equal(checkUrlHost('http://169.254.169.254/latest/meta-data/'), true);
    equal(checkUrlHost('http://metadata.google.internal/computeMetadata/v1/'), true);
    equal(checkUrlHost('http://100.100.100.200/latest/meta-data/'), true);
    equal(checkUrlHost('https://academic.example.org/monograph.pdf'), false);
  });

  // Boundary 4: Credential-embedded and custom port URLs
  test(2, 'F2', 'SSRF Sentinel strips credentials and validates destination host', () => {
    const validateCredentialedUrl = (rawUrl: string): { valid: boolean; host: string } => {
      const u = new URL(rawUrl);
      const isBlocked = isRestrictedHost(u.hostname);
      return { valid: !isBlocked, host: u.hostname };
    };

    const attempt1 = validateCredentialedUrl('http://admin:secretPass@127.0.0.1:8080/data.pdf');
    equal(attempt1.valid, false);
    equal(attempt1.host, '127.0.0.1');

    const attempt2 = validateCredentialedUrl('https://scholar:token@public-repo.org/monograph.pdf');
    equal(attempt2.valid, true);
    equal(attempt2.host, 'public-repo.org');
  });

  // Boundary 5: DNS wildcard and rebinding service domains (e.g. nip.io, sslip.io)
  test(2, 'F2', 'SSRF Sentinel detects embedded loopback IPs in wildcard domains', () => {
    equal(isRestrictedHost('127.0.0.1.nip.io'), true);
    equal(isRestrictedHost('customer-192-168-1-1.sslip.io'), true);
    equal(isRestrictedHost('sub.127.0.0.1.example.org'), true);
    equal(isRestrictedHost('cdn.libracore.org'), false);
  });

  // Boundary 6: Live Route Handler SSRF Enforcement
  test(2, 'F2', 'SSRF Sentinel blocks IPv4-mapped IPv6 loopbacks via live route handler', async () => {
    const { GET } = await import('@/app/api/pdf/proxy/route');
    const req = new Request('http://localhost:3000/api/pdf/proxy?url=' + encodeURIComponent('http://[::ffff:127.0.0.1]/doc.pdf'));
    const res = await GET(req as any);
    equal(res.status, 403);
  });

  test(2, 'F2', 'SSRF Sentinel blocks cloud metadata via live route handler', async () => {
    const { GET } = await import('@/app/api/pdf/proxy/route');
    const req = new Request('http://localhost:3000/api/pdf/proxy?url=' + encodeURIComponent('http://169.254.169.254/latest/meta-data/'));
    const res = await GET(req as any);
    equal(res.status, 403);
  });

  test(2, 'F2', 'SSRF Sentinel prevents recursive self-proxy loops on relative /api/ endpoints', async () => {
    const { GET } = await import('@/app/api/pdf/proxy/route');
    const req = new Request('http://localhost:3000/api/pdf/proxy?url=' + encodeURIComponent('/api/pdf/proxy?url=test'));
    const res = await GET(req as any);
    equal(res.status, 400);
    const data = await res.json();
    equal(data.error.includes('Malformed URL') || data.error.includes('protocol'), true);
  });
}
