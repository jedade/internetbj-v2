import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/metadata';

export default function robots(): MetadataRoute.Robots {
  // /share/ reste lisible : les réseaux sociaux y prennent la vignette, et la page se déclare « noindex »
  return { rules: { userAgent: '*', allow: '/', disallow: ['/api/', '/*/activate-account/', '/*/password-reset'] }, sitemap: `${SITE_URL}/sitemap.xml` };
}
