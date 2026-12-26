/**
 * Jauge Speedtest.net avec deux cadrans séparés
 * Download et Upload avec rotation limitée à 180 degrés
 */

import React, { useState, useEffect, useRef } from 'react';
import ReactSpeedometer, { CustomSegmentLabel, Transition, CustomSegmentLabelPosition } from 'react-d3-speedometer';
import { motion, AnimatePresence } from 'framer-motion';
import { useTheme } from 'next-themes';
import { ArrowDownIcon, ArrowUpIcon } from '@heroicons/react/24/solid';
import { useTranslations } from 'next-intl';

interface DualGaugeProps {
  downloadSpeed: number;
  uploadSpeed: number;
  maxSpeed?: number;
  isActive: boolean;
  phase: 'idle' | 'server-selection' | 'ping' | 'download' | 'upload' | 'complete' | 'error';
  className?: string;
}

/**
 * Composant de jauge double (Download + Upload)
 * Rotation limitée à 180 degrés au lieu de 360
 */
export const SpeedTestDualGauge: React.FC<DualGaugeProps> = ({
  downloadSpeed,
  uploadSpeed,
  maxSpeed = 200,
  isActive,
  phase,
  className = ''
}) => {
  const { theme } = useTheme();
  const tPhases = useTranslations('measures.speedTest.phases');
  const [mounted, setMounted] = useState(false);
  const [animatedDownload, setAnimatedDownload] = useState(0);
  const [animatedUpload, setAnimatedUpload] = useState(0);
  const downloadFrameRef = useRef<number>(0);
  const uploadFrameRef = useRef<number>(0);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Animation fluide pour le download
  useEffect(() => {
    if (!isActive && phase === 'idle') {
      setAnimatedDownload(0);
      return;
    }

    const animate = () => {
      setAnimatedDownload(prev => {
        const diff = downloadSpeed - prev;
        const step = diff * 0.15;
        return Math.abs(step) < 0.1 ? downloadSpeed : prev + step;
      });

      if (isActive && phase === 'download') {
        downloadFrameRef.current = requestAnimationFrame(animate);
      }
    };

    if (isActive && phase === 'download') {
      downloadFrameRef.current = requestAnimationFrame(animate);
    }

    return () => {
      if (downloadFrameRef.current) {
        cancelAnimationFrame(downloadFrameRef.current);
      }
    };
  }, [downloadSpeed, isActive, phase]);

  // Animation fluide pour l'upload
  useEffect(() => {
    if (!isActive && phase === 'idle') {
      setAnimatedUpload(0);
      return;
    }

    const animate = () => {
      setAnimatedUpload(prev => {
        const diff = uploadSpeed - prev;
        const step = diff * 0.15;
        return Math.abs(step) < 0.1 ? uploadSpeed : prev + step;
      });

      if (isActive && phase === 'upload') {
        uploadFrameRef.current = requestAnimationFrame(animate);
      }
    };

    if (isActive && phase === 'upload') {
      uploadFrameRef.current = requestAnimationFrame(animate);
    }

    return () => {
      if (uploadFrameRef.current) {
        cancelAnimationFrame(uploadFrameRef.current);
      }
    };
  }, [uploadSpeed, isActive, phase]);

  const isDark = theme === 'dark';

  // Couleurs des segments pour un demi-cercle (180°)
  const getSegmentColors = (speed: number, type: 'download' | 'upload'): string[] => {
    const segments = 10; // Segments pour un demi-cercle
    const colors: string[] = [];
    
    const activeColor = type === 'download' 
      ? (isDark ? '#0099ff' : '#0088cc') // Bleu pour download
      : (isDark ? '#ff6600' : '#e55a00'); // Orange pour upload
    
    const inactiveColor = isDark ? '#2a2a2a' : '#e0e0e0';
    
    for (let i = 0; i < segments; i++) {
      const segmentValue = (i / segments) * maxSpeed;
      colors.push(segmentValue <= speed ? activeColor : inactiveColor);
    }
    
    return colors;
  };

  // Labels pour un demi-cercle
  const getSegmentLabels = () => {
    const labels: CustomSegmentLabel[] = [];
    const labelCount = 10;
    
    for (let i = 0; i < labelCount; i++) {
      const value = (i / (labelCount - 1)) * maxSpeed;
      if (i % 2 === 0) {
        labels.push({
          text: Math.round(value).toString(),
          position: CustomSegmentLabelPosition.Outside,
          color: isDark ? '#ffffff' : '#333333',
          fontSize: '11px'
        });
      } else {
        labels.push({
          text: '',
          position: CustomSegmentLabelPosition.Outside,
          color: isDark ? '#ffffff' : '#333333'
        });
      }
    }
    
    return labels;
  };

  if (!mounted) {
    return (
      <div className={`flex gap-8 justify-center items-center ${className}`}>
        <div className="w-64 h-40 bg-gray-100 dark:bg-gray-800 rounded-lg animate-pulse"></div>
        <div className="w-64 h-40 bg-gray-100 dark:bg-gray-800 rounded-lg animate-pulse"></div>
      </div>
    );
  }

  return (
    <div className={`flex flex-col md:flex-row gap-8 justify-center items-center ${className}`}>
      {/* Jauge Download */}
      <div className="relative flex flex-col items-center">
        {/* Titre Download */}
        <div className="flex items-center gap-2 mb-2">
          <ArrowDownIcon className="w-5 h-5 text-blue-500" />
          <span className={`text-sm font-semibold uppercase tracking-wide ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>
            Téléchargement
          </span>
        </div>

        {/* Jauge Download */}
        <div className="relative">
          <ReactSpeedometer
            value={animatedDownload}
            minValue={0}
            maxValue={maxSpeed}
            segments={10}
            segmentColors={getSegmentColors(animatedDownload, 'download')}
            customSegmentLabels={getSegmentLabels()}
            needleColor={isDark ? '#cbd5e0' : '#a0aec0'}
            needleHeightRatio={0.7}
            ringWidth={25}
            width={280}
            height={180}
            valueTextFontSize="0px"
            currentValueText=""
            // Configuration pour 180 degrés (demi-cercle)
            startColor={isDark ? '#0099ff' : '#0088cc'}
            endColor={isDark ? '#0099ff' : '#0088cc'}
            fluidWidth={false}
            paddingHorizontal={10}
            paddingVertical={10}
            forceRender={true}
            needleTransitionDuration={100}
            needleTransition={Transition.easeQuadInOut}
            maxSegmentLabels={5}
          />
          
          {/* Valeur numérique au centre */}
          <div className="absolute inset-0 flex items-end justify-center pb-4">
            <div className="text-center">
              <motion.div 
                className={`text-4xl font-bold ${isDark ? 'text-blue-400' : 'text-blue-600'}`}
                key={animatedDownload}
                initial={{ scale: 1 }}
                animate={{ scale: [1, 1.05, 1] }}
                transition={{ duration: 0.2 }}
              >
                {animatedDownload.toFixed(2)}
              </motion.div>
              <div className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
                Mbps
              </div>
            </div>
          </div>
        </div>

        {/* Indicateur de phase */}
        {phase === 'download' && isActive && (
          <motion.div 
            className="mt-2 px-3 py-1 bg-blue-500 text-white text-xs rounded-full"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
          >
            Test en cours...
          </motion.div>
        )}
      </div>

      {/* Jauge Upload */}
      <div className="relative flex flex-col items-center">
        {/* Titre Upload */}
        <div className="flex items-center gap-2 mb-2">
          <ArrowUpIcon className="w-5 h-5 text-orange-500" />
          <span className={`text-sm font-semibold uppercase tracking-wide ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>
            Téléversement
          </span>
        </div>

        {/* Jauge Upload */}
        <div className="relative">
          <ReactSpeedometer
            value={animatedUpload}
            minValue={0}
            maxValue={maxSpeed}
            segments={10}
            segmentColors={getSegmentColors(animatedUpload, 'upload')}
            customSegmentLabels={getSegmentLabels()}
            needleColor={isDark ? '#cbd5e0' : '#a0aec0'}
            needleHeightRatio={0.7}
            ringWidth={25}
            width={280}
            height={180}
            valueTextFontSize="0px"
            currentValueText=""
            // Configuration pour 180 degrés (demi-cercle)
            startColor={isDark ? '#ff6600' : '#e55a00'}
            endColor={isDark ? '#ff6600' : '#e55a00'}
            fluidWidth={false}
            paddingHorizontal={10}
            paddingVertical={10}
            forceRender={true}
            needleTransitionDuration={100}
            needleTransition={Transition.easeQuadInOut}
            maxSegmentLabels={5}
          />
          
          {/* Valeur numérique au centre */}
          <div className="absolute inset-0 flex items-end justify-center pb-4">
            <div className="text-center">
              <motion.div 
                className={`text-4xl font-bold ${isDark ? 'text-orange-400' : 'text-orange-600'}`}
                key={animatedUpload}
                initial={{ scale: 1 }}
                animate={{ scale: [1, 1.05, 1] }}
                transition={{ duration: 0.2 }}
              >
                {animatedUpload.toFixed(2)}
              </motion.div>
              <div className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
                Mbps
              </div>
            </div>
          </div>
        </div>

        {/* Indicateur de phase */}
        {phase === 'upload' && isActive && (
          <motion.div 
            className="mt-2 px-3 py-1 bg-orange-500 text-white text-xs rounded-full"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
          >
            {tPhases('testInProgress')}
          </motion.div>
        )}
      </div>
    </div>
  );
};

/**
 * Indicateurs compacts pour les deux jauges
 */
interface DualIndicatorsProps {
  ping: number;
  jitter: number;
  downloadSpeed: number;
  uploadSpeed: number;
  serverName?: string;
  serverLocation?: string;
  phase: 'idle' | 'server-selection' | 'ping' | 'download' | 'upload' | 'complete' | 'error';
}

export const SpeedTestDualIndicators: React.FC<DualIndicatorsProps> = ({
  ping,
  jitter,
  downloadSpeed,
  uploadSpeed,
  serverName,
  serverLocation,
  phase
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <div className={`grid grid-cols-2 md:grid-cols-4 gap-4 ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>
      {/* Ping */}
      <div className="text-center p-3 rounded-lg bg-opacity-50" style={{ 
        backgroundColor: isDark ? 'rgba(42, 42, 42, 0.5)' : 'rgba(224, 224, 224, 0.5)' 
      }}>
        <div className="text-xs uppercase tracking-wide opacity-75 mb-1">Ping</div>
        <div className={`text-2xl font-bold ${isDark ? 'text-green-400' : 'text-green-600'}`}>
          {ping !== undefined ? `${Math.round(ping)}` : '--'}
        </div>
        <div className="text-xs opacity-60">ms</div>
      </div>

      {/* Jitter */}
      <div className="text-center p-3 rounded-lg bg-opacity-50" style={{ 
        backgroundColor: isDark ? 'rgba(42, 42, 42, 0.5)' : 'rgba(224, 224, 224, 0.5)' 
      }}>
        <div className="text-xs uppercase tracking-wide opacity-75 mb-1">Jitter</div>
        <div className="text-2xl font-bold">
          {jitter}
        </div>
        <div className="text-xs opacity-60">ms</div>
      </div>

      {/* Download */}
      <div className="text-center p-3 rounded-lg bg-opacity-50" style={{ 
        backgroundColor: isDark ? 'rgba(42, 42, 42, 0.5)' : 'rgba(224, 224, 224, 0.5)' 
      }}>
        <div className="text-xs uppercase tracking-wide opacity-75 mb-1">Download</div>
        <div className={`text-2xl font-bold ${isDark ? 'text-blue-400' : 'text-blue-600'}`}>
          {downloadSpeed.toFixed(2)}
        </div>
        <div className="text-xs opacity-60">Mbps</div>
      </div>

      {/* Upload */}
      <div className="text-center p-3 rounded-lg bg-opacity-50" style={{ 
        backgroundColor: isDark ? 'rgba(42, 42, 42, 0.5)' : 'rgba(224, 224, 224, 0.5)' 
      }}>
        <div className="text-xs uppercase tracking-wide opacity-75 mb-1">Upload</div>
        <div className={`text-2xl font-bold ${isDark ? 'text-orange-400' : 'text-orange-600'}`}>
          {uploadSpeed.toFixed(2)}
        </div>
        <div className="text-xs opacity-60">Mbps</div>
      </div>
    </div>
  );
};

