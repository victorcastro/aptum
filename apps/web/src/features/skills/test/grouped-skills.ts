import type { CVSkillItem, CVSkillsGrouped } from '@/lib/api/generated/models';
import { categoryRef, skillCategoriesFixture } from '@/test/fixtures';
import { json } from '@/test/http';

export const GROUPED = 'GET /api/proxy/cvs/current/skills/grouped';
export const CATEGORIES = 'GET /api/proxy/cvs/current/skill-categories';
export const categoriesRoute = { [CATEGORIES]: () => json(skillCategoriesFixture) };

export const skillItem = (id: number, name: string): CVSkillItem => ({
  id,
  skill_id: 500 + id,
  name
});

export const groupedSkillsFixture: CVSkillsGrouped = {
  total: 5,
  groups: [
    { category: categoryRef(2), skills: [skillItem(1, 'Zig'), skillItem(4, 'Elixir')] },
    { category: categoryRef(1), skills: [skillItem(3, 'Agents')] },
    { category: categoryRef(3), skills: [skillItem(2, 'Flutter')] },
    { category: null, skills: [skillItem(6, 'Excel')] }
  ]
};
