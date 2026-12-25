import { describe, expect, it } from 'vitest';

import type { ProfileSkillItem, ProfileSkillsGrouped } from '@/lib/api/generated/models';
import { applySkillOrder, ownedSkillIds, withEmptyCategories } from './skill-groups';

const item = (id: number, name: string): ProfileSkillItem => ({
  id,
  skill_id: 100 + id,
  name
});

const grouped: ProfileSkillsGrouped = {
  total: 6,
  groups: [
    { category: { id: 3, name: 'Mobile' }, skills: [item(1, 'Swift')] },
    {
      category: { id: 2, name: 'Backend' },
      skills: [item(2, 'Python'), item(5, 'FastAPI'), item(9, 'django')]
    },
    { category: { id: 1, name: 'LLMs & AI' }, skills: [item(3, 'RAG'), item(4, 'Agents')] }
  ]
};

describe('applySkillOrder', () => {
  it('reorders only the skills of the chosen group', () => {
    const next = applySkillOrder(grouped, { categoryId: 2, ids: [9, 2, 5] });
    expect(next.groups[1].skills.map((skill) => skill.id)).toEqual([9, 2, 5]);
    expect(next.groups[0]).toBe(grouped.groups[0]);
    expect(next.groups[2]).toBe(grouped.groups[2]);
  });

  it('leaves the response alone when the ids do not match the group', () => {
    expect(applySkillOrder(grouped, { categoryId: 2, ids: [9, 2] })).toEqual(grouped);
    expect(applySkillOrder(grouped, { categoryId: 2, ids: [9, 2, 99] })).toEqual(grouped);
  });

  it('finds the Other group with a null category', () => {
    const withOther: ProfileSkillsGrouped = {
      total: 2,
      groups: [{ category: null, skills: [item(7, 'Excel'), item(8, 'Cobol')] }]
    };
    expect(
      applySkillOrder(withOther, { categoryId: null, ids: [8, 7] }).groups[0].skills.map(
        (skill) => skill.id
      )
    ).toEqual([8, 7]);
  });

  it('does not mutate the response', () => {
    applySkillOrder(grouped, { categoryId: 2, ids: [9, 2, 5] });
    expect(grouped.groups[1].skills.map((skill) => skill.id)).toEqual([2, 5, 9]);
  });
});

describe('ownedSkillIds', () => {
  it('collects the catalog skill_id of every item, never the profile skill id', () => {
    const owned = ownedSkillIds(grouped);
    expect([...owned].toSorted((a, b) => a - b)).toEqual([101, 102, 103, 104, 105, 109]);
    expect(owned.has(1)).toBe(false);
  });
});

const category = (id: number) => ({ id, name: `C${id}`, position: id });
const group = (id: number) => ({ category: { id, name: `C${id}` }, skills: [] });

describe('withEmptyCategories', () => {
  it('follows the category order, adds the empty ones and keeps Other last', () => {
    const other = { category: null, skills: [] };
    expect(
      withEmptyCategories([group(1), group(2), other], [category(2), category(3), category(1)])
    ).toEqual([group(2), group(3), group(1), other]);
  });
});
