"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Map as MapIcon,
  History,
  FileText,
  LogOut,
  X,
  ExternalLink 
} from "lucide-react";
import { cn } from "@/lib/utils";
import { CustomIcon } from "@/components/ui/custom-icon";
import { useTheme } from "next-themes";
import { AnalysesSubmenu } from "../ui/analyses-submenu";
import { fontClasses } from "@/lib/fonts";
import { useTranslations } from 'next-intl';
import { Link as I18nLink } from '@/i18n/routing';

interface MobileSidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

export function MobileSidebar({ isOpen, onClose }: MobileSidebarProps) {
  const pathname = usePathname();
  const { theme } = useTheme();
  const [mounted, setMounted] = useState(false);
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
      icon: History,
      external: false,
    },
    {
      name: t('documentation'),
      href: "/documentation",
      icon: FileText,
      external: false,
    },
  ];

  useEffect(() => {
    setMounted(true);
  }, []);

  const currentTheme = mounted ? theme : 'light';

  if (!isOpen) return null;

  return (
    <>
      {/* Overlay */}
      <div 
        className="fixed inset-0 bg-transparent bg-opacity-50 z-40 lg:hidden"
        onClick={onClose}
      />
      
      {/* Sidebar */}
      <div className={cn(
        "fixed left-0 top-0 h-full w-80 bg-background z-50 lg:hidden transform transition-transform duration-300 ease-in-out flex flex-col shadow-sidebar",
        isOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        {/* Header avec Logo et bouton fermer */}
        <div className="p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              {/* Logo complet pour mobile sidebar */}
              <Image 
                src={`/Logo/${currentTheme === 'light' ? 'White_theme' : 'Dark_theme'}/full-logo.png`} 
                alt="Internet Society Bénin" 
                width={200}
                height={100}
                className="h-25 w-auto max-w-full"
              />
            </div>
            
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-lg bg-border-muted/20 hover:bg-border-muted/40 transition-colors duration-200 flex items-center justify-center"
            >
              <X className="w-5 h-5 text-text-secondary" />
            </button>
          </div>
        </div>

        {/* Navigation principale */}
        <div className="flex-1 p-6 space-y-2 overflow-y-auto">
          <div className="space-y-1">
            {navigation.map((item) => {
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
                  )}
                >
                  {LucideIcon ? (
                    <LucideIcon className="w-6 h-6 mr-3" strokeWidth={1.75} aria-hidden />
                  ) : (
                    <CustomIcon
                      name={item.iconName}
                      active={isActive}
                      className={cn("w-6 h-6 mr-3")}
                      size={24}
                    />
                  )}
                  <span>{item.name}</span>
                </I18nLink>
                
                {/* Insérer le menu Analyses après "Mesures" */}
                {item.href === "/mesures" && (
                  <AnalysesSubmenu isCollapsed={false} />
                )}
              </React.Fragment>
            );
            })}
          </div>

          {/* Séparateur */}
          <div className="py-4">
            <div className="h-px bg-border-muted/20 my-4" />
          </div>

          {/* Navigation secondaire */}
          <div className="space-y-1">
            {secondaryNavigation.map((item) => {
              const Icon = item.icon;
              const ItemLink = item.external ? Link : I18nLink;

              return (
                <ItemLink
                  key={item.name}
                  href={item.href}
                  onClick={onClose}
                  className="flex items-center px-4 py-3 rounded-lg text-base font-semibold text-text-primary dark:text-dark-text hover:bg-background/50 dark:hover:bg-dark-background/50 transition-all duration-200"
                  {...(item.external && { target: "_blank", rel: "noopener noreferrer" })}
                >
                  <Icon className="w-6 h-6 mr-3" />
                  <div className="flex items-center justify-between w-full">
                    <span>{item.name}</span>
                    {item.external && (
                      <ExternalLink className="w-4 h-4 text-text-secondary" />
                    )}
                  </div>
                </ItemLink>
              );
            })}
          </div>
        </div>

        {/* Section déconnexion */}
        <div className="p-6">
          <button 
            onClick={onClose}
            className="flex items-center w-full px-4 py-3 rounded-lg text-base font-semibold text-text-primary dark:text-dark-text hover:bg-background/50 dark:hover:bg-dark-background/50 transition-all duration-200"
          >
            <LogOut className="w-6 h-6 mr-3" />
            <span>{t('logout')}</span>
          </button>
        </div>
      </div>
    </>
  );
}
