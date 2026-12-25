import { describe, expect, it } from 'vitest';

import {
  describeChanges,
  formatChangeValue,
  pageCount,
  pageParams,
  toAuditParams,
  toUsersParams,
  withoutEmpty
} from './admin-table';

describe('paging', () => {
  it('turns a one-based page into limit and offset', () => {
    expect(pageParams(1, 20)).toEqual({ limit: 20, offset: 0 });
    expect(pageParams(3, 10)).toEqual({ limit: 10, offset: 20 });
  });

  it('keeps the limit inside what the API accepts', () => {
    expect(pageParams(1, 500)).toEqual({ limit: 100, offset: 0 });
    expect(pageParams(0, 0).offset).toBe(0);
  });

  it('counts pages from the total', () => {
    expect(pageCount(0, 20)).toBe(1);
    expect(pageCount(41, 20)).toBe(3);
  });
});

describe('toUsersParams', () => {
  const base = { role: null, is_active: null, q: null, page: 1, perPage: 20 };

  it('sends only the filters that are set', () => {
    expect(withoutEmpty(toUsersParams(base))).toEqual({ limit: 20, offset: 0 });
  });

  it('maps the URL filters to API params', () => {
    expect(
      toUsersParams({ ...base, role: ['moderator'], is_active: ['false'], q: ' jane ', page: 2 })
    ).toEqual({ role: 'moderator', is_active: false, q: 'jane', limit: 20, offset: 20 });
  });

  it('drops values the API would reject', () => {
    const params = toUsersParams({ ...base, role: ['  '], is_active: ['maybe'] });
    expect(params.role).toBeUndefined();
    expect(params.is_active).toBeUndefined();
  });

  it('passes any role name through, since roles are defined in the API', () => {
    expect(toUsersParams({ ...base, role: [' catalog_editor '] }).role).toBe('catalog_editor');
  });
});

describe('toAuditParams', () => {
  const base = {
    entity_type: null,
    action: null,
    entity_id: null,
    actor_user_id: null,
    created_at: null,
    page: 1,
    perPage: 20
  };

  it('maps filters, ids and the date range', () => {
    const from = new Date(2026, 9, 1, 15).getTime();
    const to = new Date(2026, 9, 3, 9).getTime();
    const params = toAuditParams({
      ...base,
      entity_type: ['company'],
      action: ['company.merge'],
      entity_id: '12',
      actor_user_id: '3',
      created_at: [String(from), String(to)]
    });
    expect(params).toMatchObject({
      entity_type: 'company',
      action: 'company.merge',
      entity_id: 12,
      actor_user_id: 3
    });
    expect(new Date(params.since ?? '').getTime()).toBe(new Date(2026, 9, 1).getTime());
    expect(new Date(params.until ?? '').getTime()).toBe(
      new Date(2026, 9, 3, 23, 59, 59, 999).getTime()
    );
  });

  it('ignores ids that are not positive integers', () => {
    const params = toAuditParams({ ...base, entity_id: 'abc', actor_user_id: '-1' });
    expect(params.entity_id).toBeUndefined();
    expect(params.actor_user_id).toBeUndefined();
  });
});

describe('describeChanges', () => {
  it('splits field diffs from action-specific keys', () => {
    expect(
      describeChanges({
        name: { before: 'Acme', after: 'Acme Corp' },
        merged_into: 9,
        experiences: 4
      })
    ).toEqual({
      fields: [{ field: 'name', before: 'Acme', after: 'Acme Corp' }],
      sets: [],
      notes: [
        { key: 'merged_into', value: 9 },
        { key: 'experiences', value: 4 }
      ]
    });
  });

  it('reads a permission diff as added and removed codes', () => {
    expect(
      describeChanges({
        permissions: { added: ['audit:read'], removed: ['company:delete'] },
        via: 'sync'
      })
    ).toEqual({
      fields: [],
      sets: [{ field: 'permissions', added: ['audit:read'], removed: ['company:delete'] }],
      notes: [{ key: 'via', value: 'sync' }]
    });
    expect(describeChanges({ permissions: { added: ['role:read'] } }).sets).toEqual([
      { field: 'permissions', added: ['role:read'], removed: [] }
    ]);
  });

  it('prints values for people', () => {
    expect(formatChangeValue(['audit:read', 'role:read'])).toBe('audit:read, role:read');
    expect(formatChangeValue(null)).toBe('—');
    expect(formatChangeValue(true)).toBe('Yes');
    expect(formatChangeValue('admin')).toBe('admin');
    expect(formatChangeValue({ id: 1 })).toBe('{"id":1}');
  });
});
