import * as z from 'zod';

import { highestVersion } from '@/lib/versions';

export const TAGS_URL =
  'https://hub.docker.com/v2/repositories/victorcastro/aptum/tags?page_size=100';

const TIMEOUT_MS = 5_000;
const CACHE_TTL_MS = 60 * 60 * 1000;

const tagsSchema = z.object({ results: z.array(z.object({ name: z.string() })) });

let cached: { version: string | null; until: number } | null = null;
let pending: Promise<string | null> | null = null;

export function resetLatestVersionCache(): void {
  cached = null;
  pending = null;
}

async function readLatestVersion(): Promise<string | null> {
  const response = await fetch(TAGS_URL, {
    cache: 'no-store',
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  if (!response.ok) throw new Error(`Docker Hub answered ${response.status}`);
  const { results } = tagsSchema.parse(await response.json());
  const version = highestVersion(results.map((tag) => tag.name));
  cached = { version, until: Date.now() + CACHE_TTL_MS };
  return version;
}

export function checkLatestVersion(): Promise<string | null> {
  pending ??= readLatestVersion().finally(() => {
    pending = null;
  });
  return pending;
}

export async function latestVersion(): Promise<string | null> {
  if (cached && Date.now() < cached.until) return cached.version;
  try {
    return await checkLatestVersion();
  } catch (error) {
    console.warn('[updates] could not look for a new version', error);
    cached = { version: cached?.version ?? null, until: Date.now() + CACHE_TTL_MS };
    return cached.version;
  }
}
