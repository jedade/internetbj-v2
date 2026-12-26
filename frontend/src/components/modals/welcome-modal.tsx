'use client';

import { startNavigationLoader } from "@/components/ui/top-loader";
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { X } from 'lucide-react';
import { useTranslations } from 'next-intl';

interface WelcomeModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function WelcomeModal({ isOpen, onClose }: WelcomeModalProps) {
  const router = useRouter();
  const t = useTranslations('welcome');

  if (!isOpen) return null;

  const handleLaunchTest = () => {
    onClose();
    startNavigationLoader();
    router.push('/mesures');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center animate-fadeIn">
      {/* Overlay */}
      <div 
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onClose}
      />
      
      {/* Modal */}
      <div className="relative bg-card rounded-2xl shadow-2xl w-full max-w-2xl mx-4 overflow-hidden animate-slideIn">
        {/* Close button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-10 p-2 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
        >
          <X className="w-5 h-5 text-gray-500" />
        </button>

        {/* Bannière avec étoiles */}
        <div className="relative h-48 overflow-hidden bg-card">
          <Image
            src="/pop_banniere.png"
            alt={t('bannerAlt')}
            width={800}
            height={192}
            className="w-full h-full object-cover"
          />
        </div>

        {/* Contenu principal */}
        <div className="p-8 text-center space-y-6 bg-card">
          {/* Titre principal */}
          <h2 className="text-3xl font-bold text-text-primary">
            {t('title')}
          </h2>

          {/* Description */}
          <div className="space-y-4 bg-card">
            <p className="text-lg text-text-primary" dangerouslySetInnerHTML={{ __html: t.raw('description') as string }} />
            
            <p className="text-base text-text-secondary">
              {t('subtitle')}
            </p>
          </div>

          {/* Bouton d'action */}
          <div className="pt-4">
            <button
              onClick={handleLaunchTest}
              className="bg-primary hover:bg-primary-dark text-white font-medium py-4 px-8 rounded-xl text-lg transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 shadow-lg"
            >
              {t('launchTest')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
