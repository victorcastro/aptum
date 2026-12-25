import type {
  ProfileSkillGroup,
  ProfileSkillsGrouped,
  SkillCategoryRead
} from '@/lib/api/generated/models';

export function withEmptyCategories(
  groups: ProfileSkillGroup[],
  categories: SkillCategoryRead[]
): ProfileSkillGroup[] {
  const byId = new Map(groups.map((group) => [group.category?.id, group]));
  const known = new Set<number | undefined>(categories.map((category) => category.id));
  return [
    ...categories.map(({ id, name }) => ({
      category: { id, name },
      skills: byId.get(id)?.skills ?? []
    })),
    ...groups.filter((group) => !known.has(group.category?.id))
  ];
}

export function ownedSkillIds(grouped: ProfileSkillsGrouped): ReadonlySet<number> {
  return new Set(grouped.groups.flatMap((group) => group.skills.map((item) => item.skill_id)));
}

export function applySkillOrder(
  grouped: ProfileSkillsGrouped,
  { categoryId, ids }: { categoryId: number | null; ids: number[] }
): ProfileSkillsGrouped {
  return {
    ...grouped,
    groups: grouped.groups.map((group) => {
      if ((group.category?.id ?? null) !== categoryId) return group;
      const byId = new Map(group.skills.map((skill) => [skill.id, skill]));
      const skills = ids.flatMap((id) => byId.get(id) ?? []);
      return skills.length === group.skills.length ? { ...group, skills } : group;
    })
  };
}
