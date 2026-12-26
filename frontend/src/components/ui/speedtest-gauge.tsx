/**
 * Jauge Speedtest.net fidèle à l'original
 * Grande jauge circulaire avec animation temps réel à 60fps
 */

import React, { useState, useEffect, useRef } from 'react';
import ReactSpeedometer, { CustomSegmentLabel, Transition } from 'react-d3-speedometer';
import { motion, AnimatePresence } from 'framer-motion';
import { useTheme } from 'next-themes';
import { useTranslations } from 'next-intl';

interface SpeedTestGaugeProps {
  currentSpeed: number;
  maxSpeed?: number;
  isActive: boolean;
  phase: 'idle' | 'server-selection' | 'ping' | 'download' | 'upload' | 'complete' | 'error';
  className?: string;
}

/**
 * Jauge principale Speedtest.net
 */
export const SpeedTestGauge: React.FC<SpeedTestGaugeProps> = ({
  currentSpeed,
  maxSpeed = 200,
  isActive,
  phase,
  className = ''
}) => {
  const { theme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const tPhases = useTranslations('measures.speedTest.phases');
  const [animatedSpeed, setAnimatedSpeed] = useState(0);
  const [displaySpeed, setDisplaySpeed] = useState(0);
  const animationFrameRef = useRef<number>(0);

  // Éviter les problèmes d'hydratation
  useEffect(() => {
    setMounted(true);
  }, []);

  // Animation fluide 60fps comme Speedtest.net
  useEffect(() => {
    if (!isActive && phase === 'idle') {
      setAnimatedSpeed(0);
      setDisplaySpeed(0);
      return;
    }

    const animate = () => {
      setAnimatedSpeed(prev => {
        const diff = currentSpeed - prev;
        const step = diff * 0.1; // Facteur d'interpolation fluide
        const newSpeed = Math.abs(step) < 0.1 ? currentSpeed : prev + step;
        
        // Mise à jour de l'affichage numérique
        setDisplaySpeed(newSpeed);
        
        return newSpeed;
      });

      if (isActive) {
        animationFrameRef.current = requestAnimationFrame(animate);
      }
    };

    if (isActive) {
      animationFrameRef.current = requestAnimationFrame(animate);
    }

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, [currentSpeed, isActive, phase]);

  // Couleurs des segments adaptées au thème
  const getSegmentColors = (speed: number): string[] => {
    const segments = 20; // Plus de segments pour plus de fluidité
    const colors: string[] = [];
    
    // Couleurs selon le thème
    const isDark = theme === 'dark';
    const activeColors = {
      green: isDark ? '#00ff41' : '#00d932', // Vert plus vif en dark, plus doux en light
      yellow: isDark ? '#ffff00' : '#ffd700', // Jaune plus vif en dark
      red: isDark ? '#ff4444' : '#ff3333' // Rouge adapté
    };
    const inactiveColor = isDark ? '#2a2a2a' : '#e0e0e0'; // Gris foncé en dark, clair en light
    
    for (let i = 0; i < segments; i++) {
      const segmentValue = (i / segments) * maxSpeed;
      
      if (segmentValue <= speed) {
        // Segments actifs - gradient vert → jaune → rouge
        if (segmentValue < maxSpeed * 0.3) {
          colors.push(activeColors.green);
        } else if (segmentValue < maxSpeed * 0.7) {
          colors.push(activeColors.yellow);
        } else {
          colors.push(activeColors.red);
        }
      } else {
        // Segments inactifs selon le thème
        colors.push(inactiveColor);
      }
    }
    
    return colors;
  };

  // Labels des segments comme Speedtest.net
  const getSegmentLabels = () => {
    const labels = [];
    const labelCount = 20; // Correspondre aux 20 segments
    
    for (let i = 0; i < labelCount; i++) {
      const value = (i / (labelCount - 1)) * maxSpeed;
      if (i % 4 === 0) { // Afficher un label sur quatre
        labels.push({
          text: Math.round(value).toString(),
          position: 'OUTSIDE' as const,
          color: theme === 'dark' ? '#ffffff' : '#333333',
          fontSize: '12px'
        });
      } else {
        labels.push({
          text: '',
          position: 'OUTSIDE' as const,
          color: '#ffffff'
        });
      }
    }
    
    return labels;
  };

  // Couleur de l'aiguille selon la phase et le thème
  const getNeedleColor = () => {
    const isDark = theme === 'dark';
    
    switch (phase) {
      case 'ping':
        return isDark ? '#00ff41' : '#00d932';
      case 'download':
        return isDark ? '#0099ff' : '#0088cc';
      case 'upload':
        return isDark ? '#ff6600' : '#e55a00';
      case 'complete':
        return isDark ? '#00ff41' : '#00d932';
      case 'error':
        return isDark ? '#ff4444' : '#cc3333';
      default:
        return isDark ? '#ffffff' : '#666666';
    }
  };

  // Ne pas rendre avant hydratation pour éviter les problèmes de thème
  if (!mounted) {
    return (
      <div className={`relative ${className} flex items-center justify-center h-64`}>
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className={`relative ${className}`}>
      {/* Jauge principale */}
      <div className="relative">
        <ReactSpeedometer
          value={animatedSpeed}
          minValue={0}
          maxValue={maxSpeed}
          segments={20}
          segmentColors={getSegmentColors(animatedSpeed)}
          needleColor={getNeedleColor()}
          needleTransition={Transition.easeElastic}
          needleTransitionDuration={isActive ? 100 : 1000} // Animation rapide en temps réel
          textColor="transparent" // Pas de texte par défaut
          width={400}
          height={250}
          ringWidth={25}
          customSegmentLabels={getSegmentLabels() as CustomSegmentLabel[]}
          labelFontSize="12px"
          valueTextFontSize="0px" // Masquer le texte par défaut
          currentValueText=""
        />

        {/* Affichage numérique central comme Speedtest.net */}
        <div className="absolute inset-0 flex flex-col items-center justify-center mt-12">
          <motion.div
            key={displaySpeed}
            initial={{ scale: 0.9, opacity: 0.7 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.1 }}
            className="text-center"
          >
            {/* Vitesse principale */}
            <div className={`text-6xl font-bold mb-2 font-mono tracking-wider ${
              theme === 'dark' ? 'text-white' : 'text-gray-900'
            }`}>
              {displaySpeed.toFixed(2)}
            </div>
            
            {/* Unité */}
            <div className={`text-xl font-semibold ${
              theme === 'dark' ? 'text-gray-300' : 'text-gray-600'
            }`}>
              Mbps
            </div>
            
            {/* Indicateur de phase */}
            <AnimatePresence>
              {isActive && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className={`text-sm mt-2 uppercase tracking-wide ${
                    theme === 'dark' ? 'text-gray-400' : 'text-gray-500'
                  }`}
                >
                  {phase === 'download' && tPhases('download')}
                  {phase === 'upload' && tPhases('upload')}
                  {phase === 'ping' && tPhases('ping')}
                  {phase === 'server-selection' && tPhases('server')}
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </div>

        {/* Particules animées pendant le test (comme Speedtest.net) */}
        <AnimatePresence>
          {isActive && phase !== 'ping' && (
            <div className="absolute inset-0 pointer-events-none">
              {[...Array(8)].map((_, i) => (
                <motion.div
                  key={i}
                  className={`absolute w-2 h-2 rounded-full opacity-60 ${
                    theme === 'dark' ? 'bg-blue-400' : 'bg-blue-500'
                  }`}
                  initial={{
                    x: 200,
                    y: 200,
                    scale: 0
                  }}
                  animate={{
                    x: 200 + Math.cos((i * Math.PI * 2) / 8) * (100 + animatedSpeed * 0.5),
                    y: 200 + Math.sin((i * Math.PI * 2) / 8) * (100 + animatedSpeed * 0.5),
                    scale: [0, 1, 0],
                    opacity: [0, 0.8, 0]
                  }}
                  transition={{
                    duration: 2,
                    repeat: Infinity,
                    delay: i * 0.25,
                    ease: "easeInOut"
                  }}
                />
              ))}
            </div>
          )}
        </AnimatePresence>

        {/* Effet de pulsation pour la phase ping */}
        <AnimatePresence>
          {phase === 'ping' && (
            <motion.div
              className={`absolute inset-0 border-4 rounded-full opacity-30 ${
                theme === 'dark' ? 'border-green-400' : 'border-green-500'
              }`}
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ 
                scale: [0.8, 1.2, 0.8],
                opacity: [0, 0.6, 0]
              }}
              transition={{
                duration: 1.5,
                repeat: Infinity,
                ease: "easeInOut"
              }}
            />
          )}
        </AnimatePresence>
      </div>

      {/* Styles CSS personnalisés pour la jauge */}
      <style jsx>{`
        .speedtest-gauge {
          filter: drop-shadow(0 0 20px rgba(0, 255, 65, 0.3));
        }
        
        .speedtest-gauge svg {
          background: radial-gradient(circle, rgba(20, 20, 20, 0.8) 0%, rgba(0, 0, 0, 0.9) 100%);
          border-radius: 50%;
        }
      `}</style>
    </div>
  );
};

/**
 * Indicateurs secondaires (ping, jitter) comme Speedtest.net
 */
interface SpeedTestIndicatorsProps {
  ping?: number;
  jitter?: number;
  phase: string;
  className?: string;
}

export const SpeedTestIndicators: React.FC<SpeedTestIndicatorsProps> = ({
  ping,
  jitter,
  phase,
  className = ''
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <div className={`flex justify-center space-x-8 ${className}`}>
      {/* Indicateur Ping */}
      <div className="text-center">
        <div className={`text-sm uppercase tracking-wide mb-1 ${
          isDark ? 'text-gray-400' : 'text-gray-600'
        }`}>
          Ping
        </div>
        <motion.div
          key={ping}
          initial={{ scale: 0.9 }}
          animate={{ scale: 1 }}
          className={`text-2xl font-bold ${
            phase === 'ping' 
              ? (isDark ? 'text-green-400' : 'text-green-600')
              : (isDark ? 'text-white' : 'text-gray-900')
          }`}
        >
          {ping !== undefined ? `${Math.round(ping)}` : '--'}
        </motion.div>
        <div className={`text-xs ${isDark ? 'text-gray-500' : 'text-gray-600'}`}>ms</div>
      </div>

      {/* Indicateur Jitter */}
      <div className="text-center">
        <div className={`text-sm uppercase tracking-wide mb-1 ${
          isDark ? 'text-gray-400' : 'text-gray-600'
        }`}>
          Jitter
        </div>
        <motion.div
          key={jitter}
          initial={{ scale: 0.9 }}
          animate={{ scale: 1 }}
          className={`text-2xl font-bold ${
            phase === 'ping' 
              ? (isDark ? 'text-green-400' : 'text-green-600')
              : (isDark ? 'text-white' : 'text-gray-900')
          }`}
        >
          {jitter !== undefined ? `${Math.round(jitter)}` : '--'}
        </motion.div>
        <div className={`text-xs ${isDark ? 'text-gray-500' : 'text-gray-600'}`}>ms</div>
      </div>
    </div>
  );
};

/**
 * Barre de progression par phase comme Speedtest.net
 */
interface SpeedTestProgressBarProps {
  phase: string;
  progress: number;
  phaseProgress?: number;
  className?: string;
}

export const SpeedTestProgressBar: React.FC<SpeedTestProgressBarProps> = ({
  phase,
  progress,
  phaseProgress,
  className = ''
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const tPhases = useTranslations('measures.speedTest.phases');
  
  const phases = [
    { key: 'server-selection', label: tPhases('serverSelection'), color: 'bg-blue-500' },
    { key: 'ping', label: 'Ping', color: 'bg-green-500' },
    { key: 'download', label: 'Download', color: 'bg-blue-600' },
    { key: 'upload', label: 'Upload', color: 'bg-orange-500' }
  ];

  return (
    <div className={`w-full ${className}`}>
      <div className="flex justify-between mb-2">
        {phases.map((p) => (
          <div
            key={p.key}
            className={`text-xs uppercase tracking-wide ${
              phase === p.key 
                ? (isDark ? 'text-white font-semibold' : 'text-gray-900 font-semibold')
                : (isDark ? 'text-gray-500' : 'text-gray-600')
            }`}
          >
            {p.label}
          </div>
        ))}
      </div>
      
      <div className={`w-full rounded-full h-2 overflow-hidden ${
        isDark ? 'bg-gray-800' : 'bg-gray-200'
      }`}>
        <motion.div
          className="h-full bg-gradient-to-r from-green-500 via-blue-500 to-orange-500 rounded-full"
          initial={{ width: 0 }}
          animate={{ width: `${progress}%` }}
          transition={{ duration: 0.3, ease: "easeOut" }}
        />
      </div>
      
      {phaseProgress !== undefined && (
        <div className={`text-xs mt-1 text-center ${
          isDark ? 'text-gray-400' : 'text-gray-600'
        }`}>
          {tPhases('phaseProgress', { progress: Math.round(phaseProgress), phase })}
        </div>
      )}
    </div>
  );
};
