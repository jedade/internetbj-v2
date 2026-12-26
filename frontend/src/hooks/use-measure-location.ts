'use client';

import { useCallback, useEffect, useState } from 'react';
import { measuresApi, type CommuneRef } from '@/lib/measures-api';
import { loadLocation, saveLocation, type MeasureLocation } from '@/lib/measure-client';

export type LocateError = 'denied' | 'unavailable' | 'outside' | null;

/** Position utilisée pour les mesures : GPS de l'appareil (avec accord) ou commune choisie. */
export function useMeasureLocation() {
  const [location, setLocation] = useState<MeasureLocation | null>(null);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<LocateError>(null);

  useEffect(() => {
    const sync = () => setLocation(loadLocation());
    sync();
    window.addEventListener('ibj-location', sync);
    return () => window.removeEventListener('ibj-location', sync);
  }, []);

  const requestPrecise = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setError('unavailable');
      return;
    }
    setLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        // arrondi à 0,01° (≈ 1 km) dès le navigateur : la position exacte ne quitte jamais l'appareil
        const lat = Math.round(pos.coords.latitude * 100) / 100;
        const lon = Math.round(pos.coords.longitude * 100) / 100;
        const accuracy = Math.max(pos.coords.accuracy ?? 0, 1000);
        try {
          const r = await measuresApi.locate(lat, lon);
          if (!r.in_benin) setError('outside');
          saveLocation({ source: 'gps', lat, lon, accuracy, commune: r.commune, at: Date.now() });
        } catch {
          saveLocation({ source: 'gps', lat, lon, accuracy, commune: null, at: Date.now() });
        } finally {
          setLocating(false);
        }
      },
      (err) => {
        setError(err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  }, []);

  const chooseCommune = useCallback((commune: CommuneRef) => {
    setError(null);
    saveLocation({ source: 'manual', commune, at: Date.now() });
  }, []);

  const clear = useCallback(() => saveLocation(null), []);

  return { location, locating, error, requestPrecise, chooseCommune, clear };
}
