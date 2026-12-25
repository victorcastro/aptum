const DEFAULT_API_URL = 'http://127.0.0.1:8000';
const GA_ID_PATTERN = /^[A-Z0-9-]{1,40}$/i;

export type AppUrlSource = 'configured' | 'missing' | 'invalid';

export function apiUrl(): string {
  return (process.env.API_URL?.trim() || DEFAULT_API_URL).replace(/\/+$/, '');
}

function parseAppUrl(): { source: AppUrlSource; url: URL | null } {
  const value = process.env.APP_URL?.trim();
  if (!value) return { source: 'missing', url: null };
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' || url.protocol === 'http:') return { source: 'configured', url };
  } catch {
    return { source: 'invalid', url: null };
  }
  return { source: 'invalid', url: null };
}

export function appUrlSource(): AppUrlSource {
  return parseAppUrl().source;
}

export function isHttpsRequest({ headers }: Pick<Request, 'headers'>): boolean {
  const { url } = parseAppUrl();
  if (url) return url.protocol === 'https:';
  const forwarded = headers.get('x-forwarded-proto')?.split(',')[0];
  return forwarded?.trim().toLowerCase() === 'https';
}

export function analyticsId(): string {
  const value = process.env.GA_ID?.trim() ?? '';
  return GA_ID_PATTERN.test(value) ? value : '';
}

export function updateCheckEnabled(): boolean {
  return process.env.UPDATE_CHECK?.trim().toLowerCase() !== 'false';
}
