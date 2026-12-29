'use client';

import { useCallback, useState } from 'react';
import dynamic from 'next/dynamic';
import { Globe, MapPin, RotateCcw, Server, Share2, Wifi } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { BrandSpinner } from '@/components/ui/brand-loader';
import { Button } from '@/components/ui/button';
import { ErrorNotice } from '@/components/ui/notice';
import { ResultTiles } from '@/components/ui/result-tiles';
import { SpeedTestShare } from '@/components/ui/speedtest-share';
import { placeLabel } from '@/lib/client-info';
import { placeOf } from '@/lib/measure-client';
import { saveTest } from '@/lib/speed-test-history';
import { useSpeedTestNet, type SpeedTestResults } from '@/lib/speedtest-net-service';
import { syncPendingTests } from '@/lib/speedtest-sync';
import { cn } from '@/lib/utils';

// bibliothèque de cadrans chargée à part : le reste de la page s'affiche sans l'attendre
const SpeedTestDualGauge = dynamic(() => import('./speedtest-dual-gauge').then((m) => m.SpeedTestDualGauge), {
  ssr: false,
  loading: () => (
    <div className="h-64 flex items-center justify-center">
      <BrandSpinner size="md" />
    </div>
  ),
});

const STEPS = ['ping', 'download', 'upload'] as const;

export function SpeedTestInterface() {
  const t = useTranslations('measures.speedTest');
  const tCommon = useTranslations('common');
  const locale = useLocale();
  const [sharing, setSharing] = useState(false);

  // le lieu est figé maintenant : la personne peut le changer avant l'envoi
  const keep = useCallback((r: SpeedTestResults) => {
    saveTest(r, placeOf(r.client));
    void syncPendingTests();
  }, []);
  const { isRunning, progress, results, error, currentSpeed, start, reset } = useSpeedTestNet(keep);
  const { phase } = progress;
  // dernier débit descendant affiché, gardé pendant l'envoi
  const [lastDownload, setLastDownload] = useState(0);
  if (phase === 'download' && currentSpeed > 0 && currentSpeed !== lastDownload) setLastDownload(currentSpeed);
  if (phase === 'idle' && lastDownload) setLastDownload(0);

  return (
    <section className="w-full rounded-3xl p-5 sm:p-8 shadow-card bg-card space-y-6" aria-labelledby="speedtest-title">
      <div className="flex justify-between items-center gap-3">
        <h2 id="speedtest-title" className="flex items-center gap-3 text-xl sm:text-2xl font-semibold text-text-secondary">
          <Wifi className="h-7 w-7 text-primary" aria-hidden />
          {t('interfaceTitle')}
        </h2>
        {results && (
          <div className="flex gap-2">
            <button type="button" onClick={() => setSharing(true)} aria-label={t('shareResults')} title={t('shareResults')} className="p-2.5 rounded-full bg-primary hover:bg-primary-dark text-white cursor-pointer">
              <Share2 className="h-5 w-5" aria-hidden />
            </button>
            <button type="button" onClick={reset} aria-label={t('reset')} title={t('reset')} className="p-2.5 rounded-full bg-background text-text-secondary cursor-pointer">
              <RotateCcw className="h-5 w-5" aria-hidden />
            </button>
          </div>
        )}
      </div>

      <ResultTiles
        ping={progress.ping}
        jitter={progress.jitter}
        download={results?.download ?? (lastDownload || undefined)}
        upload={results ? results.upload : phase === 'upload' && currentSpeed > 0 ? currentSpeed : undefined}
      />

      {results ? (
        <ul className="flex flex-wrap justify-center gap-x-8 gap-y-3 text-sm">
          <Info icon={Server}>{results.server}</Info>
          <Info icon={Globe} detail={results.client.ip}>
            {results.client.isp || tCommon('unknown')}
          </Info>
          <Info icon={MapPin}>{placeLabel(results.client.city, results.client.country, locale) || tCommon('unknown')}</Info>
        </ul>
      ) : (
        <SpeedTestDualGauge phase={phase} speed={currentSpeed} download={lastDownload} />
      )}
      {results?.upload === null && <p className="text-center text-sm">{t('uploadFailed')}</p>}

      {isRunning && (
        <div>
          <div className="flex justify-between mb-2 text-xs uppercase tracking-wide">
            {STEPS.map((s) => (
              <span key={s} className={cn(phase === s && 'font-semibold text-text-secondary')}>
                {t(s)}
              </span>
            ))}
          </div>
          <div className="h-2 rounded-full bg-background overflow-hidden" role="progressbar" aria-label={t('progress')} aria-valuenow={Math.round(progress.progress)} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-gradient-to-r from-green-500 via-blue-500 to-orange-500 transition-[width] duration-300" style={{ width: `${progress.progress}%` }} />
          </div>
        </div>
      )}

      {error ? (
        <ErrorNotice>{t(`messages.${error}`)}</ErrorNotice>
      ) : (
        <p role="status" className="text-center text-lg">
          {t(`messages.${phase}`)}
        </p>
      )}

      <div className="flex flex-col items-center gap-3">
        <Button onClick={isRunning ? reset : start} className={cn('w-full max-w-xs py-4 text-lg rounded-2xl', isRunning && 'bg-red-700 hover:bg-red-800')}>
          {t(isRunning ? 'stopButton' : results ? 'againButton' : 'startButton')}
        </Button>
        {!isRunning && <p className="text-xs text-center">{t('dataUse')}</p>}
      </div>

      {results && sharing && <SpeedTestShare results={results} onClose={() => setSharing(false)} />}
    </section>
  );
}

function Info({ icon: Icon, detail, children }: { icon: typeof Server; detail?: string; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-2">
      <Icon className="h-4 w-4 shrink-0" aria-hidden />
      <span>
        <span className="block font-semibold text-text-secondary">{children}</span>
        {detail && <span className="block text-xs font-mono">{detail}</span>}
      </span>
    </li>
  );
}
