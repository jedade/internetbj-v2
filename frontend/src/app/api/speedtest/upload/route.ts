/**
 * API route pour les tests de vitesse d'upload
 */

import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const startTime = Date.now();
    
    // Lire le body de la requête (données de test)
    const body = await request.arrayBuffer();
    const receivedBytes = body.byteLength;
    
    const endTime = Date.now();
    const duration = (endTime - startTime) / 1000; // en secondes
    
    // Calculer la vitesse
    const bitsReceived = receivedBytes * 8;
    const speedBps = bitsReceived / duration;
    const speedMbps = speedBps / (1024 * 1024);
    
    console.log(`Test d'upload: ${receivedBytes} bytes reçus en ${duration}s = ${speedMbps.toFixed(2)} Mbps`);
    
    return NextResponse.json({
      success: true,
      receivedBytes,
      duration,
      speedMbps: Math.round(speedMbps * 100) / 100,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    console.error('Erreur lors du test d\'upload:', error);
    
    return NextResponse.json(
      { 
        success: false, 
        error: 'Erreur lors du test d\'upload',
        details: error instanceof Error ? error.message : 'Erreur inconnue'
      },
      { status: 500 }
    );
  }
}

// Gérer les requêtes OPTIONS pour CORS
export async function OPTIONS() {
  return new NextResponse(null, {
    status: 200,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Content-Length',
    },
  });
}
