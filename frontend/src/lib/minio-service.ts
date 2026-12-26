/**
 * Service MinIO pour le stockage des images de partage Speedtest
 * Utilise @aws-sdk/client-s3 compatible avec MinIO
 */

import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  ListObjectsV2Command,
  HeadBucketCommand,
  CreateBucketCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomUUID } from 'crypto';
import { SpeedtestShareMetadata } from '@/types/share';
import { SpeedTestResults } from '@/lib/speedtest-net-service';

// Configuration MinIO depuis les variables d'environnement
const MINIO_CONFIG = {
  endpoint: process.env.MINIO_ENDPOINT || 'http://minio:9000',
  port: parseInt(process.env.MINIO_PORT || '9000', 10),
  // aucun identifiant par défaut : sans variables, l'envoi échoue au lieu d'utiliser minioadmin
  accessKey: process.env.MINIO_ACCESS_KEY || process.env.MINIO_ROOT_USER || '',
  secretKey: process.env.MINIO_SECRET_KEY || process.env.MINIO_ROOT_PASSWORD || '',
  bucketName: process.env.MINIO_BUCKET_NAME || 'speedtest-shares',
  useSSL: process.env.MINIO_USE_SSL === 'true',
  region: 'us-east-1', // MinIO nécessite une région
};

// Durée d'expiration par défaut (en jours)
const DEFAULT_EXPIRATION_DAYS = parseInt(process.env.SHARE_EXPIRATION_DAYS || '30', 10);

// Durée de validité des URLs présignées (en secondes) - 7 jours
const PRESIGNED_URL_EXPIRATION = 7 * 24 * 60 * 60;

// Client S3 configuré pour MinIO
const s3Client = new S3Client({
  endpoint: MINIO_CONFIG.endpoint,
  region: MINIO_CONFIG.region,
  credentials: {
    accessKeyId: MINIO_CONFIG.accessKey,
    secretAccessKey: MINIO_CONFIG.secretKey,
  },
  forcePathStyle: true, // Nécessaire pour MinIO
});

/**
 * Initialise le bucket s'il n'existe pas
 */
async function ensureBucketExists(): Promise<void> {
  try {
    // Vérifier si le bucket existe
    await s3Client.send(
      new HeadBucketCommand({
        Bucket: MINIO_CONFIG.bucketName,
      })
    );
  } catch (error: any) {
    // Si le bucket n'existe pas (erreur "NotFound"), le créer
    if (error.name === 'NotFound' || error.$metadata?.httpStatusCode === 404) {
      try {
        await s3Client.send(
          new CreateBucketCommand({
            Bucket: MINIO_CONFIG.bucketName,
          })
        );
        console.log(`Bucket "${MINIO_CONFIG.bucketName}" créé avec succès.`);
      } catch (createError) {
        console.error(`Erreur lors de la création du bucket "${MINIO_CONFIG.bucketName}":`, createError);
        throw createError;
      }
    } else {
      // Pour une autre erreur, la propager
      console.error('Erreur lors de la vérification du bucket:', error);
      throw error;
    }
  }
}

/**
 * Upload une image Speedtest vers MinIO avec ses métadonnées
 * @param imageBuffer Buffer de l'image PNG
 * @param results Résultats du test Speedtest
 * @returns ID généré et URL de partage
 */
export async function uploadSpeedtestImage(
  imageBuffer: Buffer,
  results: SpeedTestResults
): Promise<{ id: string; shareUrl: string; expiresAt: string }> {
  await ensureBucketExists();

  // Générer un ID unique
  const id = randomUUID();

  // Calculer la date d'expiration
  const timestamp = new Date();
  const expiresAt = new Date(timestamp);
  expiresAt.setDate(expiresAt.getDate() + DEFAULT_EXPIRATION_DAYS);

  // Créer les métadonnées
  const metadata: SpeedtestShareMetadata = {
    id,
    results,
    timestamp: timestamp.toISOString(),
    expiresAt: expiresAt.toISOString(),
  };

  // Upload de l'image
  const imageKey = `images/${id}.png`;
  await s3Client.send(
    new PutObjectCommand({
      Bucket: MINIO_CONFIG.bucketName,
      Key: imageKey,
      Body: imageBuffer,
      ContentType: 'image/png',
      Metadata: {
        'share-id': id,
        'expires-at': expiresAt.toISOString(),
      },
    })
  );

  // Upload des métadonnées JSON
  const metadataKey = `metadata/${id}.json`;
  await s3Client.send(
    new PutObjectCommand({
      Bucket: MINIO_CONFIG.bucketName,
      Key: metadataKey,
      Body: JSON.stringify(metadata),
      ContentType: 'application/json',
    })
  );

  // Générer l'URL de partage publique
  const shareUrl = `/share/${id}`;

  return {
    id,
    shareUrl,
    expiresAt: expiresAt.toISOString(),
  };
}

/**
 * Récupère les métadonnées d'un partage
 * @param id ID du partage
 * @returns Métadonnées du partage
 */
export async function getSpeedtestMetadata(id: string): Promise<SpeedtestShareMetadata | null> {
  try {
    const metadataKey = `metadata/${id}.json`;

    const command = new GetObjectCommand({
      Bucket: MINIO_CONFIG.bucketName,
      Key: metadataKey,
    });

    const response = await s3Client.send(command);

    if (!response.Body) {
      return null;
    }

    // Convertir le stream en string
    const chunks: Uint8Array[] = [];
    for await (const chunk of response.Body as any) {
      chunks.push(chunk);
    }
    const bodyString = Buffer.concat(chunks).toString('utf-8');

    const metadata: SpeedtestShareMetadata = JSON.parse(bodyString);

    // Vérifier l'expiration
    const now = new Date();
    const expiresAt = new Date(metadata.expiresAt);
    if (now > expiresAt) {
      return null; // Expiré
    }

    return metadata;
  } catch (error) {
    console.error('Erreur lors de la récupération des métadonnées:', error);
    return null;
  }
}

/**
 * Génère une URL présignée pour l'image
 * @param id ID du partage
 * @returns URL présignée valide pendant 7 jours
 */
export async function getSpeedtestImageUrl(id: string): Promise<string | null> {
  try {
    const imageKey = `images/${id}.png`;

    const command = new GetObjectCommand({
      Bucket: MINIO_CONFIG.bucketName,
      Key: imageKey,
    });

    const url = await getSignedUrl(s3Client, command, {
      expiresIn: PRESIGNED_URL_EXPIRATION,
    });

    return url;
  } catch (error) {
    console.error('Erreur lors de la génération de l\'URL présignée:', error);
    return null;
  }
}

/**
 * Supprime un partage (image + métadonnées)
 * @param id ID du partage
 */
export async function deleteSpeedtestShare(id: string): Promise<boolean> {
  try {
    const imageKey = `images/${id}.png`;
    const metadataKey = `metadata/${id}.json`;

    // Supprimer l'image
    await s3Client.send(
      new DeleteObjectCommand({
        Bucket: MINIO_CONFIG.bucketName,
        Key: imageKey,
      })
    );

    // Supprimer les métadonnées
    await s3Client.send(
      new DeleteObjectCommand({
        Bucket: MINIO_CONFIG.bucketName,
        Key: metadataKey,
      })
    );

    return true;
  } catch (error) {
    console.error('Erreur lors de la suppression du partage:', error);
    return false;
  }
}

/**
 * Nettoie les partages expirés (optionnel, à exécuter périodiquement)
 * @returns Nombre de partages supprimés
 */
export async function deleteExpiredShares(): Promise<number> {
  try {
    await ensureBucketExists();

    let deletedCount = 0;
    let continuationToken: string | undefined;

    do {
      // Lister tous les fichiers de métadonnées
      const listCommand = new ListObjectsV2Command({
        Bucket: MINIO_CONFIG.bucketName,
        Prefix: 'metadata/',
        ContinuationToken: continuationToken,
      });

      const listResponse = await s3Client.send(listCommand);
      const objects = listResponse.Contents || [];

      const now = new Date();

      // Vérifier chaque fichier de métadonnées
      for (const obj of objects) {
        if (!obj.Key) continue;

        try {
          const getCommand = new GetObjectCommand({
            Bucket: MINIO_CONFIG.bucketName,
            Key: obj.Key,
          });

          const response = await s3Client.send(getCommand);
          if (!response.Body) continue;

          // Lire les métadonnées
          const chunks: Uint8Array[] = [];
          for await (const chunk of response.Body as any) {
            chunks.push(chunk);
          }
          const bodyString = Buffer.concat(chunks).toString('utf-8');
          const metadata: SpeedtestShareMetadata = JSON.parse(bodyString);

          // Vérifier l'expiration
          const expiresAt = new Date(metadata.expiresAt);
          if (now > expiresAt) {
            // Supprimer le partage expiré
            await deleteSpeedtestShare(metadata.id);
            deletedCount++;
          }
        } catch (error) {
          console.error(`Erreur lors du traitement de ${obj.Key}:`, error);
        }
      }

      continuationToken = listResponse.NextContinuationToken;
    } while (continuationToken);

    return deletedCount;
  } catch (error) {
    console.error('Erreur lors du nettoyage des partages expirés:', error);
    return 0;
  }
}

