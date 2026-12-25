import {
  AuditAction,
  AuditEntity,
  type ListAuditLogsParams,
  type ListUsersParams
} from '@/lib/api/generated/models';

export const MAX_PAGE_SIZE = 100;
export const DEFAULT_PAGE_SIZE = 20;

export const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  'company.update': 'Company updated',
  'company.merge': 'Company merged',
  'company.delete': 'Company deleted',
  'skill.update': 'Skill updated',
  'industry.create': 'Industry created',
  'industry.update': 'Industry renamed',
  'degree.create': 'Degree created',
  'degree.update': 'Degree updated',
  'degree.delete': 'Degree deleted',
  'user.create': 'User created',
  'user.password_change': 'Password changed',
  'user.password_reset': 'Password reset',
  'user.role_change': 'User role changed',
  'user.activate': 'User activated',
  'user.deactivate': 'User deactivated',
  'user.sessions_revoke': 'Signed out everywhere',
  'role.create': 'Role created',
  'role.update': 'Role updated',
  'role.delete': 'Role deleted'
};

export const AUDIT_ENTITY_LABELS: Record<AuditEntity, string> = {
  company: 'Company',
  skill: 'Skill',
  industry: 'Industry',
  degree: 'Degree',
  user: 'User',
  role: 'Role'
};

export const ACTIVE_FILTER_LABELS: Record<'true' | 'false', string> = {
  true: 'Active',
  false: 'Inactive'
};

export function pageParams(page: number, perPage: number) {
  const limit = Math.min(Math.max(Math.trunc(perPage) || DEFAULT_PAGE_SIZE, 1), MAX_PAGE_SIZE);
  const offset = Math.max(Math.trunc(page) - 1, 0) * limit;
  return { limit, offset };
}

export function pageCount(total: number | undefined, perPage: number): number {
  if (!total) return 1;
  return Math.max(Math.ceil(total / pageParams(1, perPage).limit), 1);
}

const first = (values: string[] | null | undefined) => values?.[0] ?? null;

function oneOf<TValue extends string>(
  values: readonly TValue[],
  value: string | null
): TValue | undefined {
  return values.find((candidate) => candidate === value);
}

function positiveInt(value: string | null | undefined): number | undefined {
  if (!value) return undefined;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

export interface UsersFilterState {
  role: string[] | null;
  is_active: string[] | null;
  q: string | null;
  page: number;
  perPage: number;
}

export function toUsersParams(state: UsersFilterState): ListUsersParams {
  const active = first(state.is_active);
  const q = state.q?.trim();
  const role = first(state.role)?.trim();
  return {
    role: role ? role : undefined,
    is_active: active === 'true' ? true : active === 'false' ? false : undefined,
    q: q ? q : undefined,
    ...pageParams(state.page, state.perPage)
  };
}

export interface AuditFilterState {
  entity_type: string[] | null;
  action: string[] | null;
  entity_id: string | null;
  actor_user_id: string | null;
  created_at: string[] | null;
  page: number;
  perPage: number;
}

function dayBoundary(timestamp: string | undefined, endOfDay: boolean): string | undefined {
  const value = Number(timestamp);
  if (!timestamp || !Number.isFinite(value)) return undefined;
  const date = new Date(value);
  if (endOfDay) date.setHours(23, 59, 59, 999);
  else date.setHours(0, 0, 0, 0);
  return date.toISOString();
}

export function toAuditParams(state: AuditFilterState): ListAuditLogsParams {
  const [since, until] = state.created_at ?? [];
  return {
    entity_type: oneOf(Object.values(AuditEntity), first(state.entity_type)),
    action: oneOf(Object.values(AuditAction), first(state.action)),
    entity_id: positiveInt(state.entity_id),
    actor_user_id: positiveInt(state.actor_user_id),
    since: dayBoundary(since, false),
    until: dayBoundary(until ?? since, true),
    ...pageParams(state.page, state.perPage)
  };
}

export function withoutEmpty<TParams extends object>(params: TParams): TParams {
  return Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== null)
  ) as TParams;
}

export interface FieldChange {
  field: string;
  before: unknown;
  after: unknown;
}

export interface ChangeNote {
  key: string;
  value: unknown;
}

export interface SetChange {
  field: string;
  added: string[];
  removed: string[];
}

function isFieldChange(value: unknown): value is { before: unknown; after: unknown } {
  return typeof value === 'object' && value !== null && 'before' in value && 'after' in value;
}

const isStringList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

function asSetChange(field: string, value: unknown): SetChange | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const keys = Object.keys(value);
  if (keys.length === 0 || keys.some((key) => key !== 'added' && key !== 'removed')) return null;
  const { added = [], removed = [] } = value as { added?: unknown; removed?: unknown };
  if (!isStringList(added) || !isStringList(removed)) return null;
  return { field, added, removed };
}

export function describeChanges(changes: Record<string, unknown>): {
  fields: FieldChange[];
  sets: SetChange[];
  notes: ChangeNote[];
} {
  const fields: FieldChange[] = [];
  const sets: SetChange[] = [];
  const notes: ChangeNote[] = [];
  for (const [key, value] of Object.entries(changes)) {
    const set = asSetChange(key, value);
    if (isFieldChange(value)) fields.push({ field: key, before: value.before, after: value.after });
    else if (set) sets.push(set);
    else notes.push({ key, value });
  }
  return { fields, sets, notes };
}

const NOTE_LABELS: Record<string, string> = {
  merged_into: 'Merged into',
  experiences: 'Experiences',
  deleted: 'Deleted',
  via: 'Via'
};

export function humanizeKey(key: string): string {
  const label = NOTE_LABELS[key];
  if (label) return label;
  const words = key.replaceAll('_', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function formatChangeValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (isStringList(value)) return value.length > 0 ? value.join(', ') : '—';
  return JSON.stringify(value);
}
