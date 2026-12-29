import { AppShell } from '@/components/layout/app-shell';
import { pageMetadata } from '@/lib/metadata';

type Props = { children: React.ReactNode; params: Promise<{ locale: string }> };

export const generateMetadata = ({ params }: Props) => pageMetadata(params, 'home', '/');

/** Pages du site : menu et en-tête restent en place quand on change de page. */
export default function SiteLayout({ children }: Props) {
  return <AppShell>{children}</AppShell>;
}
