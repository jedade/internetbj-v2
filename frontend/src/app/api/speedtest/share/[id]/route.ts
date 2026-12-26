/**
 * API Route pour récupérer les métadonnées d'un partage Speedtest
 * GET /api/speedtest/share/[id]
 */

import { NextRequest, NextResponse } from 'next/server';
import { getSpeedtestMetadata, getSpeedtestImageUrl } from '@/lib/minio-service';
import { ShareGetResponse, ShareError } from '@/types/share';

/**
 * GET /api/speedtest/share/[id]
 * 
 * Récupère les métadonnées d'un partage et génère une URL présignée pour l'image
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    if (!id || typeof id !== 'string') {
      const error: ShareError = {
        success: false,
        error: 'INVALID_ID',
        message: 'ID de partage invalide',
      };
      return NextResponse.json(error, { status: 400 });
    }

    // Récupérer les métadonnées
    const metadata = await getSpeedtestMetadata(id);

    if (!metadata) {
      // Vérifier si c'est une expiration ou une erreur
      const error: ShareError = {
        success: false,
        error: 'SHARE_NOT_FOUND',
        message: 'Partage introuvable ou expiré',
      };
      return NextResponse.json(error, { status: 404 });
    }

    // Vérifier l'expiration
    const now = new Date();
    const expiresAt = new Date(metadata.expiresAt);
    if (now > expiresAt) {
      const error: ShareError = {
        success: false,
        error: 'SHARE_EXPIRED',
        message: 'Ce partage a expiré',
      };
      return NextResponse.json(error, { status: 410 }); // 410 Gone
    }

    // Générer l'URL présignée de l'image
    const imageUrl = await getSpeedtestImageUrl(id);

    if (!imageUrl) {
      const error: ShareError = {
        success: false,
        error: 'IMAGE_NOT_FOUND',
        message: 'Image introuvable',
      };
      return NextResponse.json(error, { status: 404 });
    }

    const response: ShareGetResponse = {
      success: true,
      metadata,
      imageUrl,
      expired: false,
    };

    return NextResponse.json(response, { status: 200 });
  } catch (error) {
    console.error('Erreur lors de la récupération du partage:', error);
    
    const shareError: ShareError = {
      success: false,
      error: 'FETCH_ERROR',
      message: error instanceof Error ? error.message : 'Erreur lors de la récupération',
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
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  });
}

