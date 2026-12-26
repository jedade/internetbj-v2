'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { embedDashboard, EmbeddedDashboard } from '@superset-ui/embedded-sdk';
import { AlertCircle, ExternalLink, RefreshCw } from 'lucide-react';
import { fontClasses } from '@/lib/fonts';
import { SupersetEmbedProps } from '@/types/analyses';
import { getSupersetGuestToken } from '@/lib/api-config';
import { useTranslations } from 'next-intl';
import { BrandSpinner } from "@/components/ui/brand-loader";

/**
 * Composant pour intégrer les dashboards Superset avec @superset-ui/embedded-sdk
 * 
 * Note importante sur les erreurs 401 :
 * Les erreurs 401 sur /api/v1/me/roles/ sont normales et attendues pour les tokens invités.
 * Le SDK Superset gère cela en interne et le dashboard devrait fonctionner normalement
 * malgré ces erreurs. Ces erreurs n'indiquent pas un problème de configuration.
 */
export function SupersetEmbed({ 
  dashboardId, 
  title, 
  height = 600, 
  width = "100%",
}: SupersetEmbedProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [embedInstance, setEmbedInstance] = useState<EmbeddedDashboard | null>(null);
  const tokenCacheRef = useRef<{ token: string; timestamp: number; dashboardId: string } | null>(null);
  const isInitializingRef = useRef(false);
  const embedInstanceRef = useRef<EmbeddedDashboard | null>(null);
  const t = useTranslations('superset');
  const tPlaceholder = useTranslations('superset.placeholder');
  const tError = useTranslations('superset.error');

  // Configuration Superset depuis les variables d'environnement
  const supersetDomain = process.env.NEXT_PUBLIC_SUPERSET_URL || 'https://your-superset-instance.com';

  /**
   * Fonction pour récupérer le guest token depuis l'API centralisée
   * Avec cache pour éviter les appels multiples
   * Le cache est réduit à 10 minutes pour éviter les tokens expirés
   */
  const getToken = useCallback(async (): Promise<string> => {
    // Vérifier le cache (valide pendant 10 minutes pour éviter les tokens expirés)
    // Note: Les tokens Superset expirent généralement après 1 heure, mais nous réduisons
    // le cache pour éviter les problèmes d'authentification
    const cacheValidity = 10 * 60 * 1000; // 10 minutes
    const now = Date.now();
    
    if (
      tokenCacheRef.current &&
      tokenCacheRef.current.dashboardId === dashboardId &&
      (now - tokenCacheRef.current.timestamp) < cacheValidity
    ) {
      console.log('Utilisation du token en cache pour le dashboard:', dashboardId);
      return tokenCacheRef.current.token;
    }

    console.log('Récupération du token invité pour le dashboard:', dashboardId);
    try {
      const token = await getSupersetGuestToken(dashboardId);
      
      // Valider que le token n'est pas vide
      if (!token || token.trim() === '') {
        throw new Error('Token invité vide ou invalide reçu du serveur');
      }
      
      // Mettre en cache
      tokenCacheRef.current = {
        token,
        timestamp: now,
        dashboardId,
      };
      
      console.log('Token invité récupéré avec succès pour le dashboard:', dashboardId);
      return token;
    } catch (error) {
      console.error('Erreur lors de la récupération du token:', error);
      
      // Invalider le cache en cas d'erreur
      tokenCacheRef.current = null;
      
      throw error;
    }
  }, [dashboardId]);

  /**
   * Effet pour initialiser l'embedding Superset
   * Basé sur l'exemple fourni avec les améliorations
   */
  useEffect(() => {
    // Invalider le cache si le dashboardId change
    if (tokenCacheRef.current && tokenCacheRef.current.dashboardId !== dashboardId) {
      tokenCacheRef.current = null;
    }

    // Éviter les initialisations multiples simultanées
    if (isInitializingRef.current) {
      return;
    }

    let mounted = true;
    let currentInstance: EmbeddedDashboard | null = null;
    let checkContainerTimeout: NodeJS.Timeout | null = null;

    const embed = async () => {
      // Vérifier que le composant est toujours monté
      if (!mounted) return;

      try {
        isInitializingRef.current = true;
        setError(null);
        setLoading(true);

        // Nettoyer l'instance précédente si elle existe
        if (embedInstanceRef.current) {
          embedInstanceRef.current.unmount();
          embedInstanceRef.current = null;
        }

        // Vérifier que le container existe
        if (!containerRef.current) {
          throw new Error('Container DOM non disponible');
        }

        // Créer une nouvelle instance d'embedding
        // Wrapper pour getToken qui invalide le cache en cas d'erreur
        // Note: Les erreurs 401 sur /api/v1/me/roles/ peuvent être normales pour les tokens invités
        // Le SDK Superset gère cela en interne, mais le dashboard devrait quand même fonctionner
        const fetchTokenWithRetry = async (): Promise<string> => {
          try {
            return await getToken();
          } catch (error) {
            // En cas d'erreur, invalider le cache et réessayer une fois
            console.warn('Erreur lors de la récupération du token, invalidation du cache et nouvelle tentative...', error);
            tokenCacheRef.current = null;
            try {
              return await getToken();
            } catch (retryError) {
              console.error('Échec de la nouvelle tentative de récupération du token:', retryError);
              throw retryError;
            }
          }
        };

        const instance = await embedDashboard({
          id: dashboardId,
          supersetDomain: supersetDomain,
          mountPoint: containerRef.current,
          fetchGuestToken: fetchTokenWithRetry,
          dashboardUiConfig: {
            hideTitle: false,
            hideTab: true,
            hideChartControls: true,
            filters: {
              expanded: true,
              visible: true,
            },
          },
          // iframeSandboxExtras: ['allow-top-navigation', 'allow-popups-to-escape-sandbox'],
          // Mode debug uniquement en développement pour éviter les logs excessifs
          debug: process.env.NODE_ENV === 'development',
          // Configuration de la politique de référent pour éviter les avertissements
          referrerPolicy: 'same-origin' as const,
        });

        // Vérifier que le composant est toujours monté avant de mettre à jour l'état
        if (!mounted) {
          instance.unmount();
          return;
        }

        currentInstance = instance;
        embedInstanceRef.current = instance;
        setEmbedInstance(instance);

        // Le dashboard est chargé avec succès
        console.log('Dashboard Superset initialisé avec succès');
        
        // Note: Les erreurs 401 sur /api/v1/me/roles/ sont normales pour les tokens invités
        // Le SDK Superset gère cela en interne et le dashboard devrait fonctionner malgré cette erreur
        
        // Styliser l'iframe après création (comme dans l'exemple)
        setTimeout(() => {
          if (!mounted) return;
          const iframe = containerRef.current?.querySelector('iframe');
          if (iframe) {
            iframe.style.width = '100%';
            iframe.style.height = `${height}px`;
            iframe.style.border = 'none';
            iframe.style.borderRadius = '8px';
            console.log('Iframe stylisée avec succès');
            
            // Détecter les erreurs d'authentification dans l'iframe
            const checkForErrors = () => {
              try {
                // Vérifier après un délai si l'iframe contient un message d'erreur
                setTimeout(() => {
                  if (!mounted) return;
                  
                  try {
                    // Essayer d'accéder au contenu de l'iframe (peut échouer si cross-origin)
                    const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
                    if (iframeDoc) {
                      const bodyText = iframeDoc.body?.textContent || '';
                      const errorMessages = [
                        'Something went wrong with embedded authentication',
                        'Something went wrong',
                        'Error',
                        'Authentication failed',
                      ];
                      
                      const hasError = errorMessages.some(msg => 
                        bodyText.toLowerCase().includes(msg.toLowerCase())
                      );
                      
                      if (hasError) {
                        console.error('Erreur d\'authentification détectée dans l\'iframe:', bodyText);
                        setError(
                          'Erreur d\'authentification Superset. ' +
                          'Vérifiez que le token invité est valide et que le dashboard est configuré pour l\'embedding.'
                        );
                        setLoading(false);
                      }
                    }
                  } catch (accessError) {
                    // Accès cross-origin bloqué, c'est normal
                    // On ne peut pas vérifier le contenu de l'iframe depuis l'extérieur
                    if (process.env.NODE_ENV === 'development') {
                      console.log('Accès cross-origin à l\'iframe bloqué (normal)');
                    }
                  }
                }, 5000); // Vérifier après 5 secondes pour donner le temps au dashboard de charger
              } catch (error) {
                console.error('Erreur lors de la vérification de l\'iframe:', error);
              }
            };
            
            // Ajouter un écouteur d'erreur pour capturer les erreurs d'authentification
            iframe.addEventListener('load', () => {
              // Le dashboard est chargé, vérifier s'il y a des erreurs après un délai
              checkForErrors();
              
              // Note: Les erreurs 401 sur /api/v1/me/roles/ sont normales pour les tokens invités
              if (process.env.NODE_ENV === 'development') {
                console.info(
                  'Note: Les erreurs 401 sur /api/v1/me/roles/ sont attendues pour les tokens invités. ' +
                  'Le dashboard devrait fonctionner normalement malgré ces erreurs.'
                );
              }
            }, { once: true });
            
            // Écouter les erreurs de chargement de l'iframe
            iframe.addEventListener('error', () => {
              if (!mounted) return;
              console.error('Erreur de chargement de l\'iframe');
              setError(tError('loadError'));
              setLoading(false);
            });
          }
        }, 1000); // Délai pour s'assurer que l'iframe est créée

        setLoading(false);
        isInitializingRef.current = false;

      } catch (embedError) {
        if (!mounted) return;
        console.error('Erreur d\'embedding Superset:', embedError);
        setError(embedError instanceof Error ? embedError.message : 'Erreur d\'embedding');
        setLoading(false);
        isInitializingRef.current = false;
      }
    };

    // Attendre que le container soit disponible dans le DOM
    const checkContainer = () => {
      if (!mounted) return;

      if (containerRef.current) {
        console.log('Container trouvé, initialisation de l\'embedding...');
        embed();
      } else {
        console.log('Container non trouvé, nouvelle tentative...');
        // Réessayer après un court délai, mais seulement quelques fois
        checkContainerTimeout = setTimeout(checkContainer, 100);
      }
    };

    // Commencer la vérification
    checkContainer();

    // Nettoyage lors du démontage du composant
    return () => {
      mounted = false;
      isInitializingRef.current = false;
      
      if (checkContainerTimeout) {
        clearTimeout(checkContainerTimeout);
      }

      if (currentInstance) {
        currentInstance.unmount();
        currentInstance = null;
      }

      if (embedInstanceRef.current) {
        embedInstanceRef.current.unmount();
        embedInstanceRef.current = null;
      }
    };
  }, [dashboardId, getToken, height, supersetDomain]);



  // Placeholder de développement (affiché si pas de configuration Superset)
  const renderPlaceholder = () => (
    <div className="absolute inset-0 flex flex-col items-center justify-center bg-gray-50 dark:bg-gray-800 rounded-lg border-2 border-dashed border-gray-300">
      <div className="text-center space-y-4 p-8">
        <div className="w-16 h-16 bg-primary/10 rounded-lg flex items-center justify-center mx-auto">
          <ExternalLink className="w-8 h-8 text-primary" />
        </div>
        
        <div className="space-y-2">
          <h3 className={fontClasses.heading.h3}>
            {tPlaceholder('title')}
          </h3>
          <p className={fontClasses.body.base}>
            {title || tPlaceholder('dashboardLabel', { id: dashboardId })}
          </p>
        </div>

        <div className="bg-white dark:bg-dark-card rounded-lg p-4 text-left max-w-md">
          <h4 className={fontClasses.heading.h5}>
            {tPlaceholder('configRequired')}
          </h4>
          <ul className="mt-2 space-y-1 text-sm text-text-secondary">
            <li>• {tPlaceholder('supersetUrl', { url: supersetDomain })}</li>
            <li>• {tPlaceholder('dashboardId', { id: dashboardId })}</li>
            <li>• {tPlaceholder('authTokenRequired')}</li>
            <li>• {tPlaceholder('corsRequired')}</li>
          </ul>
        </div>

        <div className="flex flex-wrap gap-2 justify-center">
          <button
            onClick={() => window.open(`${supersetDomain}/superset/dashboard/${dashboardId}/`, '_blank')}
            className={`${fontClasses.ui.button} px-4 py-2 bg-primary text-white rounded hover:bg-primary-dark transition-colors`}
          >
            {tPlaceholder('openInSuperset')}
          </button>
          
        </div>
      </div>
    </div>
  );

  // Détermine si on doit utiliser le vrai embedding ou le placeholder
  const shouldUseRealEmbed = process.env.NEXT_PUBLIC_SUPERSET_URL && 
                            process.env.NEXT_PUBLIC_SUPERSET_URL !== 'https://your-superset-instance.com';


  // Interface d'erreur
  if (error) {
    const isAuthError = error.toLowerCase().includes('authentification') || 
                        error.toLowerCase().includes('authentication') ||
                        error.toLowerCase().includes('token');
    
    return (
      <div 
        className="flex items-center justify-center bg-red-50 dark:bg-red-900/20 rounded-lg border border-red-200"
        style={{ height, width }}
      >
        <div className="text-center space-y-3 p-6 max-w-md">
          <AlertCircle className="w-8 h-8 text-red-500 mx-auto" />
          <div>
            <p className={`${fontClasses.body.base} text-red-700 dark:text-red-300`}>
              {tError('title')}
            </p>
            <p className={`${fontClasses.body.small} text-red-600 dark:text-red-400 mt-1`}>
              {error}
            </p>
            {isAuthError && (
              <div className="mt-4 p-3 bg-yellow-50 dark:bg-yellow-900/20 rounded border border-yellow-200">
                <p className={`${fontClasses.body.small} text-yellow-800 dark:text-yellow-200 text-left`}>
                  <strong>{tError('checks')}</strong>
                </p>
                <ul className={`${fontClasses.body.small} text-yellow-700 dark:text-yellow-300 mt-2 text-left list-disc list-inside space-y-1`}>
                  <li>{tError('check1')}</li>
                  <li>{tError('check2')}</li>
                  <li>{tError('check3')}</li>
                  <li>{tError('check4')}</li>
                </ul>
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-2 justify-center">
            <button
              onClick={() => {
                // Invalider le cache et réessayer
                tokenCacheRef.current = null;
                window.location.reload();
              }}
              className={`${fontClasses.ui.buttonSmall} px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700 transition-colors flex items-center gap-2`}
            >
              <RefreshCw className="w-4 h-4" />
              {tError('retry')}
            </button>
            <button
              onClick={() => window.open(`${supersetDomain}/superset/dashboard/${dashboardId}/`, '_blank')}
              className={`${fontClasses.ui.buttonSmall} px-4 py-2 border border-red-300 text-red-700 rounded hover:bg-red-50 transition-colors flex items-center gap-2`}
            >
              <ExternalLink className="w-4 h-4" />
              {tError('openInSuperset')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Rendu principal
  return (
    <div style={{ height, width }} className="relative">
      {/* Container toujours présent pour éviter les problèmes de ref */}
      <div 
        ref={containerRef} 
        className="w-full h-full rounded-lg overflow-hidden border bg-white dark:bg-dark-card"
        style={{ display: shouldUseRealEmbed ? 'block' : 'none' }}
      />
      
      {/* Overlay de chargement */}
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center bg-gray-50 dark:bg-gray-800 rounded-lg border">
          <div className="text-center space-y-3">
            <BrandSpinner size="lg" className="mx-auto block" />
            <p className={`${fontClasses.body.base} text-gray-600 dark:text-gray-300`}>
              Chargement du dashboard...
            </p>
          </div>
        </div>
      )}

      {/* Placeholder mode développement */}
      {!shouldUseRealEmbed && !loading && renderPlaceholder()}
    </div>
  );
}

/**
 * Hook pour gérer l'état d'embedding Superset
 */
export function useSuperset(dashboardId: string) {
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Vérifier la disponibilité de Superset
    const checkSuperset = async () => {
      try {
        // TODO: Ping Superset pour vérifier la disponibilité
        setIsReady(true);
      } catch (err) {
        setError('Superset non disponible');
      }
    };

    checkSuperset();
  }, [dashboardId]);

  return { isReady, error };
}
