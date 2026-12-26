"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Map as MapIcon,
  History,
  FileText,
  LogOut,
  ChevronLeft,
  ChevronRight,
  ExternalLink 
} from "lucide-react";
import { cn } from "@/lib/utils";
import { CustomIcon } from "@/components/ui/custom-icon";
import { useTheme } from "next-themes";
import { fontClasses } from "@/lib/fonts";
import { AnalysesSubmenu } from "@/components/ui/analyses-submenu";
import { useAuth } from "@/contexts/auth-context";
import AuthModal from "@/components/auth/auth-modal";
import { useTranslations } from 'next-intl';
import { Link as I18nLink } from '@/i18n/routing';

interface SidebarProps {
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

export function Sidebar({ isCollapsed = false, onToggleCollapse }: SidebarProps) {
  const pathname = usePathname();
  const { theme } = useTheme();
  const { isAuthenticated, user, logout } = useAuth();
  const [mounted, setMounted] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const t = useTranslations('navigation');

  const navigation: { name: string; href: string; iconName: string; lucide?: typeof BarChart3 }[] = [
    {
      name: t('dashboard'),
      href: "/",
      iconName: "dashboard",
    },
    {
      name: t('indicators'),
      href: "/indicateurs",
      iconName: "indicateurs",
      lucide: BarChart3,
    },
    {
      name: t('map'),
      href: "/carte",
      iconName: "carte",
      lucide: MapIcon,
    },
    {
      name: t('measures'),
      href: "/mesures",
      iconName: "mesures",
    },
    // Note: Analyses est inséré dynamiquement après "Mesures" via AnalysesSubmenu
    {
      name: t('about'),
      href: "/a-propos",
      iconName: "a-propos",
    },
  ];

  const secondaryNavigation = [
    {
      name: t('history'),
      href: "/histoire",
      iconName: "histoire",
      external: false,
    },
    {
      name: t('documentation'),
      href: "/documentation",
      iconName: "documentation",
      external: false,
    },
  ];

  // S'assurer que le composant est monté côté client
  useEffect(() => {
    setMounted(true);
  }, []);

  // Utiliser un thème par défaut pendant le chargement initial
  const currentTheme = mounted ? theme : 'light';

  return (
    <>
    <div className={cn(
      "bg-card transition-all duration-300 flex flex-col h-screen",
      isCollapsed ? "w-45" : "w-70"
    )}>
      {/* Header avec Logo */}
      <div className="pt-8 flex items-center justify-center">
        <div className="flex items-center justify-center">
          {!isCollapsed ? (
            <div className="flex items-center space-x-3">
              {/* Logo complet quand la sidebar est déployée */}
              <Image 
                src={`/Logo/${currentTheme === 'light' ? 'White_theme' : 'Dark_theme'}/full-logo.png`} 
                alt="Internet BJ" 
                width={200}
                height={100}
                className="h-25 w-auto max-w-full"
              />
            </div>
          ) : (
            /* Logo compact quand la sidebar est rétractée */
            <div className="flex justify-center space-x-3 w-full">
              <Image 
                src={`/Logo/${currentTheme === 'light' ? 'White_theme' : 'Dark_theme'}/logo.png`} 
                alt="Internet BJ" 
                width={120}
                height={120}
                className="h-30 w-auto max-w-full"
              />
            </div>
          )}
          
          {/* Bouton de collapse */}
          
          {!isCollapsed ? (
            <button
              onClick={onToggleCollapse}
              className="bg-card absolute top-15 left-65   w-8 h-8 rounded-lg  transition-colors duration-200 flex items-center justify-center"
            >
              <ChevronLeft className="w-4 h-4 text-text-secondary transition-transform duration-200" />
            </button>
          ): (<button
            onClick={onToggleCollapse}
            className=" absolute top-15 left-40 bg-card  w-10 h-10 rounded-lg transition-colors duration-200 flex items-center justify-center"
          >
            <ChevronRight className="w-4 h-4 text-text-secondary transition-transform duration-200" />
          </button>)}
        </div>
      </div>

      {/* Navigation principale */}
      <div className="flex-1 pt-6 space-y-2">
        <div className={cn("space-y-1", isCollapsed ? "pl-0" : "pl-5")}>
          {/* Navigation standard avec Analyses intégré */}
          {navigation.map((item, index) => {
            const isActive = item.lucide
              ? new RegExp(`${item.href}(/|$)`).test(pathname)
              : pathname === item.href;
            const LucideIcon = item.lucide;

            return (
              <React.Fragment key={item.name}>
                <I18nLink
                  href={item.href}
                  className={cn(
                    "flex items-center px-4 py-3 rounded-lg transition-all duration-200",
                    fontClasses.navigation.primary,
                    isActive
                      ? "bg-gradient-to-r from-[#1b76ff] to-[#245bc0] text-white shadow-md"
                      : "text-text-primary dark:text-text-on-navigation hover:bg-background",
                    isCollapsed && "justify-center"
                  )}
                  title={isCollapsed ? item.name : undefined}
                >
                  {LucideIcon ? (
                    <LucideIcon className={cn("w-6 h-6", !isCollapsed && "mr-3")} strokeWidth={1.75} aria-hidden />
                  ) : (
                    <CustomIcon
                      name={item.iconName}
                      active={isActive}
                      className={cn("w-6 h-6", !isCollapsed && "mr-3")}
                      size={24}
                    />
                  )}
                  {!isCollapsed && <span>{item.name}</span>}
                </I18nLink>
                
                {/* Insérer le menu Analyses après "Mesures" */}
                {item.href === "/mesures" && (
                  <AnalysesSubmenu isCollapsed={isCollapsed} />
                )}
              </React.Fragment>
            );
          })}
        </div>

       

        {/* Navigation secondaire */}
        <div className={cn("space-y-1", isCollapsed ? "pl-0" : "pl-5")}>
          {secondaryNavigation.map((item) => {
            const isActive = !item.external && pathname.endsWith(item.href);
            const ItemLink = item.external ? Link : I18nLink;

            return (
              <ItemLink
                key={item.name}
                href={item.href}
                className={cn(
                  "flex items-center px-4 py-3 rounded-lg transition-all duration-200",
                  fontClasses.navigation.primary,
                  isActive
                    ? "bg-gradient-to-r from-[#1b76ff] to-[#245bc0] text-white shadow-md"
                    : "text-text-primary dark:text-text-on-navigation hover:bg-background",
                  isCollapsed && "justify-center px-2"
                )}
                {...(item.external && { target: "_blank", rel: "noopener noreferrer" })}
              >
                <CustomIcon 
                  name={item.iconName} 
                  active={isActive}
                  className={cn("w-6 h-6", !isCollapsed && "mr-3")}
                  size={24}
                />
                {!isCollapsed && (
                  <div className="flex items-center justify-between w-full">
                    <span>{item.name}</span>
                    {item.external && (
                      <ExternalLink className="w-4 h-4 text-text-secondary" />
                    )}
                  </div>
                )}
              </ItemLink>
            );
          })}
        </div>
      </div>

      {/* Section authentification */}
      <div className="p-6">
        {isAuthenticated && user ? (
          // Utilisateur connecté
          <div className="space-y-3">
            
            
            {!isCollapsed ? (
              <button 
                onClick={logout}
                className={cn(
                  "flex items-center w-full px-4 py-3 rounded-lg text-text-primary   transition-all duration-200",
                  fontClasses.navigation.secondary
                )}
              >
                <CustomIcon 
                  name="deconnexion" 
                  active={false}
                  className="w-6 h-6 mr-3"
                  size={24}
                />
                <span>{t('logout')}</span>
              </button>
            ) : (
              <div className="flex flex-col items-center space-y-4 pl-6">
                <button 
                  onClick={logout}
                  className="w-10 h-10 rounded-lg bg-red-50 dark:bg-red-900/20 hover:bg-red-100 dark:hover:bg-red-900/40 transition-all duration-200 flex items-center justify-center"
                  title={t('logout')}
                >
                  <LogOut className="w-5 h-5 text-red-600 dark:text-red-400" />
                </button>
                
              </div>
            )}
          </div>
        ) : (
        <></>
        )}
        
      </div>

       {/* Footer */}
       <div className="p-6 text-center">
          {!isCollapsed ? (
            <p className={cn("text-text-secondary", fontClasses.ui.caption)}>
             © 2025 Ce projet est porté par<br />
             le Chapitre Bénin d&apos;Internet Society.
           </p>
          ) : (
            <p className={cn("text-text-secondary", fontClasses.ui.caption)}>
             © 2025<br />
             ISOC BENIN
           </p>
          )}
         </div>
    </div>
    
    {/* Modal d'authentification */}
    <AuthModal
      isOpen={showAuthModal}
      onClose={() => setShowAuthModal(false)}
    />
    </>
  );
}
