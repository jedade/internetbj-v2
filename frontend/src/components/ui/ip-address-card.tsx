"use client";

import React from "react";
import { Globe, Copy, Check, MapPin, Building2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTranslations } from 'next-intl';
import { BrandSpinner } from "@/components/ui/brand-loader";

interface IPAddressCardProps {
  ipv4Address: string;
  className?: string;
  loading?: boolean;
  location?: string;
  isp?: string;
}

export function IPAddressCard({ ipv4Address, className, loading = false, location, isp }: IPAddressCardProps) {
  const [copied, setCopied] = React.useState(false);
  const t = useTranslations('dashboard.ipAddresses');
  const tCommon = useTranslations('common');

  const copyToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(ipv4Address);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy IP address:', err);
    }
  };

  return (
    <div className={cn(
      "bg-card rounded-xl p-6 shadow-card",
      className
    )}>
      <div className="space-y-4">
        {/* En-tête principal */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between space-y-4 sm:space-y-0">
          <div className="flex items-center space-x-3">
            <Globe className="w-5 h-5 text-primary" />
            <h3 className="text-base sm:text-lg font-normal text-text-primary">
              {t('yourIpv4')}
            </h3>
          </div>
          
          <div className="flex items-center justify-between sm:justify-end space-x-4">
            <div className="flex items-center space-x-2">
              {loading ? (
                <BrandSpinner size="xs" />
              ) : null}
              <div className="text-xl sm:text-2xl font-semibold text-text-secondary">
                {ipv4Address}
              </div>
            </div>
            
            <button
              onClick={copyToClipboard}
              disabled={loading || ipv4Address === tCommon('loading')}
              className="w-8 h-8 rounded-lg bg-background/50 hover:bg-background/70 transition-colors duration-200 flex items-center justify-center flex-shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
              title={t('copyIp')}
            >
              {copied ? (
                <Check className="w-4 h-4 text-primary" />
              ) : (
                <Copy className="w-4 h-4 text-text-secondary dark:text-gray-400" />
              )}
            </button>
          </div>
        </div>

        
      </div>
    </div>
  );
}
