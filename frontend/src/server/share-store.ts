/** Stockage S3 (MinIO, RustFS…) des partages de tests de débit. Côté serveur uniquement. */
import 'server-only';
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutBucketLifecycleConfigurationCommand,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from '@aws-sdk/client-s3';
import { randomUUID } from 'node:crypto';
import { parseStoredShare, type ShareInput, type StoredShare } from '@/lib/share-schema';
import { UUID_V4 } from '@/lib/uuid';

const DAY_MS = 24 * 3600_000;
const BUCKET = process.env.MINIO_BUCKET_NAME || 'speedtest-shares';
const days = Number.parseInt(process.env.SHARE_EXPIRATION_DAYS ?? '', 10);
const EXPIRATION_DAYS = days >= 1 && days <= 365 ? days : 30;
// « images/ » : captures des versions précédentes, plus créées aujourd'hui, purgées comme le reste
const PREFIXES = ['metadata/', 'images/'];

export class ShareStorageError extends Error {}

let client: S3Client | null = null;

function s3(): S3Client {
  const accessKeyId = process.env.MINIO_ACCESS_KEY;
  const secretAccessKey = process.env.MINIO_SECRET_KEY;
  // pas de repli sur le compte administrateur du stockage
  if (!accessKeyId || !secretAccessKey) throw new ShareStorageError('MINIO_ACCESS_KEY / MINIO_SECRET_KEY absents');
  client ??= new S3Client({
    endpoint: process.env.MINIO_ENDPOINT || 'http://minio:9000',
    region: 'us-east-1',
    credentials: { accessKeyId, secretAccessKey },
    forcePathStyle: true,
    maxAttempts: 2,
    requestHandler: { requestTimeout: 8000, connectionTimeout: 3000 },
  });
  return client;
}

const key = (id: string) => `metadata/${id}.json`;
const isMissingBucket = (e: unknown) => e instanceof S3ServiceException && e.name === 'NoSuchBucket';
const isMissing = (e: unknown) => e instanceof S3ServiceException && (e.name === 'NoSuchKey' || e.$metadata.httpStatusCode === 404);

/** Erreur du stockage journalisée sans adresse ni identifiant. */
function fail(action: string, error: unknown): never {
  if (error instanceof ShareStorageError) {
    console.error(`partage : ${action} : ${error.message}`);
    throw error;
  }
  const name = error instanceof Error ? error.name : 'erreur';
  console.error(`partage : ${action} : ${name}`);
  throw new ShareStorageError(name);
}

export async function createShare(input: ShareInput): Promise<{ id: string; expiresAt: string }> {
  const id = randomUUID();
  const now = Date.now();
  const share: StoredShare = {
    ...input,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + EXPIRATION_DAYS * DAY_MS).toISOString(),
  };
  const put = () => s3().send(new PutObjectCommand({ Bucket: BUCKET, Key: key(id), Body: JSON.stringify(share), ContentType: 'application/json' }));
  try {
    try {
      await put();
    } catch (error) {
      if (!isMissingBucket(error)) throw error;
      await s3().send(new CreateBucketCommand({ Bucket: BUCKET }));
      await put();
    }
  } catch (error) {
    fail('enregistrement', error);
  }
  void purgeDaily();
  return { id, expiresAt: share.expiresAt };
}

/** Partage lisible, « expired », ou null s'il n'existe pas. Une panne du stockage lève ShareStorageError. */
export async function getShare(id: string): Promise<StoredShare | 'expired' | null> {
  if (!UUID_V4.test(id)) return null;
  let share: StoredShare | null;
  try {
    const r = await s3().send(new GetObjectCommand({ Bucket: BUCKET, Key: key(id) }));
    const body = await r.Body?.transformToString();
    share = body ? parseStoredShare(JSON.parse(body)) : null;
  } catch (error) {
    if (isMissing(error)) return null;
    if (error instanceof SyntaxError) return null;
    fail('lecture', error);
  }
  if (!share) return null;
  return Date.parse(share.expiresAt) > Date.now() ? share : 'expired';
}

let lastPurge = 0;

/** Supprime les partages périmés : règle du stockage si possible, et passage quotidien au fil des partages. */
async function purgeDaily() {
  if (Date.now() - lastPurge < DAY_MS) return;
  lastPurge = Date.now();
  // un jour de marge : l'horloge du stockage peut différer
  const limit = Date.now() - (EXPIRATION_DAYS + 1) * DAY_MS;
  try {
    await s3().send(
      new PutBucketLifecycleConfigurationCommand({
        Bucket: BUCKET,
        LifecycleConfiguration: {
          Rules: [{ ID: 'expiration-partages', Status: 'Enabled', Filter: { Prefix: '' }, Expiration: { Days: EXPIRATION_DAYS + 1 } }],
        },
      }),
    );
  } catch {
    // droit absent ou fonction non prise en charge : la purge ci-dessous suffit
  }
  try {
    for (const Prefix of PREFIXES) {
      let token: string | undefined;
      do {
        const page = await s3().send(new ListObjectsV2Command({ Bucket: BUCKET, Prefix, ContinuationToken: token }));
        for (const o of page.Contents ?? []) {
          if (o.Key && o.LastModified && o.LastModified.getTime() < limit) {
            await s3().send(new DeleteObjectCommand({ Bucket: BUCKET, Key: o.Key }));
          }
        }
        token = page.NextContinuationToken;
      } while (token);
    }
  } catch (error) {
    console.error(`partage : purge : ${error instanceof Error ? error.name : 'erreur'}`);
  }
}
