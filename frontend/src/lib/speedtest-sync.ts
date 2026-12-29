/** Envoi des tests de débit à l'API. Un test renvoyé ne compte qu'une fois (`client_ref`). */
import { ApiError } from '@/lib/api-config';
import { submitAt } from '@/lib/measure-client';
import { pendingTests, setSyncState } from '@/lib/speed-test-history';

let running: Promise<void> | null = null;

async function sendAll() {
  // liste relue à chaque tour : un test terminé pendant l'envoi part aussi
  for (let item = pendingTests()[0]; item; item = pendingTests()[0]) {
    try {
      await submitAt(
        {
          kind: 'speed',
          client_ref: item.id,
          measured_at: item.timestamp.toISOString(),
          download_mbps: item.download,
          upload_mbps: item.upload,
          ping_ms: item.ping,
          jitter_ms: item.jitter,
          server: item.server.slice(0, 160),
          results: {},
        },
        item.place!,
      );
      setSyncState(item.id, 'sent');
    } catch (error) {
      const status = error instanceof ApiError ? error.status : 0;
      // refus définitif : inutile d'insister ; sinon (réseau, serveur, limite) on réessaiera à la prochaine visite
      if (status < 400 || status >= 500 || status === 408 || status === 429) return;
      setSyncState(item.id, 'rejected');
    }
  }
}

export function syncPendingTests(): Promise<void> {
  running ??= sendAll().finally(() => {
    running = null;
  });
  return running;
}
