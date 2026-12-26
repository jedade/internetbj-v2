/**
 * API Route pour uploader une image Speedtest vers MinIO
 * POST /api/speedtest/share/upload
 */

import { NextRequest, NextResponse } from 'next/server';
import { uploadSpeedtestImage } from '@/lib/minio-service';
import { ShareUploadResponse, ShareError } from '@/types/share';
import { SpeedTestResults } from '@/lib/speedtest-net-service';

// Taille maximale de l'image (5MB)
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

/**
 * POST /api/speedtest/share/upload
 * 
 * Reçoit une image en base64 et les résultats du test, puis upload vers MinIO
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { imageBase64, results } = body;

    // Validation des données
    if (!imageBase64 || typeof imageBase64 !== 'string') {
      const error: ShareError = {
        success: false,
        error: 'INVALID_IMAGE',
        message: 'Image base64 requise',
      };
      return NextResponse.json(error, { status: 400 });
    }

    if (!results) {
      const error: ShareError = {
        success: false,
        error: 'INVALID_RESULTS',
        message: 'Résultats du test requis',
      };
      return NextResponse.json(error, { status: 400 });
    }

    // Convertir base64 en Buffer
    let imageBuffer: Buffer;
    try {
      // Supprimer le préfixe data:image/png;base64, si présent
      const base64Data = imageBase64.replace(/^data:image\/\w+;base64,/, '');
      imageBuffer = Buffer.from(base64Data, 'base64');
    } catch (error) {
      const shareError: ShareError = {
        success: false,
        error: 'INVALID_BASE64',
        message: 'Format base64 invalide',
      };
      return NextResponse.json(shareError, { status: 400 });
    }

    // Vérifier la taille de l'image
    if (imageBuffer.length > MAX_IMAGE_SIZE) {
      const error: ShareError = {
        success: false,
        error: 'IMAGE_TOO_LARGE',
        message: `Image trop grande (max ${MAX_IMAGE_SIZE / 1024 / 1024}MB)`,
      };
      return NextResponse.json(error, { status: 400 });
    }

    // Valider les résultats
    const speedtestResults: SpeedTestResults = {
      ping: results.ping,
      jitter: results.jitter || 0,
      download: results.download,
      upload: results.upload,
      server: results.server,
      client: results.client,
      timestamp: new Date(results.timestamp || Date.now()),
      testId: results.testId || '',
    };

    // Upload vers MinIO
    const { id, shareUrl, expiresAt } = await uploadSpeedtestImage(
      imageBuffer,
      speedtestResults
    );

    // Construire l'URL complète de partage
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 
                    (request.headers.get('origin') || 'http://localhost:3000');
    const fullShareUrl = `${baseUrl}${shareUrl}`;

    const response: ShareUploadResponse = {
      success: true,
      id,
      shareUrl: fullShareUrl,
      expiresAt,
      message: 'Image uploadée avec succès',
    };

    return NextResponse.json(response, { status: 200 });
  } catch (error) {
    console.error('Erreur lors de l\'upload:', error);
    
    const shareError: ShareError = {
      success: false,
      error: 'UPLOAD_ERROR',
      message: error instanceof Error ? error.message : 'Erreur lors de l\'upload',
    };
    
    return NextResponse.json(shareError, { status: 500 });
  }
}

// Gérer les requêtes OPTIONS pour CORS
export async function OPTIONS() {
  return new NextResponse(null, {
    status: 200,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  });
}

