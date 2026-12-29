import { notFound } from 'next/navigation';

/** Adresse inconnue : page 404 du site, dans la bonne langue. */
export default function UnknownPage() {
  notFound();
}
