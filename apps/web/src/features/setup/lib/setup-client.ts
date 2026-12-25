import type * as z from 'zod';

import { DATABASE_UNAVAILABLE_DETAIL } from '@/lib/api/details';
import { parseRetryAfter, tooManyAttempts } from '@/lib/wait-time';
import {
  databaseTestSchema,
  setupStatusSchema,
  type AdminValues,
  type DatabaseTest,
  type DatabaseValues,
  type OptionsValues,
  type SetupStatus
} from '../schemas/setup';
import { SETUP_API_PATH, SETUP_CODE_HEADER } from './constants';

const INVALID_CODE_DETAIL = 'Invalid setup code';
const ALREADY_INSTALLED_DETAIL = 'Already installed';
const UNAVAILABLE = 'The Aptum API did not answer. Check that it is running and try again.';

export type SetupErrorKind =
  | 'invalid-code'
  | 'installed'
  | 'conflict'
  | 'rate-limited'
  | 'unavailable'
  | 'rejected'
  | 'failed';

export class SetupError extends Error {
  constructor(
    readonly kind: SetupErrorKind,
    message: string,
    readonly fields: Record<string, string> = {}
  ) {
    super(message);
    this.name = 'SetupError';
  }
}

function detailOf(body: unknown): unknown {
  return typeof body === 'object' && body !== null && 'detail' in body ? body.detail : null;
}

function validationErrors(detail: unknown): Record<string, string> {
  if (!Array.isArray(detail)) return {};
  const fields: Record<string, string> = {};
  for (const item of detail as unknown[]) {
    if (typeof item !== 'object' || item === null) continue;
    const { loc, msg } = item as { loc?: unknown; msg?: unknown };
    if (!Array.isArray(loc) || typeof msg !== 'string') continue;
    fields[String(loc.at(-1) ?? '')] ??= msg;
  }
  return fields;
}

function toSetupError(response: Response, body: unknown): SetupError {
  const detail = detailOf(body);
  const message = typeof detail === 'string' ? detail : '';
  if (response.status === 403 && message === INVALID_CODE_DETAIL) {
    return new SetupError('invalid-code', 'That setup code is not valid.');
  }
  if (response.status === 409 && message === ALREADY_INSTALLED_DETAIL) {
    return new SetupError('installed', 'Aptum is already installed.');
  }
  if (response.status === 409) return new SetupError('conflict', message);
  if (response.status === 503 && message === DATABASE_UNAVAILABLE_DETAIL) {
    return new SetupError('unavailable', 'The database is not answering.');
  }
  if (response.status === 429) {
    const seconds = parseRetryAfter(response.headers.get('retry-after'));
    return new SetupError('rate-limited', tooManyAttempts(seconds));
  }
  if (response.status >= 500) return new SetupError('failed', UNAVAILABLE);
  const fields = validationErrors(detail);
  return new SetupError(
    'rejected',
    message || Object.values(fields).join('. ') || 'The request was not accepted.',
    fields
  );
}

async function request(path: string, init: RequestInit): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(`${SETUP_API_PATH}/${path}`, { ...init, cache: 'no-store' });
  } catch {
    throw new SetupError('failed', 'Network error. Check your connection and try again.');
  }
  const body: unknown =
    response.status === 204 ? undefined : await response.json().catch(() => null);
  if (!response.ok) throw toSetupError(response, body);
  return body;
}

function post(path: string, code: string, body?: unknown): Promise<unknown> {
  const headers = new Headers({ [SETUP_CODE_HEADER]: code });
  if (body !== undefined) headers.set('Content-Type', 'application/json');
  return request(path, {
    method: 'POST',
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
}

function parse<TSchema extends z.ZodType>(schema: TSchema, body: unknown): z.output<TSchema> {
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new SetupError('failed', UNAVAILABLE);
  return parsed.data;
}

function databaseBody({ mode, url }: DatabaseValues) {
  return mode === 'external' ? { mode, url } : { mode };
}

export async function readStatus(): Promise<SetupStatus> {
  return parse(setupStatusSchema, await request('status', { method: 'GET' }));
}

export async function verifyCode(code: string): Promise<void> {
  await post('verify-code', code);
}

export async function testDatabase(code: string, values: DatabaseValues): Promise<DatabaseTest> {
  return parse(databaseTestSchema, await post('database/test', code, databaseBody(values)));
}

export async function saveDatabase(code: string, values: DatabaseValues): Promise<SetupStatus> {
  return parse(setupStatusSchema, await post('database', code, databaseBody(values)));
}

export async function install(
  code: string,
  { confirm_password: _confirmation, ...admin }: AdminValues,
  options: OptionsValues
): Promise<SetupStatus> {
  return parse(
    setupStatusSchema,
    await post('install', code, { ...options, multi_accounts: false, admin })
  );
}
