/**
 * Types pour le partage de résultats Speedtest
 */

import { SpeedTestResults } from '@/lib/speedtest-net-service';

/**
 * Métadonnées stockées dans MinIO pour un partage
 */
export interface SpeedtestShareMetadata {
  id: string;
  results: SpeedTestResults;
  timestamp: string; // ISO 8601
  expiresAt: string; // ISO 8601
  imageUrl?: string; // URL présignée de l'image (optionnel)
}

/**
 * Réponse de l'API upload
 */
export interface ShareUploadResponse {
  success: boolean;
  id: string;
  shareUrl: string; // URL publique de partage (ex: /share/{id})
  expiresAt: string; // ISO 8601
  message?: string;
}

/**
 * Réponse de l'API get
 */
export interface ShareGetResponse {
  success: boolean;
  metadata: SpeedtestShareMetadata;
  imageUrl: string; // URL présignée de l'image
  expired?: boolean;
  message?: string;
}

/**
 * Erreur de partage
 */
export interface ShareError {
  success: false;
  error: string;
  message: string;
  code?: string;
}

