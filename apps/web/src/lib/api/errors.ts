import { ApiError } from '@/lib/api/fetcher';
import { tooManyAttempts } from '@/lib/wait-time';

const STATUS_MESSAGES: Record<number, string> = {
  401: 'Your session has expired. Sign in again.',
  403: 'You do not have permission to do this.',
  404: 'This item no longer exists or is not available to you.',
  409: 'This change conflicts with the current data. Refresh and try again.',
  422: 'Some values are not valid. Review them and try again.'
};

const MISSING_PERMISSION = 'Missing permission:';

export function errorMessage(error: unknown, fallback = 'Something went wrong'): string {
  if (error instanceof ApiError) {
    if (error.status >= 500) return fallback;
    if (error.status === 429) return tooManyAttempts(error.retryAfterSeconds);
    if (error.status === 403 && error.message.startsWith(MISSING_PERMISSION)) {
      console.error(`[api] ${error.message}`);
      return STATUS_MESSAGES[403];
    }
    return error.message || STATUS_MESSAGES[error.status] || fallback;
  }
  if (error instanceof TypeError) return 'Network error. Check your connection and try again.';
  console.error('[api] Unexpected error', error);
  return fallback;
}

export function fieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError) || error.status !== 422) return {};
  const body = error.body;
  if (typeof body !== 'object' || body === null || !('detail' in body)) return {};
  if (!Array.isArray(body.detail)) return {};
  const errors: Record<string, string> = {};
  for (const item of body.detail as unknown[]) {
    if (typeof item !== 'object' || item === null) continue;
    const { loc, msg } = item as { loc?: unknown; msg?: unknown };
    if (!Array.isArray(loc) || typeof msg !== 'string') continue;
    const field = String(loc.at(-1) ?? '');
    if (field && !(field in errors)) errors[field] = msg;
  }
  return errors;
}
