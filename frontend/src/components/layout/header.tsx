"use client";

import { startNavigationLoader } from "@/components/ui/top-loader";
import React, { useState } from "react";
import Image from "next/image";
import { ChevronDown, User, Menu } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";
import AuthModal from "@/components/auth/auth-modal";
import { useAuth } from "@/contexts/auth-context";
import { useLocale, useTranslations } from 'next-intl';
import { useRouter, usePathname } from '@/i18n/routing';

interface HeaderProps {
  title: string;
  className?: string;
  onMenuClick?: () => void;
  showMenuButton?: boolean;
}

function LanguageSelector() {
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const t = useTranslations('header.language');
  const [isOpen, setIsOpen] = useState(false);

  const languages = [
    { code: 'fr', name: t('french'), flag: '🇫🇷' },
    { code: 'en', name: t('english'), flag: '🇬🇧' },
  ];

  const currentLanguage = languages.find(lang => lang.code === locale) || languages[0];

  const handleLanguageChange = (newLocale: string) => {
    setIsOpen(false);
    if (newLocale === locale) return; // même langue : aucune navigation, donc pas de chargement bloqué
    startNavigationLoader();
    router.replace(pathname, { locale: newLocale });
  };

  return (
    <div className="relative">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center space-x-3 px-4 py-2 rounded-lg bg-background hover:bg-card  shadow-sm  transition-colors"
      >
        <div className="flex items-center space-x-2">
          <span className="text-lg">{currentLanguage.flag}</span>
          <span className="text-sm font-semibold text-text-secondary">
            {currentLanguage.name}
          </span>
        </div>
        <ChevronDown className={`w-4 h-4 text-gray-500 dark:text-gray-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>
      
      {isOpen && (
        <>
          <div 
            className="fixed inset-0 z-10" 
            onClick={() => setIsOpen(false)}
          />
          <div className="absolute right-0 mt-2 w-48 rounded-lg bg-card shadow-lg  z-20">
            {languages.map((lang) => (
              <button
                key={lang.code}
                onClick={() => handleLanguageChange(lang.code)}
                className={`w-full flex items-center space-x-3 px-4 py-2 text-left bg-background hover:bg-card transition-colors ${
                  locale === lang.code ? 'bg-card' : ''
                }`}
              >
                <span className="text-lg">{lang.flag}</span>
                <span className="text-sm font-semibold text-text-secondary">
                  {lang.name}
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

interface UserAvatarProps {
  userName: string;
  isConnected: boolean;
  onLoginClick: () => void;
}

function UserAvatar({ userName, isConnected, onLoginClick }: UserAvatarProps) {
  const t = useTranslations('header');
  
  // Dans la maquette, on voit toujours le bouton "Connexion" avec le gradient bleu
  if (isConnected) {
    return (
      <span 
        className="px-4 sm:px-6 py-2 bg-transparent text-primary rounded-lg font-medium text-sm sm:text-base"
      >
        {userName}
      </span>
    );
  }
  return (
    <button 
      onClick={onLoginClick}
      className="px-4 sm:px-6 py-2 bg-transparent border border-primary text-primary rounded-lg hover:opacity-90 transition-opacity duration-200 font-medium text-sm sm:text-base"
    >
      {t('login')}
    </button>
  );
}

export function Header({ title, className, onMenuClick, showMenuButton = false }: HeaderProps) {
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const { isAuthenticated, user } = useAuth();

  return (
    <header className={cn(
      "bg-background flex-shrink-0",
      className
    )}>
      <div className="px-6 py-4">
        <div className="flex items-center justify-between">
          {/* Titre de la page avec bouton menu mobile */}
          <div className="flex items-center space-x-4">
            {showMenuButton && (
              <button
                onClick={onMenuClick}
                className="lg:hidden w-10 h-10 rounded-lg bg-border-muted/20 hover:bg-border-muted/40 transition-colors duration-200 flex items-center justify-center"
              >
                <Menu className="w-5 h-5 text-text-secondary dark:text-gray-400" />
              </button>
            )}
            <h1 className="text-2xl sm:text-3xl font-bold text-text-page-title">
              {title}
            </h1>
          </div>

          {/* Actions de droite */}
          <div className="flex items-center space-x-4">

            {/* Toggle du thème */}
            <ThemeToggle />
            
            {/* Sélecteur de langue */}
            <LanguageSelector />

            {/* Avatar utilisateur */}
            <UserAvatar 
              userName={user?.first_name && user?.last_name ? `${user.first_name} ${user.last_name}` : user?.email || 'Utilisateur'}
              isConnected={isAuthenticated}
              onLoginClick={() => setIsAuthModalOpen(true)}
            />
          </div>
        </div>
      </div>

      {/* Modal d'authentification */}
      <AuthModal 
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
      />
    </header>
  );
}
