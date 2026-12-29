'use client';

/** Dernier recours : le cadre du site lui-même n'a pas pu s'afficher (ni styles, ni traductions ici). */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="fr">
      <body style={{ fontFamily: 'system-ui, sans-serif', minHeight: '100dvh', margin: 0, display: 'grid', placeItems: 'center', textAlign: 'center' }}>
        <title>Internet.bj</title>
        <div>
          <h1>Une erreur est survenue</h1>
          <p lang="en">Something went wrong</p>
          <button type="button" onClick={() => retry()} style={{ padding: '12px 24px', fontSize: 16, cursor: 'pointer' }}>
            Réessayer / Try again
          </button>
        </div>
      </body>
    </html>
  );
}
