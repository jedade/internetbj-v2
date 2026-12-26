/**
 * Composant de test de vitesse Speedtest.net
 * Interface fidèle à l'original avec animation temps réel
 */

'use client';

import React from 'react';
import { SpeedTestInterface } from './speedtest-interface';

/**
 * Composant principal utilisant l'interface Speedtest.net
 */
export const SpeedTestNet: React.FC = () => {
  return (
    <div className="w-full max-w-5xl mx-auto">
      <SpeedTestInterface className="w-full" />
    </div>
  );
};