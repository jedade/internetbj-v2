import { ImageResponse } from 'next/og';
import { getTranslations } from 'next-intl/server';
import { getShare } from '@/server/share-store';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const alt = 'Internet.bj';

/** Vignette affichée par les réseaux sociaux. Sans opérateur ni ville : ces images restent en cache chez eux. */
export default async function Image({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  const t = await getTranslations({ locale, namespace: 'measures.speedTest' });
  const share = await getShare(id).catch(() => null);
  const tiles =
    share && typeof share === 'object'
      ? [
          [t('download'), share.download.toFixed(1), 'Mbit/s'],
          [t('upload'), share.upload?.toFixed(1) ?? '–', 'Mbit/s'],
          [t('ping'), String(Math.round(share.ping)), 'ms'],
        ]
      : [];
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 60,
          color: 'white',
          background: 'linear-gradient(135deg, #1b76ff, #245bc0)',
        }}
      >
        <div style={{ fontSize: 76, display: 'flex' }}>Internet.bj</div>
        <div style={{ display: 'flex', gap: 90 }}>
          {tiles.map(([label, value, unit]) => (
            <div key={label} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <div style={{ fontSize: 34 }}>{label}</div>
              <div style={{ fontSize: 96 }}>{value}</div>
              <div style={{ fontSize: 34 }}>{unit}</div>
            </div>
          ))}
        </div>
      </div>
    ),
    size,
  );
}
