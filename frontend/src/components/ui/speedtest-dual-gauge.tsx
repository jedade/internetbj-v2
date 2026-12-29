'use client';

import { memo } from 'react';
import ReactSpeedometer, { CustomSegmentLabelPosition, Transition } from 'react-d3-speedometer';
import { ArrowDownIcon, ArrowUpIcon } from '@heroicons/react/24/solid';
import { useTranslations } from 'next-intl';
import { useDark } from '@/hooks/use-theme-dark';

const SEGMENTS = 10;
const COLORS = {
  download: { light: '#0088cc', dark: '#0099ff' },
  upload: { light: '#e55a00', dark: '#ff6600' },
};

interface GaugeProps {
  kind: keyof typeof COLORS;
  speed: number;
  active: boolean;
}

/** Demi-cadran d'un sens. L'échelle passe à 1000 Mbit/s quand la fibre dépasse 200. */
const Gauge = memo(function Gauge({ kind, speed, active }: GaugeProps) {
  const t = useTranslations('measures.speedTest');
  const dark = useDark();
  const max = speed > 200 ? 1000 : 200;
  const color = COLORS[kind][dark ? 'dark' : 'light'];
  const Icon = kind === 'download' ? ArrowDownIcon : ArrowUpIcon;
  return (
    <div className="flex flex-col items-center">
      <p className="flex items-center gap-2 mb-2 text-sm font-semibold uppercase tracking-wide">
        <Icon className="w-5 h-5" style={{ color }} aria-hidden />
        {t(kind)}
      </p>
      <div className="relative" aria-hidden>
        <ReactSpeedometer
          key={`${dark}-${max}`}
          value={Math.min(speed, max)}
          minValue={0}
          maxValue={max}
          segments={SEGMENTS}
          segmentColors={Array.from({ length: SEGMENTS }, (_, i) => (speed > 0 && (i / SEGMENTS) * max <= speed ? color : dark ? '#2a2a2a' : '#e0e0e0'))}
          customSegmentLabels={Array.from({ length: SEGMENTS }, (_, i) => ({
            text: i % 2 ? '' : String(Math.round(((i + 0.5) / SEGMENTS) * max)),
            position: CustomSegmentLabelPosition.Outside,
            color: dark ? '#ffffff' : '#333333',
            fontSize: '11px',
          }))}
          needleColor={dark ? '#cbd5e0' : '#a0aec0'}
          needleHeightRatio={0.7}
          needleTransition={Transition.easeQuadInOut}
          needleTransitionDuration={150}
          ringWidth={25}
          width={280}
          height={180}
          paddingHorizontal={10}
          paddingVertical={10}
          currentValueText=""
          valueTextFontSize="0px"
          forceRender
        />
      </div>
      <p className="-mt-2 text-center">
        <span className="block text-4xl font-bold tabular-nums" style={{ color }}>
          {speed.toFixed(2)}
        </span>
        <span className="text-sm">Mbit/s</span>
      </p>
      <p className="mt-2 h-6 text-xs">{active ? t('phases.testInProgress') : ''}</p>
    </div>
  );
});

export function SpeedTestDualGauge({ phase, speed, download }: { phase: string; speed: number; download: number }) {
  return (
    <div className="flex flex-col md:flex-row gap-6 md:gap-8 justify-center items-center">
      <Gauge kind="download" speed={phase === 'download' ? speed : download} active={phase === 'download'} />
      <Gauge kind="upload" speed={phase === 'upload' ? speed : 0} active={phase === 'upload'} />
    </div>
  );
}
