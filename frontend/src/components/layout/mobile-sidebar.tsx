'use client';

import { useTranslations } from 'next-intl';
import { Dialog } from '@/components/ui/dialog';
import { Logo } from '@/components/ui/logo';
import { LogoutButton, NavLinks } from './nav-links';

export function MobileSidebar({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const t = useTranslations('navigation');
  return (
    <Dialog open={isOpen} onClose={onClose} label={t('label')} className="m-0 h-dvh max-h-none w-80 max-w-[85vw] rounded-none lg:hidden">
      <div className="min-h-full flex flex-col p-5 gap-6">
        <Logo file="full-logo.png" alt="Internet.bj" width={200} height={100} className="h-20 w-auto self-start object-contain" />
        <div className="flex-1">
          <NavLinks onNavigate={onClose} />
        </div>
        <LogoutButton onDone={onClose} />
        <p className="text-center text-xs text-text-secondary" suppressHydrationWarning>
          {t('footer', { year: String(new Date().getFullYear()) })}
        </p>
      </div>
    </Dialog>
  );
}
