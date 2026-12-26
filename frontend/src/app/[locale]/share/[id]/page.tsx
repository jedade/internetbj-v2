/**
 * Page publique pour afficher les résultats Speedtest partagés
 * Route: /share/[id]
 */

'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { CalendarIcon, MapPinIcon, XCircle, Clock } from 'lucide-react';
import { GlobeAltIcon } from '@heroicons/react/24/outline';
import { fontClasses } from '@/lib/fonts';
import { ShareGetResponse, ShareError } from '@/types/share';
import { useTheme } from 'next-themes';
import { useLocale, useTranslations } from 'next-intl';
import { BrandSpinner } from "@/components/ui/brand-loader";

type SharePageState = 'loading' | 'success' | 'error' | 'expired';

export default function SharePage() {
  const params = useParams();
  const { theme } = useTheme();
  const locale = useLocale();
  const t = useTranslations('share');
  const [state, setState] = useState<SharePageState>('loading');
  const [shareData, setShareData] = useState<ShareGetResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const id = params.id as string;

  const isDark = theme === 'dark';

  useEffect(() => {
    if (!id) {
      setState('error');
      setErrorMessage(t('invalidId'));
      return;
    }

    const fetchShareData = async () => {
      try {
        setState('loading');
        const response = await fetch(`/api/speedtest/share/${id}`);

        if (!response.ok) {
          const errorData: ShareError = await response.json();
          
          if (response.status === 410 || errorData.error === 'SHARE_EXPIRED') {
            setState('expired');
            setErrorMessage(t('shareExpired'));
          } else if (response.status === 404) {
            setState('error');
            setErrorMessage(t('shareNotFound'));
          } else {
            setState('error');
            setErrorMessage(errorData.message || t('loadError'));
          }
          return;
        }

        const data: ShareGetResponse = await response.json();
        setShareData(data);
        setState('success');
      } catch (error) {
        console.error('Erreur lors de la récupération du partage:', error);
        setState('error');
        setErrorMessage(t('connectionError'));
      }
    };

    fetchShareData();
  }, [id]);

  if (state === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center space-y-4">
          <BrandSpinner size="lg" className="mx-auto block" />
          <p className={fontClasses.body.base + ' text-text-secondary'}>
            Chargement des résultats...
          </p>
        </div>
      </div>
    );
  }

  if (state === 'error' || state === 'expired') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background px-4">
        <div className="max-w-md w-full text-center space-y-6">
          <div className="flex justify-center">
            <div className={`w-16 h-16 rounded-full flex items-center justify-center ${
              isDark ? 'bg-red-900/20' : 'bg-red-100'
            }`}>
              <XCircle className={`w-10 h-10 ${
                isDark ? 'text-red-400' : 'text-red-600'
              }`} />
            </div>
          </div>
          <div className="space-y-2">
            <h1 className={fontClasses.heading.h2 + ' text-text-primary'}>
              {state === 'expired' ? t('expired') : t('error')}
            </h1>
            <p className={fontClasses.body.base + ' text-text-secondary'}>
              {errorMessage}
            </p>
          </div>
          <Link
            href="/"
            className={`inline-block ${fontClasses.ui.button} bg-primary hover:bg-primary-dark text-white py-3 px-6 rounded-lg transition-colors duration-200`}
          >
            {t('backToHome')}
          </Link>
        </div>
      </div>
    );
  }

  if (state === 'success' && shareData) {
    const { metadata, imageUrl } = shareData;
    const { results } = metadata;

    return (
      <div className="min-h-screen bg-background py-12 px-4">
        <div className="max-w-4xl mx-auto">
          {/* Header */}
          <div className="text-center mb-8">
            <h1 className={fontClasses.heading.h1 + ' text-text-primary mb-2'}>
              {t('title')}
            </h1>
            <p className={fontClasses.body.base + ' text-text-secondary'}>
              {t('subtitle')}
            </p>
          </div>

          {/* Carte des résultats */}
          <div
            className={`relative p-8 rounded-xl mb-6 ${
              'bg-card border border-border-muted shadow-lg'
            }`}
          >
            {/* Logo et titre */}
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3 flex-col">
                <Image
                  src={`/Logo/${theme === 'light' ? 'White_theme' : 'Dark_theme'}/logo-with-powered.png`}
                  alt="InternetBJ"
                  width={200}
                  height={100}
                  className="rounded"
                />
              </div>
            </div>

            {/* Résultats principaux */}
            <div className="grid grid-cols-2 gap-6 mb-6">
              {/* Download */}
              <div className="text-center">
                <div className={`text-sm uppercase tracking-wide mb-2 ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
                  📥 Download
                </div>
                <div className={`text-5xl font-bold mb-1 ${isDark ? 'text-blue-400' : 'text-blue-600'}`}>
                  {results.download.toFixed(2)}
                </div>
                <div className={`text-lg ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
                  Mbps
                </div>
              </div>

              {/* Upload */}
              <div className="text-center">
                <div className={`text-sm uppercase tracking-wide mb-2 ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
                  📤 Upload
                </div>
                <div className={`text-5xl font-bold mb-1 ${isDark ? 'text-orange-400' : 'text-orange-600'}`}>
                  {results.upload.toFixed(2)}
                </div>
                <div className={`text-lg ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
                  Mbps
                </div>
              </div>
            </div>

            {/* Ping et Jitter */}
            <div className="grid grid-cols-2 gap-4 mb-6">
              <div className={`p-3 rounded-lg text-center ${isDark ? 'bg-gray-700' : 'bg-white'}`}>
                <div className={`text-xs uppercase mb-1 ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
                  Ping
                </div>
                <div className={`text-2xl font-bold ${isDark ? 'text-green-400' : 'text-green-600'}`}>
                  {results.ping} ms
                </div>
              </div>
              <div className={`p-3 rounded-lg text-center ${isDark ? 'bg-gray-700' : 'bg-white'}`}>
                <div className={`text-xs uppercase mb-1 ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
                  Jitter
                </div>
                <div className={`text-2xl font-bold ${isDark ? 'text-white' : 'text-gray-900'}`}>
                  {results.jitter || 0} ms
                </div>
              </div>
            </div>

            {/* Informations serveur et client */}
            <div className={`border-t pt-4 ${isDark ? 'border-gray-700' : 'border-gray-200'}`}>
              <div className="space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                  <div>
                    <span className="text-text-secondary">
                      {t('server')}:
                    </span>
                    <span className={`ml-2 font-semibold text-text-primary`}>
                      {results.server?.name || 'N/A'}
                    </span>
                  </div>
                  <div className="text-text-secondary flex items-center gap-2">
                    <CalendarIcon className="w-4 h-4" />
                    <span className={`ml-2 font-semibold text-text-primary`}>
                      {new Date(results.timestamp).toLocaleDateString(locale === 'fr' ? 'fr-FR' : 'en-US')}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <MapPinIcon className="w-4 h-4" />
                    <span className={`ml-2 font-semibold text-text-primary`}>
                      {results.client?.city || 'N/A'}, {results.client?.country || 'N/A'}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-6 text-sm">
                  <div className="flex items-center space-x-2">
                    <GlobeAltIcon className={`h-4 w-4 ${isDark ? 'text-gray-400' : 'text-gray-600'}`} />
                    <div>
                      <div className="font-semibold text-text-primary">{results.client?.isp || 'N/A'}</div>
                      <div className={`text-xs font-mono ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>{results.client?.ip || 'N/A'}</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Date d'expiration */}
            <div className={`mt-4 pt-4 border-t ${isDark ? 'border-gray-700' : 'border-gray-200'} flex items-center gap-2 text-xs text-text-secondary`}>
              <Clock className="w-4 h-4" />
              <span>
                {t('expiresOn')} {new Date(metadata.expiresAt).toLocaleDateString(locale === 'fr' ? 'fr-FR' : 'en-US', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })}
              </span>
            </div>
          </div>

          {/* Image générée */}
          {/* {imageUrl && (
            <div className="mb-6">
              <div className="rounded-lg overflow-hidden shadow-lg">
                <img
                  src={imageUrl}
                  alt="Résultats du test de vitesse"
                  className="w-full h-auto"
                />
              </div>
            </div>
          )} */}

          {/* Bouton retour */}
          <div className="text-center">
            <Link
              href="/"
              className={`inline-block ${fontClasses.ui.button} bg-primary hover:bg-primary-dark text-white py-3 px-6 rounded-lg transition-colors duration-200`}
            >
              {t('backToHome')}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return null;
}

