'use client';

import { useEffect, useRef, useState } from 'react';
import { embedDashboard } from '@superset-ui/embedded-sdk';
import { useTranslations } from 'next-intl';
import { InlineLoader } from '@/components/ui/brand-loader';
import { ErrorNotice } from '@/components/ui/notice';
import { getSupersetGuestToken } from '@/lib/session';

const SUPERSET_URL = process.env.NEXT_PUBLIC_SUPERSET_URL?.replace(/\/+$/, '');

/** Tableau de bord Superset. Le jeton invité vient de notre API, qui le réserve aux comptes connectés. */
export function SupersetEmbed({ dashboardId, title }: { dashboardId: string; title: string }) {
  const t = useTranslations('superset');
  const [attempt, setAttempt] = useState(0);
  if (!SUPERSET_URL) return <ErrorNotice className="m-4">{t('notConfigured')}</ErrorNotice>;
  return <Embed key={`${dashboardId}:${attempt}`} url={SUPERSET_URL} dashboardId={dashboardId} title={title} onRetry={() => setAttempt((n) => n + 1)} />;
}

function Embed({ url, dashboardId, title, onRetry }: { url: string; dashboardId: string; title: string; onRetry: () => void }) {
  const t = useTranslations('superset');
  const mount = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    if (!mount.current) return;
    let alive = true;
    let unmount: (() => void) | undefined;
    // cadre propre à cet essai : un essai abandonné ne touche pas au suivant
    const mountPoint = document.createElement('div');
    mountPoint.className = 'w-full h-full [&>iframe]:w-full [&>iframe]:h-full [&>iframe]:border-0';
    mount.current.appendChild(mountPoint);

    embedDashboard({
      id: dashboardId,
      supersetDomain: url,
      mountPoint,
      fetchGuestToken: () => getSupersetGuestToken(dashboardId),
      iframeTitle: title,
      // Superset compare l'origine reçue à sa liste de domaines autorisés
      referrerPolicy: 'strict-origin-when-cross-origin',
      dashboardUiConfig: { hideTab: true, hideChartControls: true, filters: { expanded: true, visible: true } },
    })
      .then((dashboard) => {
        if (!alive) return dashboard.unmount();
        unmount = dashboard.unmount;
        setState('ready');
      })
      .catch(() => alive && setState('error'));

    return () => {
      alive = false;
      unmount?.();
      mountPoint.remove();
    };
  }, [dashboardId, title, url]);

  return (
    <div className="relative h-[800px]">
      <div ref={mount} className="w-full h-full" hidden={state === 'error'} />
      {state === 'loading' && (
        <div className="absolute inset-0 bg-card">
          <InlineLoader label={t('loading')} height={800} />
        </div>
      )}
      {state === 'error' && (
        <ErrorNotice className="m-4" onRetry={onRetry}>
          {t('loadError')}
        </ErrorNotice>
      )}
    </div>
  );
}
