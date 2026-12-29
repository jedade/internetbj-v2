import { useTranslations } from 'next-intl';

interface ResultTilesProps {
  ping?: number;
  jitter?: number;
  download?: number;
  upload?: number | null;
}

/** Les quatre chiffres d'un test de débit ; « – » tant qu'un chiffre n'est pas connu. */
export function ResultTiles({ ping, jitter, download, upload }: ResultTilesProps) {
  const t = useTranslations('measures.speedTest');
  const tiles = [
    { label: t('ping'), value: ping?.toFixed(0), unit: 'ms', color: 'text-green-700 dark:text-green-400' },
    { label: t('jitter'), value: jitter?.toFixed(1), unit: 'ms', color: 'text-text-secondary' },
    { label: t('download'), value: download?.toFixed(2), unit: 'Mbit/s', color: 'text-blue-600 dark:text-blue-400' },
    { label: t('upload'), value: upload?.toFixed(2), unit: 'Mbit/s', color: 'text-orange-700 dark:text-orange-400' },
  ];
  return (
    <dl className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
      {tiles.map((x) => (
        <div key={x.label} className="flex flex-col-reverse text-center p-3 rounded-lg bg-background">
          <dd>
            <span className={`block text-2xl font-bold tabular-nums ${x.color}`}>{x.value ?? '–'}</span>
            <span className="text-xs">{x.unit}</span>
          </dd>
          <dt className="text-xs uppercase tracking-wide mb-1">{x.label}</dt>
        </div>
      ))}
    </dl>
  );
}
