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
  ListSkillsGroupedResponse,
  ListSkillsResponseItem,
  UpdateSkillBody,
  UpdateSkillResponse
} from '@/lib/api/generated/zod/cvs/cvs.zod';
import { groupedSkillsFixture } from '../test/grouped-skills';

const PATCH_FIELDS = ['category_id'];

describe('grouped skills contract', () => {
  it('items are flat, with both ids and no nested skill or category', () => {
    expectTypeOf<CVSkillItem>().toHaveProperty('skill_id').toEqualTypeOf<number>();
    expectTypeOf<CVSkillItem>().not.toHaveProperty('skill');
    expectTypeOf<CVSkillItem>().not.toHaveProperty('category');
    expect(ListSkillsGroupedResponse.parse(groupedSkillsFixture)).toEqual(groupedSkillsFixture);
  });
});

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
