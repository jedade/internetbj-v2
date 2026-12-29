'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { CommuneMap } from '@/components/measures/commune-map';
import { LocationPicker } from '@/components/measures/location-picker';
import { MeasureTypes, type MeasureTypeKey } from '@/components/measures/measure-types';
import { NetworkTest } from '@/components/measures/network-test';
import { SpeedHistory } from '@/components/measures/speed-history';
import { SpeedTestInterface } from '@/components/ui/speedtest-interface';
import { useMeasureLocation } from '@/hooks/use-measure-location';
import { syncPendingTests } from '@/lib/speedtest-sync';

export default function MesuresPage() {
  const [current, setCurrent] = useState<MeasureTypeKey>('speed');
  const { chooseCommune } = useMeasureLocation();
  const t = useTranslations('measures');

  // tests restés en attente (coupure pendant l'envoi)
  useEffect(() => void syncPendingTests(), []);

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      <MeasureTypes current={current} onSelect={setCurrent} />
      {/* où la mesure est faite : position précise ou commune */}
      <LocationPicker />
      <p className="text-sm">{t('publicNotice')}</p>
      {current === 'speed' && (
        <>
          <SpeedTestInterface />
          <SpeedHistory />
        </>
      )}
      {(current === 'ipv6' || current === 'rpki' || current === 'dns') && <NetworkTest key={current} kind={current} />}
      {/* « faire un test ici » fixe la commune et remonte au test */}
      <CommuneMap
        onTestHere={(c) => {
          chooseCommune({ code: c.code, name: c.name, department: c.department });
          document.getElementById('contenu')?.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />
    </div>
  );
}
