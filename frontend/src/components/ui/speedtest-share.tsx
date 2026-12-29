'use client';

import { useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { CustomIcon } from '@/components/ui/custom-icon';
import { Dialog } from '@/components/ui/dialog';
import { ErrorNotice } from '@/components/ui/notice';
import { ResultTiles } from '@/components/ui/result-tiles';
import { ApiError, requestJson } from '@/lib/api-config';
import { placeLabel } from '@/lib/client-info';
import { shareText, type ShareInput } from '@/lib/share-schema';
import type { SpeedTestResults } from '@/lib/speedtest-net-service';

const NETWORKS = [
  { icon: 'facebook', name: 'Facebook', url: (link: string) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}` },
  { icon: 'x', name: 'X', url: (link: string, text: string) => `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(link)}` },
  { icon: 'whatsapp', name: 'WhatsApp', url: (link: string, text: string) => `https://wa.me/?text=${encodeURIComponent(`${text}\n${link}`)}` },
];

/** Partage d'un résultat : rien n'est publié avant le clic sur « Créer le lien ». */
export function SpeedTestShare({ results, onClose }: { results: SpeedTestResults; onClose: () => void }) {
  const t = useTranslations('share.modal');
  const locale = useLocale();
  const [link, setLink] = useState<string | null>(null);
  const [state, setState] = useState<'idle' | 'busy' | 'error' | 'limited'>('idle');
  const [copied, setCopied] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const { client } = results;

  const create = async () => {
    setState('busy');
    const input: ShareInput = {
      ping: results.ping,
      jitter: results.jitter,
      download: results.download,
      upload: results.upload,
      server: shareText(results.server),
      isp: shareText(client.isp),
      city: shareText(client.city),
      country: client.country,
      timestamp: results.timestamp.toISOString(),
    };
    try {
      const { id } = await requestJson<{ id: string }>('/api/speedtest/share', { method: 'POST', body: JSON.stringify(input) });
      setLink(`${window.location.origin}/${locale}/share/${id}`);
      setState('idle');
    } catch (error) {
      setState(error instanceof ApiError && error.status === 429 ? 'limited' : 'error');
    }
  };

  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // presse-papiers refusé : le lien est sélectionné, prêt à copier à la main
      field.current?.select();
    }
  };

  const text = t('shareText', { download: results.download.toFixed(2), upload: results.upload?.toFixed(2) ?? '–', ping: results.ping });

  return (
    <Dialog open onClose={onClose} label={t('title')} className="max-w-2xl">
      <div className="p-6 sm:p-8 space-y-6">
        <h2 className="text-xl font-semibold text-text-secondary pr-10">{t('title')}</h2>
        <ResultTiles {...results} />
        <p className="text-sm">{[client.isp, placeLabel(client.city, client.country, locale)].filter(Boolean).join(' · ')}</p>

        {link ? (
          <div className="space-y-5">
            <div>
              <label htmlFor="share-link" className="block text-sm mb-2">
                {t('shareableLink')}
              </label>
              <div className="flex gap-2">
                <input ref={field} id="share-link" readOnly value={link} onFocus={(e) => e.target.select()} className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-border bg-background text-text-secondary text-sm" />
                <Button variant="outline" onClick={copy} className="px-3 py-2">
                  {copied ? <Check className="w-4 h-4" aria-hidden /> : <Copy className="w-4 h-4" aria-hidden />}
                  <span aria-live="polite">{t(copied ? 'linkCopied' : 'copyLink')}</span>
                </Button>
              </div>
            </div>
            <ul className="flex justify-center gap-4">
              {NETWORKS.map((n) => (
                <li key={n.name}>
                  <a href={n.url(link, text)} target="_blank" rel="noopener noreferrer" aria-label={t('shareOn', { network: n.name })} className="block rounded-lg">
                    <CustomIcon name={n.icon} size={48} />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm">{t('notice')}</p>
            {(state === 'error' || state === 'limited') && <ErrorNotice>{t(state === 'limited' ? 'tooMany' : 'uploadError')}</ErrorNotice>}
            <Button onClick={create} loading={state === 'busy'} className="w-full">
              {t('createLink')}
            </Button>
          </div>
        )}
      </div>
    </Dialog>
  );
}
