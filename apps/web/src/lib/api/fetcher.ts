import { API_PROXY_PATH } from '@/lib/api/constants';
import { DATABASE_UNAVAILABLE_DETAIL, SETUP_REQUIRED_DETAIL } from '@/lib/api/details';
import { bindAccount, getBoundAccount } from '@/lib/auth/account-binding';
import { ACCOUNT_HEADER, ACCOUNT_MISMATCH_DETAIL } from '@/lib/auth/constants';
import {
  endSession,
  leaveForPasswordChange,
  leaveForSetup,
  leaveForUnavailable,
  reloadForAccountChange
} from '@/lib/auth/session-client';
import { CURRENT_CV_PATH, CV_HEADER, CV_NOT_FOUND_DETAIL, isCvScoped } from '@/lib/cvs/constants';
import { getBoundCv, getCvGeneration, pinCv } from '@/lib/cvs/cv-binding';
import { leaveMissingCv } from '@/lib/cvs/leave-missing-cv';
import { parseCvId } from '@/lib/cvs/paths';
import { parseRetryAfter } from '@/lib/wait-time';

export const INACTIVE_USER_DETAIL = 'Inactive user';
export const INACTIVE_USER_MESSAGE = 'Your account has been deactivated.';
export const PASSWORD_CHANGE_DETAIL = 'Password change required';
export const PASSWORD_CHANGE_MESSAGE = 'Choose a new password to continue.';
export const ACCOUNT_CHANGED_MESSAGE = 'The active account changed in another tab.';
export const CV_GONE_MESSAGE = 'That CV is not available.';
export const CV_UNKNOWN_MESSAGE = 'Could not tell which CV is open. Try again.';

const CURRENT_USER_PATH = '/users/me';
const SAFE_METHODS = new Set(['GET', 'HEAD']);

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly body: unknown,
    readonly retryAfterSeconds: number | null = null
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

function messageFrom(body: unknown, fallback: string): string {
  if (typeof body !== 'object' || body === null || !('detail' in body)) return fallback;
  const { detail } = body;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) {
    const messages = detail
      .map((item: unknown) =>
        typeof item === 'object' && item !== null && 'msg' in item ? String(item.msg) : null
      )
      .filter((msg): msg is string => msg !== null);
    if (messages.length > 0) return messages.join('. ');
  }
  return fallback;
}

export function filenameFromDisposition(header: string | null): string | null {
  if (!header) return null;
  const match = /filename\s*=\s*(?:"([^"]+)"|([^;\s]+))/i.exec(header);
  const name = (match?.[1] ?? match?.[2])?.trim();
  return name ? name : null;
}

const FILE_CONTENT_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
];

async function parseBody(res: Response): Promise<unknown> {
  if (res.status === 204) return undefined;
  const contentType = res.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) return res.json();
  if (FILE_CONTENT_TYPES.some((type) => contentType.includes(type))) {
    const blob = await res.blob();
    const filename = filenameFromDisposition(res.headers.get('content-disposition'));
    return filename ? new File([blob], filename, { type: blob.type }) : blob;
  }
  return res.text();
}

function bodyId(body: unknown): number | null {
  return typeof body === 'object' && body !== null && 'id' in body && typeof body.id === 'number'
    ? body.id
    : null;
}

function bodyCvId(body: unknown): string | null {
  return typeof body === 'object' && body !== null && 'id' in body && typeof body.id === 'string'
    ? parseCvId(body.id)
    : null;
}

let pendingBinding: Promise<void> | null = null;

function ensureAccountBound(): Promise<void> {
  if (getBoundAccount() !== null) return Promise.resolve();
  pendingBinding ??= (async () => {
    try {
      const res = await fetch(`${API_PROXY_PATH}${CURRENT_USER_PATH}`);
      if (!res.ok) return;
      const id = bodyId(await res.json().catch(() => null));
      if (id !== null && getBoundAccount() === null) bindAccount(id);
    } catch (error) {
      console.error('[api] could not resolve the account of this tab', error);
    } finally {
      pendingBinding = null;
    }
  })();
  return pendingBinding;
}

let pendingCvBinding: Promise<void> | null = null;

function ensureCvBound(): Promise<void> {
  if (getBoundCv() !== null) return Promise.resolve();
  pendingCvBinding ??= (async () => {
    try {
      await apiFetch(CURRENT_CV_PATH);
      if (getBoundCv() === null) throw new ApiError(409, CV_UNKNOWN_MESSAGE, null);
    } finally {
      pendingCvBinding = null;
    }
  })();
  return pendingCvBinding;
}

function withCvHeader(options: RequestInit, cvId: string | null): RequestInit {
  if (cvId === null) return options;
  const headers = new Headers(options.headers);
  headers.set(CV_HEADER, cvId);
  return { ...options, headers };
}

function withAccountHeader(options?: RequestInit): RequestInit {
  const headers = new Headers(options?.headers);
  const bound = getBoundAccount();
  if (bound !== null) headers.set(ACCOUNT_HEADER, String(bound));
  return { ...options, headers };
}

export async function apiFetch<T>(url: string, options?: RequestInit): Promise<T> {
  const method = (options?.method ?? 'GET').toUpperCase();
  const scoped = isCvScoped(url);
  if (!SAFE_METHODS.has(method)) {
    await ensureAccountBound();
    if (scoped) await ensureCvBound();
  }
  const named = new Headers(options?.headers).has(CV_HEADER);
  const cvId = scoped && !named ? getBoundCv() : null;
  const generation = getCvGeneration();
  const res = await fetch(
    `${API_PROXY_PATH}${url}`,
    withCvHeader(withAccountHeader(options), cvId)
  );
  if (res.status === 401) {
    await endSession('expired');
    throw new ApiError(401, 'Your session has expired', null);
  }

  const body = await parseBody(res);
  if (res.status === 409 && messageFrom(body, '') === ACCOUNT_MISMATCH_DETAIL) {
    console.error(`[api] ${method} ${url} was sent for another account`);
    reloadForAccountChange(ACCOUNT_CHANGED_MESSAGE);
    throw new ApiError(409, ACCOUNT_CHANGED_MESSAGE, null);
  }
  if (res.ok && url === CURRENT_USER_PATH && getBoundAccount() === null) {
    const id = bodyId(body);
    if (id !== null) bindAccount(id);
  }
  if (res.ok && url === CURRENT_CV_PATH && !named) {
    const id = bodyCvId(body);
    if (id !== null) pinCv(id, generation);
  }
  if (res.status === 404 && cvId !== null && messageFrom(body, '') === CV_NOT_FOUND_DETAIL) {
    if (generation === getCvGeneration()) leaveMissingCv(CV_GONE_MESSAGE);
    throw new ApiError(404, CV_GONE_MESSAGE, null);
  }
  if (res.status === 403 && messageFrom(body, '') === INACTIVE_USER_DETAIL) {
    await endSession('inactive');
    throw new ApiError(403, INACTIVE_USER_MESSAGE, body);
  }
  if (res.status === 403 && messageFrom(body, '') === PASSWORD_CHANGE_DETAIL) {
    leaveForPasswordChange();
    throw new ApiError(403, PASSWORD_CHANGE_MESSAGE, body);
  }
  if (res.status === 503 && messageFrom(body, '') === SETUP_REQUIRED_DETAIL) leaveForSetup();
  if (res.status === 503 && messageFrom(body, '') === DATABASE_UNAVAILABLE_DETAIL) {
    leaveForUnavailable();
  }
  if (!res.ok) {
    if (res.status >= 500) {
      console.error(`[api] ${options?.method ?? 'GET'} ${url} responded ${res.status}`, body);
      throw new ApiError(res.status, '', body);
    }
    throw new ApiError(
      res.status,
      messageFrom(body, ''),
      body,
      parseRetryAfter(res.headers.get('retry-after'))
    );
  }
  return body as T;
}
