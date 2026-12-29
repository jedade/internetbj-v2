import { Suspense } from 'react';
import type { Metadata, Viewport } from 'next';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { ThemeProvider } from '@/components/providers/theme-provider';
import { TopLoader } from '@/components/ui/top-loader';
import { AuthProvider } from '@/contexts/auth-context';
import { routing } from '@/i18n/routing';
import { SITE_URL } from '@/lib/metadata';

type Props = { children: React.ReactNode; params: Promise<{ locale: string }> };

export const generateStaticParams = () => routing.locales.map((locale) => ({ locale }));

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: 'Internet.bj', template: '%s · Internet.bj' },
  applicationName: 'Internet.bj',
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F5F6FA' },
    { media: '(prefers-color-scheme: dark)', color: '#0D0F11' },
  ],
};

export default async function LocaleLayout({ children, params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  // langue connue sans lire la requête : les pages peuvent être préparées à l'avance
  setRequestLocale(locale);

  return (
    <html lang={locale} suppressHydrationWarning>
      <body className="antialiased bg-background">
        <NextIntlClientProvider>
          <Suspense fallback={null}>
            <TopLoader />
          </Suspense>
          <ThemeProvider attribute="class" defaultTheme="light" enableSystem>
            <AuthProvider>{children}</AuthProvider>
          </ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
