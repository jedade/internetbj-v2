'use client';

import { Trash2 } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { placeLabel } from '@/lib/client-info';
import { clearHistory, deleteTest, statistics, useSpeedTestHistory } from '@/lib/speed-test-history';

const SHOWN = 10;

/** Statistiques et derniers tests de débit de ce navigateur. */
export function SpeedHistory() {
  const history = useSpeedTestHistory();
  const t = useTranslations('measures.history');
  const tStats = useTranslations('measures.statistics');
  const locale = useLocale();
  const format = useFormatter();
  const stats = statistics(history);
  const withUnit = (v: number | null, unit: string) => (v === null ? '–' : `${format.number(v, { maximumFractionDigits: 1 })} ${unit}`);
  const tiles = [
    [tStats('averagePing'), withUnit(stats.averagePing, 'ms')],
    [tStats('averageDownload'), withUnit(stats.averageDownload, 'Mbit/s')],
    [tStats('totalTests'), String(stats.totalTests)],
    [tStats('bestDownload'), withUnit(stats.bestDownload, 'Mbit/s')],
    [tStats('bestPing'), withUnit(stats.bestPing, 'ms')],
  ];
  const headers = ['dateTime', 'ping', 'download', 'upload', 'location', 'operator', 'sending'] as const;

  return (
    <>
      <dl className="grid grid-cols-2 md:grid-cols-5 gap-4 bg-card rounded-xl p-6 shadow-card">
        {tiles.map(([label, value]) => (
          <div key={label} className="flex flex-col-reverse text-center">
            <dt className="text-sm">{label}</dt>
            <dd className="text-xl font-bold text-text-secondary tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      <section className="space-y-4" aria-labelledby="history-title">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <h2 id="history-title" className="text-xl font-semibold text-text-secondary">
            {t('title')}
          </h2>
          {history.length > 0 && (
            <button
              type="button"
              onClick={() => window.confirm(t('clearHistoryConfirm')) && clearHistory()}
              className="inline-flex items-center gap-2 px-3 py-2 text-sm text-error hover:bg-error/10 rounded-lg cursor-pointer"
            >
              <Trash2 className="h-4 w-4" aria-hidden />
              {t('clearHistory')}
            </button>
          )}
        </div>
        <div className="bg-card rounded-xl p-4 sm:p-6 shadow-card">
          {history.length === 0 ? (
            <div className="text-center py-8 space-y-2">
              <p>{t('noTests')}</p>
              <p className="text-sm text-text-secondary">{t('startFirstTest')}</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border-light text-left text-text-secondary">
                    {headers.map((h) => (
                      <th key={h} scope="col" className="py-3 px-3 font-medium whitespace-nowrap">
                        {t(`tableHeaders.${h}`)}
                      </th>
                    ))}
                    <th scope="col">
                      <span className="sr-only">{t('tableHeaders.actions')}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {history.slice(0, SHOWN).map((x) => (
                    <tr key={x.id} className="border-b last:border-0 border-border-light">
                      <td className="py-3 px-3 whitespace-nowrap">{format.dateTime(x.timestamp, { dateStyle: 'short', timeStyle: 'short' })}</td>
                      <td className="py-3 px-3 whitespace-nowrap tabular-nums">{x.ping} ms</td>
                      <td className="py-3 px-3 whitespace-nowrap tabular-nums">{x.download.toFixed(2)} Mbit/s</td>
                      <td className="py-3 px-3 whitespace-nowrap tabular-nums">{x.upload === null ? '–' : `${x.upload.toFixed(2)} Mbit/s`}</td>
                      <td className="py-3 px-3">
                        {placeLabel(x.networkInfo.city, x.networkInfo.country, locale) || '–'}
                        <span className="block text-xs">{x.networkInfo.ip}</span>
                      </td>
                      <td className="py-3 px-3">{x.networkInfo.isp || '–'}</td>
                      <td className="py-3 px-3 whitespace-nowrap">{t(`sync.${x.sync}`)}</td>
                      <td className="py-3 pl-3">
                        <button
                          type="button"
                          onClick={() => window.confirm(t('deleteTestConfirm')) && deleteTest(x.id)}
                          aria-label={t('deleteTest')}
                          className="p-1.5 text-error hover:bg-error/10 rounded cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {history.length > SHOWN && <p className="mt-4 text-center text-sm">{t('showingRecent', { count: history.length })}</p>}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
