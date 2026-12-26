/**
 * Composant de partage des résultats Speedtest
 * Génère une image et permet le partage sur les réseaux sociaux
 */

'use client';

import React, { useState, useRef, useEffect } from 'react';
import html2canvas from 'html2canvas';
import { motion } from 'framer-motion';
import { 
  XMarkIcon
} from '@heroicons/react/24/outline';
import { useTheme } from 'next-themes';
import { fontClasses } from '@/lib/fonts';
import { SpeedTestResults } from '@/lib/speedtest-net-service';
import Image from 'next/image';
import { CalendarIcon, ClipboardIcon, MapPinIcon, CheckIcon, Loader2 } from 'lucide-react';
import { GlobeAltIcon } from '@heroicons/react/24/outline';
import { ShareUploadResponse } from '@/types/share';
import { ShareCardForCapture } from './share-card-for-capture';
import { useLocale, useTranslations } from 'next-intl';

interface SpeedTestShareProps {
  results: SpeedTestResults;
  onClose: () => void;
}

/**
 * Modal de partage des résultats avec génération d'image
 */
export const SpeedTestShare: React.FC<SpeedTestShareProps> = ({
  results,
  onClose
}) => {
  const { theme } = useTheme();
  const locale = useLocale();
  const t = useTranslations('share.modal');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [generatedImage, setGeneratedImage] = useState<string | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const shareCardRef = useRef<HTMLDivElement>(null);
  const captureCardRef = useRef<HTMLDivElement>(null);

  const isDark = theme === 'dark';

  // Génération automatique de l'image et du lien partageable à l'ouverture
  useEffect(() => {
    let isMounted = true;

    const initializeShare = async () => {
      // Attendre que le composant de capture soit prêt (avec plusieurs tentatives)
      let attempts = 0;
      while (!captureCardRef.current && attempts < 10) {
        await new Promise(resolve => setTimeout(resolve, 100));
        attempts++;
      }

      if (!isMounted || !captureCardRef.current) {
        console.warn('Le composant de capture n\'est pas prêt');
        return;
      }

      // Générer l'image si elle n'existe pas encore
      try {
        setIsGenerating(true);
        const canvas = await html2canvas(captureCardRef.current, {
          backgroundColor: isDark ? '#1a1a1a' : '#ffffff',
          scale: 2, // Haute qualité
          logging: false,
          useCORS: true,
          allowTaint: true,
        });

        if (!isMounted) return;

        const imageUrl = canvas.toDataURL('image/png');
        setGeneratedImage(imageUrl);

        // Créer automatiquement le lien partageable après la génération de l'image
        setIsUploading(true);
        try {
          const response = await fetch('/api/speedtest/share/upload', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              imageBase64: imageUrl,
              results: {
                ...results,
                timestamp: results.timestamp.toISOString(),
              },
            }),
          });

          if (!isMounted) return;

          if (response.ok) {
            const data: ShareUploadResponse = await response.json();
            setShareUrl(data.shareUrl);
          } else {
            const errorData = await response.json();
            console.error('Erreur lors de l\'upload:', errorData.message || 'Erreur inconnue');
          }
        } catch (error) {
          console.error('Erreur lors de la création du lien:', error);
        } finally {
          if (isMounted) {
            setIsUploading(false);
          }
        }
      } catch (error) {
        console.error("Erreur lors de la génération de l'image:", error);
      } finally {
        if (isMounted) {
          setIsGenerating(false);
        }
      }
    };

    initializeShare();

    return () => {
      isMounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Se déclenche uniquement au montage - isDark et results sont intentionnellement exclus

  // Génération de l'image des résultats
  const generateImage = async () => {
    if (!captureCardRef.current) {
      alert(t('captureNotReady'));
      return;
    }

    setIsGenerating(true);

    try {
      const canvas = await html2canvas(captureCardRef.current, {
        backgroundColor: isDark ? '#1a1a1a' : '#ffffff',
        scale: 2, // Haute qualité
        logging: false,
        useCORS: true,
        allowTaint: true,
      });

      const imageUrl = canvas.toDataURL('image/png');
      setGeneratedImage(imageUrl);
    } catch (error) {
      console.error("Erreur lors de la génération de l'image:", error);
      alert(t('imageGenerationError'));
    } finally {
      setIsGenerating(false);
    }
  };

  // Partage sur les réseaux sociaux
  const shareToSocial = (platform: 'facebook' | 'twitter' | 'whatsapp' | 'linkedin') => {
    // Utiliser le lien partageable s'il est disponible
    if (!shareUrl) {
      alert(t('linkGenerating'));
      return;
    }

    const shareText = t('shareText', {
      download: results.download.toFixed(2),
      upload: results.upload.toFixed(2),
      ping: results.ping
    });
    // Le shareUrl contient déjà l'URL complète depuis l'API
    const fullUrl = shareUrl;

    const urls = {
      facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(fullUrl)}`,
      twitter: `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(fullUrl)}`,
      whatsapp: `https://wa.me/?text=${encodeURIComponent(shareText + '\n' + fullUrl)}`,
      linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(fullUrl)}`
    };

    window.open(urls[platform], '_blank', 'width=600,height=400');
  };

  // Upload vers MinIO et création du lien partageable
  const createShareableLink = async () => {
    if (!generatedImage) return;

    setIsUploading(true);

    try {
      const response = await fetch('/api/speedtest/share/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          imageBase64: generatedImage,
          results: {
            ...results,
            timestamp: results.timestamp.toISOString(),
          },
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Erreur lors de l\'upload');
      }

      const data: ShareUploadResponse = await response.json();
      setShareUrl(data.shareUrl);
    } catch (error) {
      console.error('Erreur lors de l\'upload:', error);
      alert(`${t('uploadError')}: ${error instanceof Error ? error.message : 'Erreur inconnue'}`);
    } finally {
      setIsUploading(false);
    }
  };

  // Copie du lien partageable
  const copyShareLink = async () => {
    if (!shareUrl) return;

    try {
        await navigator.clipboard.writeText(shareUrl);
        setLinkCopied(true);
        setTimeout(() => setLinkCopied(false), 2000);
    } catch (error) {
      console.error('Erreur de copie:', error);
      alert(t('copyError'));
    }
  };

  // Copie dans le presse-papier
  const copyToClipboard = async () => {
    // Utiliser le lien partageable s'il est disponible, sinon attendre
    if (shareUrl) {
      try {
        // Le shareUrl contient déjà l'URL complète depuis l'API
        await navigator.clipboard.writeText(shareUrl);
        setLinkCopied(true);
        setTimeout(() => setLinkCopied(false), 2000);
      } catch (error) {
        console.error('Erreur de copie:', error);
        alert(t('copyError'));
      }
    } else {
      // Si le lien n'est pas encore disponible, afficher un message
      alert(t('linkGenerating'));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-transparent bg-opacity-10 p-4">
      {/* Composant invisible pour la capture, avec des styles en ligne */}
      <ShareCardForCapture ref={captureCardRef} results={results} theme={theme === 'dark' ? 'dark' : 'light'} />
      
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.9 }}
        className={`relative max-w-2xl w-full rounded-2xl p-8 py-10 shadow-2xl bg-card max-h-[100vh] overflow-y-auto my-8`}
      >
        {/* Bouton de fermeture */}
        <button
          onClick={onClose}
          className={`absolute top-4 right-4 p-2 rounded-full transition-colors ${
            isDark 
              ? 'hover:bg-gray-700 text-gray-300' 
              : 'hover:bg-gray-200 text-gray-700'
          }`}
        >
          <XMarkIcon className="w-6 h-6" />
        </button>

        {/* Titre */}
        <h2 className={`${fontClasses.heading.h3} mb-6 text-text-primary`}>
          {t('title')}
        </h2>

        {/* Carte des résultats à capturer */}
        <div
          ref={shareCardRef}
          className={`relative p-8 rounded-xl mb-6 ${
            'bg-card border border-border-muted'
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
              <div className={`text-4xl font-bold mb-1 ${isDark ? 'text-blue-400' : 'text-blue-600'}`}>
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
              <div className={`text-4xl font-bold mb-1 ${isDark ? 'text-orange-400' : 'text-orange-600'}`}>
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
                    {t('server')}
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
        </div>

        {/* Boutons d'action */}
        <div className="space-y-4">
          {/* Indicateur de chargement pendant la génération automatique */}
          {(isGenerating || isUploading) && (
            <div className="flex items-center justify-center gap-3 py-4">
              <Loader2 className="w-5 h-5 animate-spin text-primary" />
              <p className={`text-sm ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>
                {isGenerating ? t('generatingImage') : t('creatingLink')}
              </p>
            </div>
          )}

          {/* Lien partageable généré */}
          {shareUrl && (
            <div className={`p-4 rounded-lg ${
              isDark ? 'bg-gray-800 border border-gray-700' : 'bg-gray-50 border border-gray-200'
            }`}>
              <p className={`text-sm mb-2 ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>
                {t('shareableLink')}
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={shareUrl}
                  readOnly
                  className={`flex-1 px-3 py-2 rounded border ${
                    isDark
                      ? 'bg-gray-700 border-gray-600 text-white'
                      : 'bg-white border-gray-300 text-gray-900'
                  } text-sm`}
                />
                <button
                  onClick={copyShareLink}
                  className={`p-2 rounded transition-colors ${
                    isDark
                      ? 'bg-gray-700 hover:bg-gray-600 text-white'
                      : 'bg-gray-200 hover:bg-gray-300 text-gray-700'
                  }`}
                  title={t('copyLink')}
                >
                  {linkCopied ? (
                    <CheckIcon className="w-5 h-5 text-green-500" />
                  ) : (
                    <ClipboardIcon className="w-5 h-5" />
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Boutons de partage social */}
          <div className="flex items-center justify-center gap-3 pt-4 border-t border-border-muted">
            <button
              onClick={() => shareToSocial('facebook')}
              disabled={isGenerating || isUploading || !shareUrl}
              className={`flex items-center justify-center ${
                (isGenerating || isUploading || !shareUrl) ? 'opacity-50 cursor-not-allowed' : ''
              }`}
            >
              <Image src={`/icon/${theme === 'light' ? 'Outline_icon_white' : 'Outline_icon_black'}/facebook.png`} alt="Facebook" width={50} height={50} />
            </button>
            <button
              onClick={() => shareToSocial('twitter')}
              disabled={isGenerating || isUploading || !shareUrl}
              className={`flex items-center justify-center ${
                (isGenerating || isUploading || !shareUrl) ? 'opacity-50 cursor-not-allowed' : ''
              }`}
            >
              <Image src={`/icon/${theme === 'light' ? 'Outline_icon_white' : 'Outline_icon_black'}/x.png`} alt="Twitter" width={50} height={50} />
            </button>
            <button
              onClick={() => shareToSocial('whatsapp')}
              disabled={isGenerating || isUploading || !shareUrl}
              className={`flex items-center justify-center ${
                (isGenerating || isUploading || !shareUrl) ? 'opacity-50 cursor-not-allowed' : ''
              }`}
            >
              <Image src={`/icon/${theme === 'light' ? 'Outline_icon_white' : 'Outline_icon_black'}/whatsapp.png`} alt="WhatsApp" width={50} height={50} />
            </button>

            {/* Copier dans le presse-papier */}
            
          </div>
        </div>
      </motion.div>
    </div>
  );
};

