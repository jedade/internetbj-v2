import Image from 'next/image';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Logo } from '@/components/ui/logo';

const PARTNERS = [
  { file: 'Logo-Internet-Society.png', name: 'internetSociety' },
  { file: 'Internet-Society-Foundation-Logo.png', name: 'internetSocietyFoundation' },
  { file: 'AFRINIC-logo.svg.png', name: 'afrinic' },
  { file: 'ican.png', name: 'icann' },
];

export default async function AProposPage({ params }: { params: Promise<{ locale: string }> }) {
  setRequestLocale((await params).locale);
  const t = await getTranslations('about');
  return (
    <div className="space-y-4">
      <Image src="/banniere.png" alt="" width={1200} height={240} priority className="w-full h-40 sm:h-60 object-cover rounded-xl" />

      <div className="bg-card rounded-xl p-6 sm:p-8 shadow-card space-y-6 leading-relaxed">
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-6">
          <p className="text-lg">
            <strong>{t('description.introBold')}</strong> {t('description.intro')}
          </p>
          <Logo file="chapitre-logo.png" alt="Internet Society Bénin" width={240} height={240} className="w-44 sm:w-60 h-auto shrink-0" />
        </div>
        <p>{t('description.goal')}</p>
        <p>{t('description.help')}</p>
        <p>{t('description.parts')}</p>
        <p>
          {t('description.dataVentilation')} {t('description.measurements')}
        </p>
      </div>

      <div className="bg-card rounded-xl p-6 sm:p-8 shadow-card">
        <h2 className="text-2xl font-bold text-text-secondary mb-8 text-center">{t('partners.title')}</h2>
        <ul className="grid grid-cols-2 md:grid-cols-4 gap-8 items-center justify-items-center">
          {PARTNERS.map((p) => (
            <li key={p.file}>
              <Logo file={p.file} alt={t(`partners.${p.name}`)} width={240} height={240} className="h-24 sm:h-30 w-auto max-w-full object-contain" />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
