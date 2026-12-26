/**
 * Service reproduisant fidèlement la logique de Speedtest.net
 * Processus exact: Sélection serveur → Latence → Download → Upload → Résultats
 */

import React from 'react';
import { IPv4OnlyService } from './ipv4-only-service';

export interface SpeedTestServer {
  id: string;
  name: string;
  country: string;
  city: string;
  host: string;
  ping: number;
  distance: number;
}

export interface SpeedTestResults {
  ping: number;
  jitter: number;
  download: number; // Mbps
  upload: number;   // Mbps
  server: SpeedTestServer;
  client: {
    ip: string;
    isp: string;
    country: string;
    city: string;
    lat: number;
    lon: number;
  };
  timestamp: Date;
  testId: string;
}

export interface SpeedTestProgress {
  phase: 'idle' | 'server-selection' | 'ping' | 'download' | 'upload' | 'complete' | 'error';
  progress: number; // 0-100
  currentSpeed?: number; // Vitesse instantanée en Mbps
  message: string;
  phaseProgress?: number; // Progression dans la phase actuelle (0-100)
}

/**
 * Service Speedtest.net avec logique fidèle à l'original
 */
export class SpeedTestNetService {
  private onProgress?: (progress: SpeedTestProgress) => void;
  private onSpeedUpdate?: (speed: number) => void; // Callback pour animation temps réel
  private isRunning = false;
  private abortController?: AbortController;
  private selectedServer?: SpeedTestServer;

  // Serveurs publics fiables pour les tests
  private readonly testServers: Omit<SpeedTestServer, 'ping' | 'distance'>[] = [
    {
      id: 'cloudflare-1',
      name: 'Cloudflare',
      country: 'Global',
      city: 'CDN Global',
      host: 'speed.cloudflare.com'
    },
    {
      id: 'google-1',
      name: 'Google',
      country: 'Global',
      city: 'CDN Global',
      host: 'www.google.com'
    },
    {
      id: 'github-1',
      name: 'GitHub',
      country: 'Global',
      city: 'CDN Global',
      host: 'github.com'
    },
    {
      id: 'httpbin-1',
      name: 'HTTPBin',
      country: 'Global',
      city: 'Test Server',
      host: 'httpbin.org'
    }
  ];

  constructor(
    onProgress?: (progress: SpeedTestProgress) => void,
    onSpeedUpdate?: (speed: number) => void
  ) {
    this.onProgress = onProgress;
    this.onSpeedUpdate = onSpeedUpdate;
  }

  /**
   * Lance un test complet Speedtest.net
   */
  async runSpeedTest(): Promise<SpeedTestResults> {
    if (this.isRunning) {
      throw new Error('Un test est déjà en cours');
    }

    this.isRunning = true;
    this.abortController = new AbortController();
    
    try {
      // Phase 1: Sélection du serveur optimal
      this.updateProgress({
        phase: 'server-selection',
        progress: 5,
        message: 'Sélection du serveur optimal...'
      });

      this.selectedServer = await this.selectOptimalServer();

      // Phase 2: Mesure de latence (ping/jitter)
      this.updateProgress({
        phase: 'ping',
        progress: 15,
        message: `Test de latence vers ${this.selectedServer.name}...`
      });

      const latencyResults = await this.measureLatency(this.selectedServer);

      // Phase 3: Test de téléchargement
      this.updateProgress({
        phase: 'download',
        progress: 30,
        message: 'Test de téléchargement...'
      });

      const downloadSpeed = await this.measureDownloadSpeed();

      // Phase 4: Test d'upload
      this.updateProgress({
        phase: 'upload',
        progress: 70,
        message: 'Test de téléversement...'
      });

      const uploadSpeed = await this.measureUploadSpeed();

      // Phase 5: Récupération des informations client
      const clientInfo = await this.getClientInfo();

      // Finalisation
      this.updateProgress({
        phase: 'complete',
        progress: 100,
        message: 'Test terminé !'
      });

      const results: SpeedTestResults = {
        ping: latencyResults.ping,
        jitter: latencyResults.jitter,
        download: downloadSpeed,
        upload: uploadSpeed,
        server: this.selectedServer,
        client: clientInfo,
        timestamp: new Date(),
        testId: this.generateTestId()
      };

      this.isRunning = false;
      return results;

    } catch (error) {
      this.isRunning = false;
      console.error('Erreur lors du test Speedtest.net:', error);
      
      this.updateProgress({
        phase: 'error',
        progress: 0,
        message: `Erreur: ${error instanceof Error ? error.message : 'Erreur inconnue'}`
      });

      throw error;
    }
  }

  /**
   * Sélection automatique du serveur optimal (comme Speedtest.net)
   */
  private async selectOptimalServer(): Promise<SpeedTestServer> {
    const serverResults: SpeedTestServer[] = [];

    for (const server of this.testServers) {
      if (this.abortController?.signal.aborted) throw new Error('Test annulé');

      try {
        const startTime = performance.now();
        
        // Test de ping simple vers chaque serveur
        await fetch(`https://${server.host}/favicon.ico?t=${Date.now()}`, {
          mode: 'no-cors',
          cache: 'no-cache',
          signal: this.abortController?.signal
        });
        
        const endTime = performance.now();
        const ping = Math.round(endTime - startTime);
        
        serverResults.push({
          ...server,
          ping,
          distance: ping // Approximation: plus le ping est bas, plus c'est "proche"
        });

        this.updateProgress({
          phase: 'server-selection',
          progress: 5 + (serverResults.length / this.testServers.length) * 10,
          message: `Test serveur ${server.name}... (${ping}ms)`
        });

      } catch (error) {
        console.warn(`Échec du test serveur ${server.name}:`, error);
        // Ajouter avec ping élevé comme fallback
        serverResults.push({
          ...server,
          ping: 999,
          distance: 999
        });
      }
    }

    // Sélectionner le serveur avec le ping le plus bas
    const optimalServer = serverResults.reduce((best, current) => 
      current.ping < best.ping ? current : best
    );

    this.updateProgress({
      phase: 'server-selection',
      progress: 15,
      message: `Serveur sélectionné: ${optimalServer.name} (${optimalServer.ping}ms)`
    });

    return optimalServer;
  }

  /**
   * Mesure de latence précise avec jitter (comme Speedtest.net)
   */
  private async measureLatency(server: SpeedTestServer, samples: number = 5): Promise<{ ping: number; jitter: number }> {
    const results: number[] = [];
    const testUrl = `https://${server.host}`;

    for (let i = 0; i < samples; i++) {
      if (this.abortController?.signal.aborted) throw new Error('Test annulé');

      try {
        const startTime = performance.now();
        
        await fetch(`${testUrl}/favicon.ico?t=${Date.now()}&sample=${i}`, {
          mode: 'no-cors',
          cache: 'no-cache',
          signal: this.abortController?.signal
        });
        
        const endTime = performance.now();
        const latency = endTime - startTime;
        results.push(latency);

        this.updateProgress({
          phase: 'ping',
          progress: 15 + (i / samples) * 15,
          phaseProgress: (i / samples) * 100,
          message: `Test de latence... ${i + 1}/${samples} (${Math.round(latency)}ms)`
        });

        // Pause entre les échantillons
        await new Promise(resolve => setTimeout(resolve, 100));

      } catch (error) {
        console.warn(`Échec échantillon ping ${i + 1}:`, error);
        results.push(server.ping); // Utiliser le ping initial comme fallback
      }
    }

    const ping = Math.round(results.reduce((a, b) => a + b, 0) / results.length);
    const jitter = results.length > 1 ? 
      Math.round(Math.sqrt(results.reduce((sum, val) => sum + Math.pow(val - ping, 2), 0) / results.length)) : 
      0;

    return { ping, jitter };
  }

  /**
   * Test de téléchargement progressif (comme Speedtest.net)
   */
  private async measureDownloadSpeed(): Promise<number> {
    // Tailles de fichiers progressives comme Speedtest.net
    const testSizes = [
      { size: 1048576, label: '1MB' },    // 1MB
      { size: 5242880, label: '5MB' },    // 5MB
      { size: 10485760, label: '10MB' },  // 10MB
      { size: 26214400, label: '25MB' },  // 25MB
      { size: 52428800, label: '50MB' }   // 50MB
    ];

    const speeds: number[] = [];
    let totalProgress = 0;

    for (let i = 0; i < testSizes.length; i++) {
      if (this.abortController?.signal.aborted) throw new Error('Test annulé');

      const test = testSizes[i];
      
      try {
        const startTime = performance.now();
        
        // Utiliser différentes sources pour les tests
        const testUrls = [
          `https://httpbin.org/bytes/${test.size}`,
          `https://speed.cloudflare.com/__down?bytes=${test.size}`,
          `https://www.google.com/images/branding/googlelogo/1x/googlelogo_color_272x92dp.png`
        ];
        
        const testUrl = testUrls[i % testUrls.length];
        
        const response = await fetch(`${testUrl}?t=${Date.now()}`, {
          cache: 'no-cache',
          signal: this.abortController?.signal
        });

        if (!response.ok) continue;

        // Lecture progressive pour animation temps réel
        const reader = response.body?.getReader();
        let receivedBytes = 0;
        let lastUpdate = startTime;

        if (reader) {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            receivedBytes += value?.length || 0;
            const currentTime = performance.now();
            
            // Mise à jour temps réel (60fps max)
            if (currentTime - lastUpdate > 16) {
              const duration = (currentTime - startTime) / 1000;
              const currentSpeedMbps = (receivedBytes * 8) / (duration * 1024 * 1024);
              
              // Animation temps réel de la jauge
              if (this.onSpeedUpdate && currentSpeedMbps > 0) {
                this.onSpeedUpdate(currentSpeedMbps);
              }

              totalProgress = 30 + (i / testSizes.length) * 30 + (receivedBytes / test.size) * (30 / testSizes.length);
              
              this.updateProgress({
                phase: 'download',
                progress: totalProgress,
                currentSpeed: currentSpeedMbps,
                phaseProgress: (receivedBytes / test.size) * 100,
                message: `Téléchargement ${test.label}... ${currentSpeedMbps.toFixed(1)} Mbps`
              });

              lastUpdate = currentTime;
            }
          }
        }

        const endTime = performance.now();
        const duration = (endTime - startTime) / 1000;
        const speedMbps = (receivedBytes * 8) / (duration * 1024 * 1024);

        if (speedMbps > 0 && speedMbps < 2000) { // Filtrer les valeurs aberrantes
          speeds.push(speedMbps);
        }

        // Pause entre les tests
        await new Promise(resolve => setTimeout(resolve, 200));

      } catch (error) {
        console.warn(`Échec test téléchargement ${test.label}:`, error);
      }
    }

    return speeds.length > 0 ? 
      Math.round((speeds.reduce((a, b) => a + b, 0) / speeds.length) * 100) / 100 : 
      0;
  }

  /**
   * Test d'upload progressif (comme Speedtest.net)
   */
  private async measureUploadSpeed(): Promise<number> {
    const testSizes = [
      { size: 524288, label: '512KB' },   // 512KB
      { size: 1048576, label: '1MB' },    // 1MB
      { size: 2097152, label: '2MB' },    // 2MB
      { size: 5242880, label: '5MB' },    // 5MB
      { size: 10485760, label: '10MB' }   // 10MB
    ];

    const speeds: number[] = [];

    for (let i = 0; i < testSizes.length; i++) {
      if (this.abortController?.signal.aborted) throw new Error('Test annulé');

      const test = testSizes[i];

      try {
        // Générer des données de test
        const testData = new Uint8Array(test.size);
        for (let j = 0; j < testData.length; j++) {
          testData[j] = Math.floor(Math.random() * 256);
        }

        const startTime = performance.now();

        const response = await fetch('/api/speedtest/upload', {
          method: 'POST',
          body: testData,
          headers: {
            'Content-Type': 'application/octet-stream',
            'Content-Length': testData.length.toString()
          },
          signal: this.abortController?.signal
        });

        const endTime = performance.now();

        if (response.ok) {
          const duration = (endTime - startTime) / 1000;
          const speedMbps = (testData.length * 8) / (duration * 1024 * 1024);

          // Animation temps réel
          if (this.onSpeedUpdate && speedMbps > 0) {
            this.onSpeedUpdate(speedMbps);
          }

          if (speedMbps > 0 && speedMbps < 2000) {
            speeds.push(speedMbps);
          }

          this.updateProgress({
            phase: 'upload',
            progress: 70 + (i / testSizes.length) * 25,
            currentSpeed: speedMbps,
            phaseProgress: ((i + 1) / testSizes.length) * 100,
            message: `Téléversement ${test.label}... ${speedMbps.toFixed(1)} Mbps`
          });
        }

        // Pause entre les tests
        await new Promise(resolve => setTimeout(resolve, 300));

      } catch (error) {
        console.warn(`Échec test upload ${test.label}:`, error);
      }
    }

    return speeds.length > 0 ? 
      Math.round((speeds.reduce((a, b) => a + b, 0) / speeds.length) * 100) / 100 : 
      0;
  }

  /**
   * Récupération des informations client avec service IPv4 strict
   */
  private async getClientInfo(): Promise<SpeedTestResults['client']> {
    try {
      console.log('Utilisation du service IPv4 strict...');
      const ipv4Service = new IPv4OnlyService(this.abortController);
      const clientInfo = await ipv4Service.getIPv4ClientInfo();
      
      console.log('Informations client récupérées:', clientInfo);
      
      return {
        ip: clientInfo.ip,
        isp: clientInfo.isp,
        country: clientInfo.country,
        city: clientInfo.city,
        lat: clientInfo.lat,
        lon: clientInfo.lon
      };

    } catch (error) {
      console.warn('Échec récupération info client:', error);
      
      return {
        ip: 'IPv4 non disponible',
        isp: 'Inconnu',
        country: '',
        city: '',
        lat: 0,
        lon: 0
      };
    }
  }


  /**
   * Génère un ID unique pour le test
   */
  private generateTestId(): string {
    return `speedtest_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Annule le test en cours
   */
  abort(): void {
    if (this.abortController && this.isRunning) {
      this.abortController.abort();
      this.isRunning = false;
      
      this.updateProgress({
        phase: 'idle',
        progress: 0,
        message: 'Test annulé'
      });
    }
  }

  /**
   * Vérifie si un test est en cours
   */
  isTestRunning(): boolean {
    return this.isRunning;
  }

  /**
   * Met à jour le progrès du test
   */
  private updateProgress(progress: SpeedTestProgress): void {
    if (this.onProgress) {
      this.onProgress(progress);
    }
  }
}

/**
 * Hook React pour utiliser le service Speedtest.net
 */
export function useSpeedTestNet() {
  const [isRunning, setIsRunning] = React.useState(false);
  const [progress, setProgress] = React.useState<SpeedTestProgress>({
    phase: 'idle',
    progress: 0,
    message: 'Prêt à tester'
  });
  const [results, setResults] = React.useState<SpeedTestResults | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [currentSpeed, setCurrentSpeed] = React.useState<number>(0);
  
  const serviceRef = React.useRef<SpeedTestNetService | null>(null);

  const startTest = React.useCallback(async () => {
    if (isRunning) return;
    
    try {
      setIsRunning(true);
      setError(null);
      setResults(null);
      setCurrentSpeed(0);
      setProgress({ phase: 'idle', progress: 0, message: 'Initialisation...' });
      
      serviceRef.current = new SpeedTestNetService(
        (progressUpdate) => setProgress(progressUpdate),
        (speed) => setCurrentSpeed(speed) // Callback pour animation temps réel
      );
      
      const testResults = await serviceRef.current.runSpeedTest();
      
      setResults(testResults);
      setProgress({ phase: 'complete', progress: 100, message: 'Test terminé !' });
      
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Erreur inconnue';
      console.error('Erreur lors du test Speedtest.net:', err);
      
      if (errorMessage !== 'Test annulé') {
        setError(errorMessage);
        setProgress({ phase: 'error', progress: 0, message: 'Erreur: ' + errorMessage });
      }
    } finally {
      setIsRunning(false);
      serviceRef.current = null;
    }
  }, [isRunning]);

  const stopTest = React.useCallback(() => {
    if (serviceRef.current) {
      serviceRef.current.abort();
      serviceRef.current = null;
    }
    setIsRunning(false);
    setCurrentSpeed(0);
    setProgress({ phase: 'idle', progress: 0, message: 'Test annulé' });
  }, []);

  const resetTest = React.useCallback(() => {
    if (isRunning) {
      stopTest();
    }
    setResults(null);
    setError(null);
    setCurrentSpeed(0);
    setProgress({ phase: 'idle', progress: 0, message: 'Prêt à tester' });
  }, [isRunning, stopTest]);

  return {
    isRunning,
    progress,
    results,
    error,
    currentSpeed, // Vitesse temps réel pour animation
    startTest,
    stopTest,
    resetTest
  };
}
