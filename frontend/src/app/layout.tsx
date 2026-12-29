import './globals.css';

// <html> et <body> sont posés par app/[locale]/layout.tsx, qui connaît la langue
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return children;
}
