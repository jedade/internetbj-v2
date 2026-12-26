/**
 * Composant de capture pour le partage de résultats Speedtest
 * Utilise des styles en ligne avec couleurs hexadécimales pour la compatibilité avec html2canvas.
 */

import React from 'react';
import { SpeedTestResults } from '@/lib/speedtest-net-service';
import { CalendarIcon, MapPinIcon } from 'lucide-react';

interface ShareCardForCaptureProps {
  results: SpeedTestResults;
  theme: 'light' | 'dark';
}

// Couleurs pré-définies pour éviter les fonctions CSS modernes (lab, etc.)
const lightThemeColors = {
  cardBg: '#ffffff',
  border: '#dad8d8',
  textPrimary: '#3d3d3d',
  textSecondary: '#686868',
  download: '#499bff',
  upload: '#ff8a58',
  ping: '#00B69B',
  pingBg: '#f0f0f0',
  jitterBg: '#f0f0f0',
  logo: '/Logo/White_theme/logo-with-powered.png',
};

const darkThemeColors = {
  cardBg: '#2a2a2a',
  border: '#4a4a4a',
  textPrimary: '#ffffff',
  textSecondary: '#a0a0a0',
  download: '#499bff',
  upload: '#ff8a58',
  ping: '#00B69B',
  pingBg: '#3a3a3a',
  jitterBg: '#3a3a3a',
  logo: '/Logo/Dark_theme/logo-with-powered.png',
};

export const ShareCardForCapture = React.forwardRef<HTMLDivElement, ShareCardForCaptureProps>(({ results, theme }, ref) => {
  const colors = theme === 'dark' ? darkThemeColors : lightThemeColors;

  return (
    <div
      ref={ref}
      style={{
        position: 'absolute',
        left: '-9999px',
        top: '0',
        width: '576px', // Largeur fixe pour la capture
        padding: '32px',
        borderRadius: '12px',
        backgroundColor: colors.cardBg,
        border: `1px solid ${colors.border}`,
        fontFamily: "'SF UI Display', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
        color: colors.textPrimary,
        boxSizing: 'border-box',
      }}
    >
      {/* Logo */}
      <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '24px' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={colors.logo}
          alt="InternetBJ"
          width={200}
          style={{ height: 'auto' }}
        />
      </div>

      {/* Résultats principaux */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px', marginBottom: '24px' }}>
        {/* Download */}
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '14px', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '8px', color: colors.textSecondary }}>
            📥 Download
          </div>
          <div style={{ fontSize: '48px', fontWeight: 'bold', marginBottom: '4px', color: colors.download }}>
            {results.download.toFixed(2)}
          </div>
          <div style={{ fontSize: '18px', color: colors.textSecondary }}>
            Mbps
          </div>
        </div>

        {/* Upload */}
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '14px', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '8px', color: colors.textSecondary }}>
            📤 Upload
          </div>
          <div style={{ fontSize: '48px', fontWeight: 'bold', marginBottom: '4px', color: colors.upload }}>
            {results.upload.toFixed(2)}
          </div>
          <div style={{ fontSize: '18px', color: colors.textSecondary }}>
            Mbps
          </div>
        </div>
      </div>

      {/* Ping et Jitter */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '24px' }}>
        <div style={{ padding: '12px', borderRadius: '8px', textAlign: 'center', backgroundColor: colors.pingBg }}>
          <div style={{ fontSize: '12px', textTransform: 'uppercase', marginBottom: '4px', color: colors.textSecondary }}>
            Ping
          </div>
          <div style={{ fontSize: '24px', fontWeight: 'bold', color: colors.ping }}>
            {results.ping} ms
          </div>
        </div>
        <div style={{ padding: '12px', borderRadius: '8px', textAlign: 'center', backgroundColor: colors.jitterBg }}>
          <div style={{ fontSize: '12px', textTransform: 'uppercase', marginBottom: '4px', color: colors.textSecondary }}>
            Jitter
          </div>
          <div style={{ fontSize: '24px', fontWeight: 'bold', color: colors.textPrimary }}>
            {results.jitter || 0} ms
          </div>
        </div>
      </div>

      {/* Informations serveur et client */}
      <div style={{ borderTop: `1px solid ${colors.border}`, paddingTop: '16px' }}>
        <div style={{ marginBottom: '12px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr auto', gap: '16px', fontSize: '14px', alignItems: 'center' }}>
            <div style={{ flexShrink: 0 }}>
              <span style={{ color: colors.textSecondary }}>Serveur:</span>
              <span style={{ marginLeft: '8px', fontWeight: 600, color: colors.textPrimary }}>
                {results.server?.name || 'N/A'}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: colors.textSecondary, justifyContent: 'center' }}>
              <CalendarIcon style={{ width: '16px', height: '16px', flexShrink: 0 }} />
              <span style={{ fontWeight: 600, color: colors.textPrimary }}>
                {new Date(results.timestamp).toLocaleDateString('fr-FR')}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', justifyContent: 'flex-end' }}>
              <MapPinIcon style={{ width: '16px', height: '16px', flexShrink: 0 }} />
              <span style={{ fontWeight: 600, color: colors.textPrimary, textAlign: 'right' }}>
                {results.client?.city || 'N/A'}, {results.client?.country || 'N/A'}
              </span>
            </div>
          </div>
        </div>
        {/* IP et ISP avec icône planète */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px' }}>
          <span style={{ fontSize: '16px' }}>🌐</span>
          <div>
            <div style={{ fontWeight: 600, color: colors.textPrimary, fontSize: '14px' }}>
              {results.client?.isp || 'N/A'}
            </div>
            <div style={{ fontSize: '12px', fontFamily: 'monospace', color: colors.textSecondary }}>
              {results.client?.ip || 'N/A'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});

ShareCardForCapture.displayName = 'ShareCardForCapture';
