// Adresses hors des langues du site (fichier absent, par exemple) : ce cas n'a pas de cadre, on le pose ici.
export default function RootNotFound() {
  return (
    <html lang="fr">
      <body style={{ minHeight: '100dvh', margin: 0, display: 'grid', placeItems: 'center', textAlign: 'center' }}>
        <main>
          <h1>404</h1>
          <p>
            Page introuvable · <span lang="en">Page not found</span>
          </p>
          <p>
            {/* rechargement complet voulu : la langue est choisie à l'arrivée sur le site */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/">Internet.bj</a>
          </p>
        </main>
      </body>
    </html>
  );
}
