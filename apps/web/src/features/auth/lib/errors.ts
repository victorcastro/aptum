import { INACTIVE_USER_DETAIL, INACTIVE_USER_MESSAGE } from '@/lib/api/fetcher';
import { tooManyAttempts } from '@/lib/wait-time';
import { SessionError } from '@/lib/auth/session-client';

export function authErrorMessage(error: unknown): string {
  if (error instanceof SessionError) {
    if (error.status === 403 && error.message === INACTIVE_USER_DETAIL) {
      return `${INACTIVE_USER_MESSAGE} Ask your administrator if you think this is a mistake.`;
    }
    if (error.status === 429) return tooManyAttempts(error.retryAfterSeconds);
    return error.message;
  }
  if (error instanceof TypeError) return 'Network error. Check your connection and try again.';
  console.error('[auth] Unexpected error', error);
  return 'Something went wrong. Try again.';
}
