/**
 * Lightweight, atomic JSON file persistence for single-node / self-hosted runtimes
 * when Vercel KV (KV_REST_API_URL / KV_REST_API_TOKEN) is not configured.
 *
 * Automatically disabled in:
 * - Browser runtimes
 * - Test runs (VITEST / NODE_ENV=test)
 * - Read-only serverless deployments (VERCEL=1)
 */

import fs from 'fs';
import path from 'path';

const SAFE_NAME_RE = /^[a-z0-9_-]{1,48}$/;
const BASE_DIR = path.resolve(process.cwd(), 'data', 'runtime-store');

const writeQueues = new Map<string, Promise<void>>();

export interface PersistenceStatus {
  mode: 'kv' | 'local_disk' | 'ephemeral_memory';
  kvConfigured: boolean;
  localDiskEnabled: boolean;
  durableInProduction: boolean;
  warning: string | null;
}

export function isKvConfigured(): boolean {
  if (typeof process === 'undefined') return false;
  return Boolean(process.env.KV_REST_API_URL?.trim() && process.env.KV_REST_API_TOKEN?.trim());
}

export function isProductionRuntime(): boolean {
  if (typeof process === 'undefined') return false;
  return (
    process.env.NODE_ENV === 'production' ||
    process.env.VERCEL === '1' ||
    process.env.VERCEL === 'true' ||
    Boolean(process.env.K_SERVICE)
  );
}

export function isLocalDiskPersistenceEnabled(): boolean {
  if (typeof process === 'undefined' || !process.versions?.node) return false;
  if (process.env.VITEST || process.env.NODE_ENV === 'test') return false;
  if (process.env.VERCEL === '1' || process.env.VERCEL === 'true') return false;
  if (process.env.DISABLE_LOCAL_PERSISTENCE === 'true') return false;
  return true;
}

export function getPersistenceStatus(): PersistenceStatus {
  const kvConfigured = isKvConfigured();
  const localDiskEnabled = isLocalDiskPersistenceEnabled();
  const inProd = isProductionRuntime();

  if (kvConfigured) {
    return {
      mode: 'kv',
      kvConfigured: true,
      localDiskEnabled,
      durableInProduction: true,
      warning: null,
    };
  }

  if (localDiskEnabled) {
    return {
      mode: 'local_disk',
      kvConfigured: false,
      localDiskEnabled: true,
      durableInProduction: false,
      warning: inProd
        ? 'KV_REST_API_URL / KV_REST_API_TOKEN تنظیم نشده است؛ ذخیره‌سازی محلی فایل در کانتینرهای بی‌حالت و چندنمونه‌ای ناپایدار است.'
        : null,
    };
  }

  return {
    mode: 'ephemeral_memory',
    kvConfigured: false,
    localDiskEnabled: false,
    durableInProduction: false,
    warning: inProd
      ? 'هیچ ذخیره‌سازی پایداری (KV/Redis) در محیط Production فعال نیست؛ داده‌ها با ری‌استارت از بین می‌روند.'
      : null,
  };
}

function resolveStoreFilePath(storeName: string): string | null {
  if (!SAFE_NAME_RE.test(storeName)) {
    throw new Error(`Invalid persistence store name: ${storeName}`);
  }
  const resolved = path.resolve(BASE_DIR, `${storeName}.json`);
  if (!resolved.startsWith(BASE_DIR + path.sep)) {
    throw new Error('Persistence path escapes runtime-store directory');
  }
  return resolved;
}

export function loadLocalStore<T>(storeName: string, fallback: T): T {
  if (!isLocalDiskPersistenceEnabled()) return fallback;
  try {
    const filePath = resolveStoreFilePath(storeName);
    if (!filePath || !fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    if (!raw.trim()) return fallback;
    return JSON.parse(raw) as T;
  } catch (err) {
    console.warn(`[LocalPersistence] Failed to load "${storeName}", using fallback:`, err);
    return fallback;
  }
}

export function saveLocalStore(storeName: string, data: unknown): void {
  if (!isLocalDiskPersistenceEnabled()) return;
  let filePath: string | null = null;
  try {
    filePath = resolveStoreFilePath(storeName);
  } catch (err) {
    console.warn(`[LocalPersistence] Invalid store "${storeName}":`, err);
    return;
  }
  if (!filePath) return;

  const targetPath = filePath;
  const serialized = JSON.stringify(data);
  const prev = writeQueues.get(storeName) || Promise.resolve();

  const next = prev
    .then(async () => {
      await fs.promises.mkdir(BASE_DIR, { recursive: true });
      const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
      if (!path.resolve(tmpPath).startsWith(BASE_DIR + path.sep)) return;
      await fs.promises.writeFile(tmpPath, serialized, 'utf8');
      await fs.promises.rename(tmpPath, targetPath);
    })
    .catch((err) => {
      console.warn(`[LocalPersistence] Failed to persist "${storeName}":`, err);
    });

  writeQueues.set(storeName, next);
}
