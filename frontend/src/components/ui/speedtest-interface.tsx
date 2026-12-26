/**
 * Interface complète Speedtest.net
 * Reproduction fidèle du design et de l'expérience utilisateur
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  ShareIcon, 
  ArrowPathIcon,
  MapPinIcon,
  ServerIcon,
  GlobeAltIcon,
  WifiIcon
} from '@heroicons/react/24/outline';
import { SpeedTestGauge, SpeedTestIndicators, SpeedTestProgressBar } from './speedtest-gauge';
import { SpeedTestDualGauge, SpeedTestDualIndicators } from './speedtest-dual-gauge';
import { SpeedTestShare } from './speedtest-share';
import { useSpeedTestNet, SpeedTestResults } from '@/lib/speedtest-net-service';
import { useSpeedTestHistory } from '@/lib/speed-test-history';
import { useSpeedtestSync } from '@/hooks/use-speedtest-sync';
import { fontClasses } from '@/lib/fonts';
import { useTheme } from 'next-themes';
import { useTranslations } from 'next-intl';
import { BrandSpinner } from "@/components/ui/brand-loader";

interface SpeedTestInterfaceProps {
  className?: string;
}

/**
 * Interface principale Speedtest.net
 */
export const SpeedTestInterface: React.FC<SpeedTestInterfaceProps> = ({
  className = ''
}) => {
  const { theme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const t = useTranslations('measures.speedTest');
  const tMessages = useTranslations('measures.speedTest.messages');
  
  const { 
    isRunning, 
    progress, 
    results, 
    error, 
    currentSpeed,
    startTest, 
    stopTest, 
    resetTest 
  } = useSpeedTestNet();
  
  const { saveTest } = useSpeedTestHistory();
  const { syncTest } = useSpeedtestSync();
  const [showResults, setShowResults] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);

  // Éviter les problèmes d'hydratation
  useEffect(() => {
    setMounted(true);
  }, []);

  // Afficher les résultats quand le test est terminé
  useEffect(() => {
    if (results && progress.phase === 'complete') {
      setShowResults(true);
    }
  }, [results, progress.phase]);

  // Sauvegarder automatiquement les résultats et synchroniser vers le backend
  useEffect(() => {
    if (results && progress.phase === 'complete') {
      // Utiliser directement les résultats Speedtest.net
      const savedItem = saveTest(results);
      // Synchroniser immédiatement vers le backend
      if (savedItem) {
        syncTest(savedItem.id).catch(error => {
          console.error('Erreur lors de la synchronisation du test:', error);
        });
      }
    }
  }, [results, progress.phase, saveTest, syncTest]);

  const handleStartTest = () => {
    setShowResults(false);
    startTest();
  };

  const handleShare = () => {
    if (results) {
      setShowShareModal(true);
    }
  };

  // Fonction pour traduire les messages de progression
  const translateProgressMessage = (message: string): string => {
    // Patterns de messages connus du service
    if (message.includes('Prêt à tester')) return tMessages('ready');
    if (message.includes('Initialisation')) return tMessages('initializing');
    if (message.includes('Sélection du serveur optimal')) return tMessages('serverSelection');
    if (message.includes('Test serveur')) {
      const match = message.match(/Test serveur (.+?)\.\.\. \((\d+)ms\)/);
      if (match) {
        return tMessages('testingServer', { name: match[1], ping: match[2] });
      }
    }
    if (message.includes('Serveur sélectionné:')) {
      const match = message.match(/Serveur sélectionné: (.+?) \((\d+)ms\)/);
      if (match) {
        return tMessages('serverSelected', { name: match[1], ping: match[2] });
      }
    }
    if (message.includes('Test de latence vers')) {
      const match = message.match(/Test de latence vers (.+?)\.\.\./);
      if (match) {
        return tMessages('latencyTest', { name: match[1] });
      }
    }
    if (message.includes('Test de latence...')) {
      const match = message.match(/Test de latence\.\.\. (\d+)\/(\d+) \((\d+)ms\)/);
      if (match) {
        return tMessages('latencyProgress', { current: match[1], total: match[2], ping: match[3] });
      }
    }
    if (message.includes('Test de téléchargement...')) return tMessages('downloadTest');
    if (message.includes('Téléchargement')) {
      const match = message.match(/Téléchargement (.+?)\.\.\. ([\d.]+) Mbps/);
      if (match) {
        return tMessages('downloadProgress', { label: match[1], speed: match[2] });
      }
    }
    if (message.includes('Test de téléversement...')) return tMessages('uploadTest');
    if (message.includes('Téléversement')) {
      const match = message.match(/Téléversement (.+?)\.\.\. ([\d.]+) Mbps/);
      if (match) {
        return tMessages('uploadProgress', { label: match[1], speed: match[2] });
      }
    }
    if (message.includes('Test terminé')) return tMessages('complete');
    if (message.includes('Test annulé')) return tMessages('cancelled');
    if (message.includes('Erreur:')) {
      const errorMsg = message.replace('Erreur: ', '');
      return tMessages('error', { message: errorMsg });
    }
    
    // Si aucun pattern ne correspond, retourner le message original
    return message;
  };

  // Ne pas rendre avant hydratation pour éviter les problèmes de thème
  if (!mounted) {
    return (
      <div className={`relative rounded-3xl p-8 shadow-2xl ${className} flex items-center justify-center h-96`}>
        <BrandSpinner size="md" />
      </div>
    );
  }

  const isDark = theme === 'dark';

  return (
    <div className={`relative rounded-3xl p-8 shadow-2xl ${className} bg-card
    }`}>
      {/* Header avec logo et partage */}
      <div className="flex justify-between items-center mb-8">
        <div className="flex items-center space-x-3">
          <WifiIcon className={`h-8 w-8 ${isDark ? 'text-blue-400' : 'text-blue-600'}`} />
          <h1 className={`text-2xl font-bold ${fontClasses.heading.h2} ${
            isDark ? 'text-white' : 'text-gray-900'
          }`}>
            {t('interfaceTitle')}
          </h1>
        </div>
        
        <div className="flex space-x-2">
          {results && (
            <motion.button
              onClick={handleShare}
              className={`p-2 rounded-full transition-colors ${
                isDark 
                  ? 'bg-blue-600 hover:bg-blue-700' 
                  : 'bg-blue-500 hover:bg-blue-600'
              }`}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
            >
              <ShareIcon className="h-5 w-5 text-white" />
            </motion.button>
          )}
          
          <motion.button
            onClick={resetTest}
            className={`p-2 rounded-full transition-colors ${
              isDark 
                ? 'bg-gray-700 hover:bg-gray-600' 
                : 'bg-gray-300 hover:bg-gray-400'
            }`}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
          >
            <ArrowPathIcon className={`h-5 w-5 ${isDark ? 'text-white' : 'text-gray-700'}`} />
          </motion.button>
        </div>
      </div>

      {/* Informations serveur et client */}
      <div className="flex justify-between items-center mb-6">
        <div className={`flex items-center space-x-2 text-sm ${
          isDark ? 'text-gray-400' : 'text-gray-600'
        }`}>
          <ServerIcon className="h-4 w-4" />
          <span>
            {results?.server ? 
              `${results.server.name} - ${results.server.city}` : 
              t('serverSelection')
            }
          </span>
        </div>
        
        <div className={`flex items-center space-x-2 text-sm ${
          isDark ? 'text-gray-400' : 'text-gray-600'
        }`}>
          <MapPinIcon className="h-4 w-4" />
          <span>
            {results?.client ? 
              `${results.client.city}, ${results.client.country}` : 
              t('location')
            }
          </span>
        </div>
      </div>
      

      {/* Indicateurs compacts pour les deux jauges */}
      <SpeedTestDualIndicators
        ping={results?.ping || progress.currentSpeed || 0}
        jitter={results?.jitter || 0}
        downloadSpeed={progress.phase === 'download' ? currentSpeed : (results?.download || 0)}
        uploadSpeed={progress.phase === 'upload' ? currentSpeed : (results?.upload || 0)}
        serverName={results?.server?.name}
        serverLocation={results?.server?.city}
        phase={progress.phase}
      />

      {/* Double Jauge (Download + Upload) avec rotation 180° */}
      {!results && (
        <div className="flex justify-center my-8">
          <SpeedTestDualGauge
            downloadSpeed={progress.phase === 'download' ? currentSpeed : 0}
            uploadSpeed={progress.phase === 'upload' ? currentSpeed : 0}
            maxSpeed={200}
            isActive={isRunning}
            phase={progress.phase}
          />
        </div>
      )}

      {/* Informations FAI en bas */}
      {results && (
        <div className="flex justify-center items-center mt-6 space-x-8 text-sm text-gray-400 gap-4">
          <div className="flex items-center space-x-2">
            <GlobeAltIcon className="h-4 w-4" />
            <div>
              <div className="font-semibold text-text-primary">{results.client.isp}</div>
              <div className="text-xs font-mono">{results.client.ip}</div>
            </div>
          </div>
          
          <div className="flex items-center space-x-2">
            <MapPinIcon className="h-4 w-4" />
            <div>
              <div className="font-semibold text-text-primary">{results.client.city}</div>
              <div className="text-xs">{results.client.country}</div>
            </div>
          </div>
        </div>
      )}

      {/* Barre de progression */}
      {isRunning && (
        <SpeedTestProgressBar
          phase={progress.phase}
          progress={progress.progress}
          phaseProgress={progress.phaseProgress}
          className="mb-6"
        />
      )}

      {/* Message de statut */}
      <div className="text-center mb-6">
        <motion.div
          key={progress.message}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className={`text-lg text-text-primary font-family-primary ${fontClasses.body.large} ${
            error ? (isDark ? 'text-red-400' : 'text-red-600') : 
            progress.phase === 'complete' ? (isDark ? 'text-green-400' : 'text-green-600') : 
            (isDark ? 'text-gray-300' : 'text-gray-700')
          }`}
        >
          {error ? t('messages.error', { message: error }) : translateProgressMessage(progress.message)}
        </motion.div>
      </div>

      {/* Bouton principal GO */}
      <div className="flex justify-center mb-8">
        <motion.button
          onClick={isRunning ? stopTest : handleStartTest}
          disabled={progress.phase === 'complete' && !showResults}
          className={`
            relative w-78 h-16 rounded-2xl text-text-on-primary font-semibold transition-all duration-300
            ${isRunning ? 
              'bg-error hover:bg-error-dark text-white' : 
              'bg-primary hover:bg-primary-dark text-white shadow-lg hover:shadow-xl' 
            }
            disabled:opacity-50 disabled:cursor-not-allowed
          `}
          whileHover={{ scale: isRunning ? 1 : 1.05 }}
          whileTap={{ scale: 0.95 }}
        >
          <AnimatePresence mode="wait">
            {isRunning ? (
              <motion.span
                key="stop"
                initial={{ opacity: 0, rotate: -180 }}
                animate={{ opacity: 1, rotate: 0 }}
                exit={{ opacity: 0, rotate: 180 }}
              >
                <span className={fontClasses.body.large}>
                  {t('stopButton')}
                </span>
              </motion.span>
            ) : (
              <motion.span
                key="go"
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8 }}
              >
                <span className={fontClasses.body.large}>
                  {t('startButton')}
                </span>
              </motion.span>
            )}
          </AnimatePresence>

          {/* Effet de pulsation pendant le test */}
          {isRunning && (
            <motion.div
              className="absolute inset-0 rounded-full border-4 border-white opacity-30"
              animate={{
                scale: [1, 1.3, 1],
                opacity: [0.3, 0, 0.3]
              }}
              transition={{
                duration: 2,
                repeat: Infinity,
                ease: "easeInOut"
              }}
            />
          )}
        </motion.button>
      </div>

     

      {/* Effet de fond animé */}
      <div className="absolute inset-0 overflow-hidden rounded-3xl pointer-events-none">
        <div className="absolute -top-1/2 -left-1/2 w-full h-full bg-gradient-to-br from-blue-500/10 to-transparent rounded-full animate-pulse" />
        <div className="absolute -bottom-1/2 -right-1/2 w-full h-full bg-gradient-to-tl from-green-500/10 to-transparent rounded-full animate-pulse" style={{ animationDelay: '1s' }} />
      </div>

      {/* Modal de partage */}
      {showShareModal && results && (
        <SpeedTestShare
          results={results}
          onClose={() => setShowShareModal(false)}
        />
      )}
    </div>
  );
};
