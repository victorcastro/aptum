import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, expectTypeOf, it } from 'vitest';

import type {
  CVSkillCreate,
  CVSkillItem,
  CVSkillRead,
  CVSkillUpdate
} from '@/lib/api/generated/models';
import {
  AddSkillBody,
  AddSkillResponse,
  ListSkillsResponseItem,
  UpdateSkillBody,
  UpdateSkillResponse
} from '@/lib/api/generated/zod/cvs/cvs.zod';
import { categoryRef, skillCategoriesFixture } from '@/test/fixtures';
import { json, renderWithQuery, stubFetch } from '@/test/utils';
import { SkillFormDialog } from './skill-form-dialog';

const PATCH_FIELDS = ['category_id'];

const cvSkill: CVSkillItem = {
  id: 11,
  skill_id: 211,
  name: 'Kotlin'
};

function stubSkillPatch() {
  return stubFetch({
    'GET /api/proxy/cvs/current/skill-categories': () => json(skillCategoriesFixture),
    'PATCH /api/proxy/cvs/current/skills/11': (init) =>
      json({
        id: 11,
        skill: { id: 211, name: 'Kotlin', slug: 'kotlin' },
        category: categoryRef(3),
        ...JSON.parse(String(init?.body))
      })
  });
}

const patchCalls = (fetchMock: ReturnType<typeof stubFetch>) =>
  fetchMock.mock.calls.filter(([, init]) => init?.method === 'PATCH');

const patchBody = (fetchMock: ReturnType<typeof stubFetch>) =>
  JSON.parse(String(patchCalls(fetchMock)[0][1]?.body)) as Record<string, unknown>;

describe('CV skill contract without position', () => {
  it('has no position in the skill types', () => {
    expectTypeOf<CVSkillRead>().not.toHaveProperty('position');
    expectTypeOf<CVSkillUpdate>().not.toHaveProperty('position');
    expectTypeOf<CVSkillCreate>().not.toHaveProperty('position');
    expectTypeOf<CVSkillItem>().not.toHaveProperty('position');
  });

  it('has no position in the generated request and response schemas', () => {
    expect(Object.keys(UpdateSkillBody.shape).toSorted()).toEqual(PATCH_FIELDS);
    expect(Object.keys(AddSkillBody.shape).toSorted()).toEqual(
      ['skill_id', ...PATCH_FIELDS].toSorted()
    );
    for (const schema of [ListSkillsResponseItem, AddSkillResponse, UpdateSkillResponse]) {
      expect(Object.keys(schema.shape)).not.toContain('position');
    }
  });
});

describe('skill PATCH payloads', () => {
  it('edit form sends only category_id', async () => {
    const fetchMock = stubSkillPatch();
    renderWithQuery(
      <SkillFormDialog cvSkill={cvSkill} category={categoryRef(3)} onOpenChange={() => {}} />
    );

    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Category' }).textContent).toContain('Mobile')
    );
    await userEvent.click(screen.getByRole('combobox', { name: 'Category' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Backend' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(patchCalls(fetchMock)).toHaveLength(1));
    expect(patchBody(fetchMock)).toEqual({ category_id: 2 });
  });
});
