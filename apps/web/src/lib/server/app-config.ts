import { connection } from 'next/server';
import * as z from 'zod';

import { apiUrl } from './runtime-config';

const CONFIG_TIMEOUT_MS = 3_000;
export const DEFAULT_INSTALLATION_NAME = 'Aptum';

const appConfigSchema = z.object({ installation_name: z.string().trim().min(1) });

export async function installationName(): Promise<string> {
  await connection();
  try {
    const response = await fetch(`${apiUrl()}/app-config`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(CONFIG_TIMEOUT_MS)
    });
    if (!response.ok) return DEFAULT_INSTALLATION_NAME;
    const parsed = appConfigSchema.safeParse(await response.json().catch(() => null));
    return parsed.success ? parsed.data.installation_name : DEFAULT_INSTALLATION_NAME;
  } catch (error) {
    console.error('[app-config] the API is not reachable', error);
    return DEFAULT_INSTALLATION_NAME;
  }
}
