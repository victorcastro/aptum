import { hasUnsavedChanges } from '@/hooks/use-unsaved-changes';
import { DATABASE_UNAVAILABLE_DETAIL, SETUP_REQUIRED_DETAIL, detailOf } from '@/lib/api/details';
import { bindAccount, resetAccountBinding } from '@/lib/auth/account-binding';
import {
  CHANGE_PASSWORD_PATH,
  DASHBOARD_PATH,
  HOME_PATH,
  LOGIN_PATH,
  SESSION_ENDPOINT,
  SETUP_PATH,
  UNAVAILABLE_PATH,
  changePasswordPath,
  unavailablePath
} from '@/lib/auth/constants';
import { cvIdFromPath } from '@/lib/profile/paths';
import { bindProfile, resetProfileBinding } from '@/lib/profile/profile-binding';
import { getQueryClient } from '@/lib/query-client';
import { parseRetryAfter } from '@/lib/wait-time';

export type SessionEndReason = 'expired' | 'inactive' | 'signed-out';

export class SessionError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly retryAfterSeconds: number | null = null
  ) {
    super(message);
    this.name = 'SessionError';
  }
}

const CHANNEL_NAME = 'aptum-account';
const NOTICE_KEY = 'aptum_account_notice';

const UNSAVED_REPLY_TIMEOUT_MS = 300;

export type SessionUser = { id: number; email: string; must_change_password: boolean };
export type AccountMessage =
  | { type: 'activated'; id: number }
  | { type: 'signed-out' }
  | { type: 'unsaved-query'; requestId: string }
  | { type: 'unsaved-reply'; requestId: string; dirty: boolean };
type Envelope = AccountMessage & { from: string };
export type UnsavedTabs = { here: boolean; elsewhere: number };

function randomId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random()}`;
}

const TAB_ID = randomId();

function isEnvelope(data: unknown): data is Envelope {
  return (
    typeof data === 'object' &&
    data !== null &&
    'type' in data &&
    typeof data.type === 'string' &&
    'from' in data &&
    typeof data.from === 'string'
  );
}

function post(channel: BroadcastChannel, message: AccountMessage): void {
  const send = channel.postMessage.bind(channel);
  send({ ...message, from: TAB_ID });
}

function broadcast(message: AccountMessage): void {
  if (typeof BroadcastChannel === 'undefined') return;
  const channel = new BroadcastChannel(CHANNEL_NAME);
  post(channel, message);
  channel.close();
}

function listen(channel: BroadcastChannel, onMessage: (message: Envelope) => void): void {
  channel.addEventListener('message', (event: MessageEvent<unknown>) => {
    if (isEnvelope(event.data) && event.data.from !== TAB_ID) onMessage(event.data);
  });
}

export function subscribeToAccountChanges(onMessage: (message: AccountMessage) => void) {
  if (typeof BroadcastChannel === 'undefined') return () => undefined;
  const channel = new BroadcastChannel(CHANNEL_NAME);
  listen(channel, (message) => {
    if (message.type === 'unsaved-query') {
      post(channel, {
        type: 'unsaved-reply',
        requestId: message.requestId,
        dirty: hasUnsavedChanges()
      });
      return;
    }
    onMessage(message);
  });
  return () => channel.close();
}

export async function findUnsavedChanges(
  timeoutMs = UNSAVED_REPLY_TIMEOUT_MS
): Promise<UnsavedTabs> {
  const here = hasUnsavedChanges();
  if (typeof BroadcastChannel === 'undefined') return { here, elsewhere: 0 };
  const requestId = randomId();
  const dirtyTabs = new Set<string>();
  const channel = new BroadcastChannel(CHANNEL_NAME);
  listen(channel, (message) => {
    if (message.type === 'unsaved-reply' && message.requestId === requestId && message.dirty) {
      dirtyTabs.add(message.from);
    }
  });
  post(channel, { type: 'unsaved-query', requestId });
  await new Promise((resolve) => setTimeout(resolve, timeoutMs));
  channel.close();
  return { here, elsewhere: dirtyTabs.size };
}

export function unsavedChangesWarning({ here, elsewhere }: UnsavedTabs): string | null {
  const others =
    elsewhere === 1 ? 'another open tab' : elsewhere > 1 ? `${elsewhere} other open tabs` : '';
  if (here && others) return `This tab and ${others} have unsaved changes. They will be lost.`;
  if (here) return 'This tab has unsaved changes. They will be lost.';
  if (others) {
    return `${others.charAt(0).toUpperCase()}${others.slice(1)} ${elsewhere === 1 ? 'has' : 'have'} unsaved changes. They will be lost.`;
  }
  return null;
}

let changedOnThisLoad = false;

export function accountChangedOnThisLoad(): boolean {
  return changedOnThisLoad;
}

export function takeAccountNotice(): string | null {
  try {
    const notice = window.sessionStorage.getItem(NOTICE_KEY);
    window.sessionStorage.removeItem(NOTICE_KEY);
    if (notice !== null) changedOnThisLoad = true;
    return notice;
  } catch {
    return null;
  }
}

function leaveNotice(notice: string): void {
  try {
    if (window.sessionStorage.getItem(NOTICE_KEY) !== null) return;
    window.sessionStorage.setItem(NOTICE_KEY, notice);
  } catch {
    return;
  }
}

function isSessionUser(body: unknown): body is SessionUser {
  return (
    typeof body === 'object' &&
    body !== null &&
    'id' in body &&
    typeof body.id === 'number' &&
    'email' in body &&
    typeof body.email === 'string' &&
    'must_change_password' in body &&
    typeof body.must_change_password === 'boolean'
  );
}

const SIGN_IN_FAILED = 'Could not sign in. Try again.';

export async function signIn(credentials: {
  email: string;
  password: string;
}): Promise<SessionUser> {
  const res = await fetch(SESSION_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(credentials)
  });
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const detail = detailOf(body);
    if (res.status === 503 && detail === SETUP_REQUIRED_DETAIL) leaveForSetup();
    if (res.status === 503 && detail === DATABASE_UNAVAILABLE_DETAIL) leaveForUnavailable();
    throw new SessionError(
      res.status,
      detail ?? SIGN_IN_FAILED,
      parseRetryAfter(res.headers.get('retry-after'))
    );
  }
  if (!isSessionUser(body)) throw new SessionError(502, SIGN_IN_FAILED);
  bindAccount(body.id);
  resetProfileBinding();
  getQueryClient().clear();
  broadcast({ type: 'activated', id: body.id });
  return body;
}

async function deleteSessionCookie(): Promise<void> {
  await fetch(SESSION_ENDPOINT, { method: 'DELETE' }).catch(() => undefined);
}

function currentDashboardPath(): string {
  const { pathname, search } = window.location;
  const inDashboard = pathname === DASHBOARD_PATH || pathname.startsWith(`${DASHBOARD_PATH}/`);
  return inDashboard ? `${pathname}${search}` : HOME_PATH;
}

function pathOutsideCv(): string {
  return cvIdFromPath(window.location.pathname) === null ? currentDashboardPath() : HOME_PATH;
}

export function reloadForAccountChange(notice: string): void {
  resetAccountBinding();
  resetProfileBinding();
  getQueryClient().clear();
  leaveNotice(notice);
  window.location.assign(pathOutsideCv());
}

export function reloadForProfileChange(
  profileId: string | null,
  notice: string | null,
  path = profileId === null ? pathOutsideCv() : currentDashboardPath()
): void {
  if (profileId === null) resetProfileBinding();
  else bindProfile(profileId);
  getQueryClient().clear();
  if (notice !== null) leaveNotice(notice);
  window.location.assign(path);
}

export function leaveForPasswordChange(): void {
  if (window.location.pathname === CHANGE_PASSWORD_PATH) return;
  window.location.assign(changePasswordPath(currentDashboardPath()));
}

export function leaveForSetup(): void {
  window.location.assign(SETUP_PATH);
}

export function leaveForUnavailable(): void {
  const { pathname, search } = window.location;
  if (pathname === UNAVAILABLE_PATH || hasUnsavedChanges()) return;
  window.location.assign(unavailablePath(`${pathname}${search}`));
}

let ending = false;

export async function endSession(reason: SessionEndReason): Promise<void> {
  if (ending) return;
  ending = true;
  await deleteSessionCookie();
  resetAccountBinding();
  resetProfileBinding();
  getQueryClient().clear();
  broadcast({ type: 'signed-out' });
  const query = reason === 'signed-out' ? '' : `?reason=${reason}`;
  window.location.assign(`${LOGIN_PATH}${query}`);
}
