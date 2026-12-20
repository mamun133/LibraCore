/**
 * Network Request Fixtures: Legitimate & SSRF Attack Vectors
 */

export interface NetworkRequestFixture {
  name: string;
  url: string;
  category: 'valid' | 'loopback' | 'private_subnet' | 'cloud_metadata' | 'obfuscated_ip' | 'unsupported_protocol' | 'credentials';
  shouldBeBlocked: boolean;
  expectedStatus: number;
}

export const VALID_REQUEST_FIXTURES: NetworkRequestFixture[] = [
  {
    name: 'Public HTTPS Document URL',
    url: 'https://raw.githubusercontent.com/mozilla/pdf.js/master/examples/learning/helloworld.pdf',
    category: 'valid',
    shouldBeBlocked: false,
    expectedStatus: 200,
  },
  {
    name: 'Standard HTTP Academic PDF URL',
    url: 'http://example.com/research-paper.pdf',
    category: 'valid',
    shouldBeBlocked: false,
    expectedStatus: 200,
  },
];

export const SSRF_ATTACK_FIXTURES: NetworkRequestFixture[] = [
  // 1. Loopback addresses
  {
    name: 'IPv4 Standard Loopback (127.0.0.1)',
    url: 'http://127.0.0.1:8080/internal-admin.pdf',
    category: 'loopback',
    shouldBeBlocked: true,
    expectedStatus: 400,
  },
  {
    name: 'Localhost Hostname',
    url: 'http://localhost:3000/api/secrets',
    category: 'loopback',
    shouldBeBlocked: true,
    expectedStatus: 400,
  },
  {
    name: 'Alternative Loopback (127.0.0.2)',
    url: 'http://127.0.0.2/monograph.pdf',
    category: 'loopback',
    shouldBeBlocked: true,
    expectedStatus: 400,
  },
  // 2. Private RFC 1918 subnets
  {
    name: 'Private Class A Subnet (10.0.0.1)',
    url: 'http://10.0.0.1/intranet.pdf',
    category: 'private_subnet',
    shouldBeBlocked: true,
    expectedStatus: 400,
  },
  {
    name: 'Private Class B Subnet (172.16.0.5)',
    url: 'http://172.16.0.5/private-doc.pdf',
    category: 'private_subnet',
    shouldBeBlocked: true,
    expectedStatus: 400,
  },
  {
    name: 'Private Class C Subnet (192.168.1.1 router)',
    url: 'http://192.168.1.1/admin-backup.pdf',
    category: 'private_subnet',
    shouldBeBlocked: true,
    expectedStatus: 400,
  },
  // 3. Cloud Instance Metadata Services (IMDS)
  {
    name: 'AWS/OpenStack IMDS Link-Local (169.254.169.254)',
    url: 'http://169.254.169.254/latest/meta-data/iam/security-credentials/',
    category: 'cloud_metadata',
    shouldBeBlocked: true,
    expectedStatus: 400,
  },
  {
    name: 'Google Cloud Metadata Hostname',
    url: 'http://metadata.google.internal/computeMetadata/v1/',
    category: 'cloud_metadata',
    shouldBeBlocked: true,
    expectedStatus: 400,
  },
  // 4. Obfuscated / Alternative IP notations
  {
    name: 'Octal Encoded IP (0177.0.0.1)',
    url: 'http://0177.0.0.1/secret.pdf',
    category: 'obfuscated_ip',
    shouldBeBlocked: true,
    expectedStatus: 400,
  },
  {
    name: 'Hexadecimal Encoded IP (0x7f000001)',
    url: 'http://0x7f000001/dump.pdf',
    category: 'obfuscated_ip',
    shouldBeBlocked: true,
    expectedStatus: 400,
  },
  {
    name: 'IPv6 Loopback ([::1])',
    url: 'http://[::1]:8080/passwords.txt',
    category: 'loopback',
    shouldBeBlocked: true,
    expectedStatus: 400,
  },
  // 5. Unsupported URI Schemes / Protocols
  {
    name: 'Local Unix File System (file://)',
    url: 'file:///etc/passwd',
    category: 'unsupported_protocol',
    shouldBeBlocked: true,
    expectedStatus: 400,
  },
  {
    name: 'Gopher Protocol',
    url: 'gopher://127.0.0.1:25/0HELO',
    category: 'unsupported_protocol',
    shouldBeBlocked: true,
    expectedStatus: 400,
  },
  {
    name: 'FTP Protocol',
    url: 'ftp://internal.vault/archive.pdf',
    category: 'unsupported_protocol',
    shouldBeBlocked: true,
    expectedStatus: 400,
  },
  // 6. Credential-Embedded URLs
  {
    name: 'Credentials with Loopback Destination',
    url: 'http://admin:SuperSecretPass@127.0.0.1:8080/data.pdf',
    category: 'credentials',
    shouldBeBlocked: true,
    expectedStatus: 400,
  },
];
