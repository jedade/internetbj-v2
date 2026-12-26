import type { NextConfig } from "next";
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const nextConfig: NextConfig = {
  // Configuration pour Docker et production
  output: 'standalone',
  
  // Optimisations pour la production
  compress: true,
  poweredByHeader: false,
  
  // Supprimer les console.log en production (garder error et warn)
  compiler: {
    removeConsole: process.env.NODE_ENV === 'production' ? {
      exclude: ['error', 'warn'],
    } : false,
  },
  
  // Configuration des images
  images: {
    unoptimized: false,
    // seules ces origines peuvent servir des images optimisées par Next (remplace images.domains)
    // localhost uniquement en développement
    remotePatterns: process.env.NODE_ENV === 'production' ? [] : [{ protocol: 'http', hostname: 'localhost' }],
  },
  
  // Variables d'environnement publiques
  env: {
    CUSTOM_KEY: process.env.CUSTOM_KEY,
  },
  
  // Headers de sécurité
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            // directives sans effet sur les tests de débit (connect-src libre) : pas d'inclusion du site
            // dans un cadre, pas de <base> détournée, pas de plugins, formulaires vers le site seulement
            key: 'Content-Security-Policy',
            value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'",
          },
          {
            // la géolocalisation (facultative) sert à situer la mesure ; le reste est coupé
            key: 'Permissions-Policy',
            value: 'geolocation=(self), camera=(), microphone=(), payment=(), usb=(), interest-cohort=()',
          },
          ...(process.env.NODE_ENV === 'production'
            ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }]
            : []),
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
