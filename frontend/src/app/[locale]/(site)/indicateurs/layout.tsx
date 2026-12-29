import { pageMetadata } from '@/lib/metadata';

type Props = { children: React.ReactNode; params: Promise<{ locale: string }> };

export const generateMetadata = ({ params }: Props) => pageMetadata(params, 'indicators', '/indicateurs');

export default function Layout({ children }: Props) {
  return children;
}
