/**
 * SSRF Sentinel — Shared Validation Library for Ingestion and Proxy Services
 * 
 * Provides defense-in-depth protection against Server-Side Request Forgery:
 * - Loopback addresses & localhost hostnames
 * - Cloud provider instance metadata endpoints (AWS, GCP, Azure, Alibaba IMDS)
 * - DNS wildcard & rebinding domains (.nip.io, .sslip.io, embedded IPs)
 * - IPv4-mapped IPv6 and IPv4-embedded IPv6 addresses (RFC 4291, RFC 6052)
 * - IPv6 loopback, link-local, and unique local addresses
 * - IPv4 private subnets (RFC 1918, RFC 3927) and alternate encodings (octal, hex, decimal)
 */

/**
 * Normalizes hostnames by stripping enclosing IPv6 brackets and trailing ports.
 */
export function sanitizeHost(hostname: string): string {
  let clean = hostname.toLowerCase().trim();
  // Strip IPv6 brackets e.g. [::1] or [::1]:8080
  if (clean.startsWith("[")) {
    return clean.replace(/^\[/, "").replace(/\](?::\d+)?$/, "");
  }
  // Strip single-colon port for IPv4 or hostnames (e.g. 127.0.0.1:8080 or domain.com:443)
  if (clean.includes(":") && !clean.includes("::") && clean.split(":").length === 2) {
    clean = clean.replace(/:\d+$/, "");
  }
  return clean;
}

/**
 * Parses IPv4 address representations (dotted quad, shorthand, integer/decimal, hex, octal)
 * into a 4-octet tuple [o1, o2, o3, o4] or returns null if not an IPv4 address.
 */
export function parseIpv4Octets(host: string): number[] | null {
  // Reject characters that cannot be part of an IPv4 numerical representation
  if (/[^\d.xX0-9a-fA-F]/.test(host)) return null;

  // Single decimal integer notation (e.g. 2130706433 for 127.0.0.1)
  if (/^\d+$/.test(host)) {
    const val = Number(host);
    if (val >= 0 && val <= 0xffffffff) {
      return [(val >>> 24) & 0xff, (val >>> 16) & 0xff, (val >>> 8) & 0xff, val & 0xff];
    }
    return null;
  }

  // Single hexadecimal integer notation (e.g. 0x7f000001)
  if (/^0x[0-9a-fA-F]+$/i.test(host)) {
    const val = Number(host);
    if (val >= 0 && val <= 0xffffffff) {
      return [(val >>> 24) & 0xff, (val >>> 16) & 0xff, (val >>> 8) & 0xff, val & 0xff];
    }
    return null;
  }

  // 1 to 4 dot-separated parts (standard inet_aton syntax: octal, hex, or decimal)
  const parts = host.split(".");
  if (parts.length < 1 || parts.length > 4) return null;

  const nums: number[] = [];
  for (const p of parts) {
    if (!p) return null;
    let n: number;
    if (/^0x[0-9a-fA-F]+$/i.test(p)) {
      n = parseInt(p, 16);
    } else if (/^0[0-7]+$/.test(p)) {
      n = parseInt(p, 8);
    } else if (/^\d+$/.test(p)) {
      n = parseInt(p, 10);
    } else {
      return null;
    }
    if (isNaN(n) || n < 0) return null;
    nums.push(n);
  }

  if (nums.length === 4) {
    if (nums.some((n) => n > 255)) return null;
    return nums;
  } else if (nums.length === 3) {
    // a.b.c -> a.b.(16-bit c)
    if (nums[0] > 255 || nums[1] > 255 || nums[2] > 0xffff) return null;
    return [nums[0], nums[1], (nums[2] >>> 8) & 0xff, nums[2] & 0xff];
  } else if (nums.length === 2) {
    // a.b -> a.(24-bit b)
    if (nums[0] > 255 || nums[1] > 0xffffff) return null;
    return [nums[0], (nums[1] >>> 16) & 0xff, (nums[1] >>> 8) & 0xff, nums[1] & 0xff];
  } else if (nums.length === 1) {
    if (nums[0] > 0xffffffff) return null;
    return [(nums[0] >>> 24) & 0xff, (nums[0] >>> 16) & 0xff, (nums[0] >>> 8) & 0xff, nums[0] & 0xff];
  }

  return null;
}

/**
 * Validates whether a target hostname resolves to a restricted private,
 * loopback, cloud provider metadata, or IPv4-mapped IPv6 IP range (SSRF Defense).
 */
export function isRestrictedHost(hostname: string): boolean {
  const cleanHost = sanitizeHost(hostname);

  // 1. Loopback and Local Hostnames
  if (
    cleanHost === "localhost" ||
    cleanHost === "localhost.localdomain" ||
    cleanHost === "127.0.0.1" ||
    cleanHost === "::1" ||
    cleanHost === "0.0.0.0" ||
    cleanHost === "::" ||
    cleanHost.endsWith(".localhost") ||
    cleanHost.endsWith(".local") ||
    cleanHost.endsWith(".internal")
  ) {
    return true;
  }

  // 2. Cloud Instance Metadata Endpoints (AWS, GCP, Azure, Alibaba, OpenStack)
  if (
    cleanHost === "169.254.169.254" ||
    cleanHost.startsWith("169.254.") ||
    cleanHost === "metadata.google.internal" ||
    cleanHost === "metadata" ||
    cleanHost === "instance-data" ||
    cleanHost === "100.100.100.200"
  ) {
    return true;
  }

  // 3. DNS Wildcard & Rebinding Service Domains (nip.io, sslip.io, etc.)
  if (
    cleanHost.endsWith(".nip.io") ||
    cleanHost.endsWith(".sslip.io") ||
    /(?:^|\.)(?:127[\.-]\d+[\.-]\d+[\.-]\d+|10[\.-]\d+[\.-]\d+[\.-]\d+|192[\.-]168[\.-]\d+[\.-]\d+|172[\.-](?:1[6-9]|2\d|3[01])[\.-]\d+[\.-]\d+)/.test(cleanHost)
  ) {
    return true;
  }

  // 4. IPv4-Mapped IPv6 & IPv4-Embedded IPv6 (RFC 4291, RFC 6052, SIIT)
  if (
    cleanHost.startsWith("::ffff:") ||
    cleanHost.startsWith("0:0:0:0:0:ffff:") ||
    cleanHost.startsWith("ffff:") ||
    cleanHost.startsWith("64:ff9b::") ||
    /^(?:0+:){1,5}ffff:/i.test(cleanHost)
  ) {
    return true;
  }

  // 5. IPv6 Loopback, Link-Local, and Unique Local Addresses
  if (cleanHost.includes(":")) {
    if (
      cleanHost === "::1" ||
      cleanHost === "::" ||
      cleanHost === "0:0:0:0:0:0:0:1" ||
      cleanHost === "0:0:0:0:0:0:0:0"
    ) {
      return true;
    }
    // Link-local: fe80::/10 (fe80:: - febf::)
    if (/^fe[89ab][0-9a-f]?::?/i.test(cleanHost) || cleanHost.startsWith("fe80:")) {
      return true;
    }
    // Unique local address: fc00::/7 (fc00:: - fdff::)
    if (/^f[cd][0-9a-f]{2}:/i.test(cleanHost) || cleanHost.startsWith("fc") || cleanHost.startsWith("fd")) {
      return true;
    }
  }

  // 6. IPv4 Address Formats (Standard dotted-quad, integer, hex, octal, shorthand)
  const octets = parseIpv4Octets(cleanHost);
  if (octets) {
    const [o1, o2, o3, o4] = octets;

    // Loopback: 127.0.0.0/8
    if (o1 === 127) return true;

    // Current network (this host): 0.0.0.0/8
    if (o1 === 0) return true;

    // RFC 1918: 10.0.0.0/8
    if (o1 === 10) return true;

    // RFC 1918: 172.16.0.0/12 (172.16.0.0 – 172.31.255.255)
    if (o1 === 172 && o2 >= 16 && o2 <= 31) return true;

    // RFC 1918: 192.168.0.0/16
    if (o1 === 192 && o2 === 168) return true;

    // RFC 3927 Link-Local & Cloud IMDS: 169.254.0.0/16
    if (o1 === 169 && o2 === 254) return true;

    // Shared Address Space (Carrier-grade NAT): 100.64.0.0/10 (100.64.0.0 – 100.127.255.255)
    if (o1 === 100 && o2 >= 64 && o2 <= 127) return true;

    // Multicast (224.0.0.0/4) & Reserved (240.0.0.0/4)
    if (o1 >= 224) return true;

    // Broadcast: 255.255.255.255
    if (o1 === 255 && o2 === 255 && o3 === 255 && o4 === 255) return true;
  }

  return false;
}
