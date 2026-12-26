"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import { MainLayout } from "@/components/layout/main-layout";
import { useTheme } from "next-themes";
import { useTranslations } from 'next-intl';

const Logo = ({ theme, logo, className, alt }: { theme: string, logo: string, className: string, alt: string }) => {
  return (
    <Image
      src={`/Logo/${theme === 'light' ? 'White_theme' : 'Dark_theme'}/${logo}`}
      alt={alt}
      width={240}
      height={240}
      className={className}
    />
  );
};

export default function AProposPage() {
  const { theme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const t = useTranslations('about');
  const tDesc = useTranslations('about.description');
  const tPartners = useTranslations('about.partners');

  // Éviter les erreurs d'hydratation en attendant que le composant soit monté côté client
  useEffect(() => {
    setMounted(true);
  }, []);
  return (
    <MainLayout title={t('title')}>
      <div className="space-y-2">
        {/* Bannière avec image de fond */}
        <div className="relative h-60 overflow-hidden rounded-xl">
          <Image
            src="/banniere.png"
            alt={t('banner')}
            width={1200}
            height={240}
            className="w-full h-auto"
          />
        </div>

        {/* Logo et titre Internet Society */}
        <div className="bg-card rounded-xl p-8 shadow-card">
          

          {/* Description du projet */}
          <div className="space-y-6 text-text-primary leading-relaxed">
            <div className="flex items-center justify-between">
              <div>
                  <p className="text-lg">
                    <strong>{tDesc('introBold')}</strong> {tDesc('intro')}
                  </p>
              </div>
            <div className="flex items-center mb-8">
                {mounted && (
                  <Logo
                    theme={theme || 'light'}
                    logo="chapitre-logo.png"
                    className="w-60 h-auto mr-4"
                    alt="Internet Society Logo"
                  />
                )}
              </div>
            </div>
            

            <p>
              {tDesc('goal')}
            </p>

            <p>
              {tDesc('help')}
            </p>

            <p>
              {tDesc('parts')}
            </p>

            <p>
              {tDesc('dataVentilation')} {tDesc('measurements')}
            </p>
          </div>
        </div>

        {/* Section Partenaires */}
        <div className="bg-card rounded-xl p-8 shadow-card">
          <h3 className="text-2xl font-bold text-text-primary mb-12 text-center">
            {tPartners('title')}
          </h3>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-12 items-center justify-items-center py-8">
            {mounted && (
              <>
                {/* Internet Society */}
                <div className="flex items-center justify-center p-6 hover:scale-105 transition-transform duration-200">
                  <Logo
                    theme={theme || 'light'}
                    logo="Logo-Internet-Society.png"
                    className="h-30 w-auto max-w-full object-contain transition-all duration-300"
                    alt={tPartners('internetSociety')}
                  />
                </div>

                {/* Internet Society Foundation */}
                <div className="flex items-center justify-center p-6 hover:scale-105 transition-transform duration-200">
                    <Logo
                        theme={theme || 'light'}
                        logo="Internet-Society-Foundation-Logo.png"
                        className="h-30 w-auto max-w-full object-contain transition-all duration-300"
                        alt={tPartners('internetSocietyFoundation')}
                    />
                </div>

                {/* AFRINIC */}
                <div className="flex items-center justify-center p-6 hover:scale-105 transition-transform duration-200">
                  <Logo
                    theme={theme || 'light'}
                    logo="AFRINIC-logo.svg.png"
                    className="h-30 w-auto max-w-full object-contain transition-all duration-300"
                    alt={tPartners('afrinic')}
                  />
                </div>

                {/* ICANN */}
                <div className="flex items-center justify-center p-6 hover:scale-105 transition-transform duration-200">
                <Logo
                    theme={theme || 'light'}
                    logo="ican.png"
                    className="h-30 w-auto max-w-full object-contain transition-all duration-300"
                    alt={tPartners('icann')}
                  />
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </MainLayout>
  );
}