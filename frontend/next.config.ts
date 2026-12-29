import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');
const dev = process.env.NODE_ENV !== 'production';

/** Origine d'une adresse de configuration ; rien si elle est absente ou mal écrite. */
function origin(url: string | undefined): string[] {
  try {
    return url ? [new URL(url).origin] : [];
  } catch {
    return [];
  }
}

// Adresses que le navigateur peut appeler. Ajouter ici tout nouveau service, sinon il sera bloqué.
const CONNECT = [
  "'self'",
  ...origin(process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000'),
  'https://speed.cloudflare.com', // test de débit
  'https://ipapi.co', // opérateur et ville
  'https://ipv4.icanhazip.com', // adresse IPv4
  'https://api6.ipify.org', // test IPv6
  'https://api64.ipify.org',
  'https://valid.rpki.cloudflare.com', // test RPKI
  'https://invalid.rpki.cloudflare.com',
  'https://sigok.ippacket.stream', // test DNSSEC
  'https://sigfail.ippacket.stream',
  'https://cloudflare-dns.com', // test DNS chiffré
  'https://dns.google',
  ...(dev ? ['ws:'] : []),
];

const csp = [
  "default-src 'self'",
  // pages rendues à l'avance : Next.js y inscrit des scripts en ligne, sans jeton possible
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src ${CONNECT.join(' ')}`,
  `frame-src ${origin(process.env.NEXT_PUBLIC_SUPERSET_URL).join(' ') || "'none'"}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "object-src 'none'",
  "form-action 'self'",
].join('; ');

const nextConfig: NextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'Content-Security-Policy', value: csp },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          // la géolocalisation (facultative) sert à situer la mesure ; le reste est coupé
          { key: 'Permissions-Policy', value: 'geolocation=(self), camera=(), microphone=(), payment=(), usb=()' },
          ...(dev ? [] : [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }]),
        ],
      },
      // liens à usage unique : l'adresse complète ne part vers aucun autre site
      {
        source: '/:locale/(activate-account|password-reset)/:path*',
        headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
