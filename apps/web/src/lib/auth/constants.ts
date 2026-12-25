export const SESSION_COOKIE = 'aptum_session';
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 14;

export const LOGIN_PATH = '/login';
export const FORGOT_PASSWORD_PATH = '/forgot-password';
export const CHANGE_PASSWORD_PATH = '/change-password';
export const SETUP_PATH = '/setup';
export const UNAVAILABLE_PATH = '/unavailable';
export const DASHBOARD_PATH = '/dashboard';
export const HOME_PATH = '/dashboard/cv';
export const SESSION_ENDPOINT = '/api/auth/session';
export const ACCOUNT_HEADER = 'X-Aptum-Account';
export const ACCOUNT_MISMATCH_DETAIL = 'Account mismatch';

const PLACEHOLDER_ORIGIN = 'http://aptum.invalid';

export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith('/')) return HOME_PATH;
  try {
    return new URL(next, PLACEHOLDER_ORIGIN).origin === PLACEHOLDER_ORIGIN ? next : HOME_PATH;
  } catch {
    return HOME_PATH;
  }
}

export function changePasswordPath(next: string): string {
  return `${CHANGE_PASSWORD_PATH}?next=${encodeURIComponent(next)}`;
}

export function unavailablePath(next: string): string {
  return `${UNAVAILABLE_PATH}?next=${encodeURIComponent(next)}`;
}
