'use client';

import { useEffect, useState } from 'react';
import { getClientInfo, type ClientInfo } from '@/lib/client-info';

export type UserIPInfo = ClientInfo;

/** Adresse IPv4, opérateur et ville du visiteur ; null pendant le chargement. */
export function useUserIP() {
  const [ipInfo, setIpInfo] = useState<UserIPInfo | null>(null);
  useEffect(() => {
    let alive = true;
    getClientInfo().then((info) => alive && setIpInfo(info));
    return () => {
      alive = false;
    };
  }, []);
  return { ipInfo, loading: ipInfo === null };
}
