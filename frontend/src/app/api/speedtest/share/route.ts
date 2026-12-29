import { NextResponse, type NextRequest } from 'next/server';
import { shareInputSchema } from '@/lib/share-schema';
import { allow, clientKey } from '@/server/rate-limit';
import { createShare } from '@/server/share-store';

const MAX_BYTES = 4096;
const PER_HOUR = 10;

const refuse = (status: number, error: string) => NextResponse.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });

/** Un autre site ne peut pas créer de partage avec le navigateur d'un visiteur. */
function sameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  try {
    const { host } = new URL(origin);
    return host === request.headers.get('host') || origin === process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, '');
  } catch {
    return false;
  }
}

/** Lit le corps sans dépasser la taille permise, même si Content-Length est absent ou faux. */
async function readLimited(request: NextRequest): Promise<string | null> {
  const reader = request.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return Buffer.concat(chunks).toString('utf8');
    size += value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
}

/** Crée le partage public d'un test de débit. */
export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return refuse(403, 'forbidden');
  if (!request.headers.get('content-type')?.startsWith('application/json')) return refuse(415, 'unsupported');
  if (!allow(`share:${clientKey(request.headers)}`, PER_HOUR)) return refuse(429, 'too_many');

  const body = await readLimited(request);
  if (body === null) return refuse(413, 'too_large');
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return refuse(400, 'invalid');
  }
  const parsed = shareInputSchema.safeParse(json);
  if (!parsed.success) return refuse(400, 'invalid');

  try {
    return NextResponse.json(await createShare(parsed.data), { status: 201, headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return refuse(503, 'storage');
  }
}
