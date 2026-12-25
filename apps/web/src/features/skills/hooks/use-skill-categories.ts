'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { useInvalidateProfile } from '@/features/profile/hooks/use-profile';
import { errorMessage } from '@/lib/api/errors';
import {
  createMySkillCategory,
  deleteMySkillCategory,
  getListMySkillCategoriesQueryKey,
  renameMySkillCategory,
  reorderMySkillCategories,
  useListMySkillCategories
} from '@/lib/api/generated/endpoints/profile/profile';
import type { SkillCategoryRead, SkillCategoryRef } from '@/lib/api/generated/models';

export const OTHER_LABEL = 'Other';

const CATEGORIES_STALE_TIME = 5 * 60 * 1000;

export function useSkillCategories() {
  return useListMySkillCategories({ query: { staleTime: CATEGORIES_STALE_TIME } });
}

export function categoryLabel(category: SkillCategoryRef | null | undefined): string {
  return category?.name ?? OTHER_LABEL;
}

export function useSetSkillCategories() {
  const queryClient = useQueryClient();
  return (categories: SkillCategoryRead[]) =>
    queryClient.setQueryData(getListMySkillCategoriesQueryKey(), categories);
}

export function useInvalidateSkillCategories() {
  const queryClient = useQueryClient();
  const invalidateProfile = useInvalidateProfile();
  return ({ withSkills }: { withSkills: boolean }) =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: getListMySkillCategoriesQueryKey() }),
      withSkills ? invalidateProfile() : undefined
    ]);
}

export function useRenameSkillCategory() {
  const invalidate = useInvalidateSkillCategories();
  return async (category: SkillCategoryRef, name: string) => {
    if (name === category.name) return;
    try {
      await renameMySkillCategory(category.id, { name });
      await invalidate({ withSkills: true });
    } catch (error) {
      toast.error(errorMessage(error, 'Could not rename the category'));
      throw error;
    }
  };
}

export function useCreateSkillCategory() {
  const invalidate = useInvalidateSkillCategories();
  return async (name: string) => {
    try {
      const saved = await createMySkillCategory({ name });
      await invalidate({ withSkills: false });
      return saved;
    } catch (error) {
      toast.error(errorMessage(error, 'Could not add the category'));
      throw error;
    }
  };
}

export function useDeleteSkillCategory() {
  const invalidate = useInvalidateSkillCategories();
  return async (category: SkillCategoryRef) => {
    try {
      await deleteMySkillCategory(category.id);
      await invalidate({ withSkills: true });
    } catch (error) {
      toast.error(errorMessage(error, 'Could not delete the category'));
      throw error;
    }
  };
}

export function useReorderSkillCategories() {
  const queryClient = useQueryClient();
  const setCategories = useSetSkillCategories();
  const invalidate = useInvalidateSkillCategories();
  return useMutation({
    mutationFn: (next: SkillCategoryRead[]) =>
      reorderMySkillCategories({ ids: next.map((category) => category.id) }),
    onMutate: async (next) => {
      const queryKey = getListMySkillCategoriesQueryKey();
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<SkillCategoryRead[]>(queryKey);
      setCategories(next);
      return { previous };
    },
    onSuccess: async (saved) => {
      setCategories(saved);
      await invalidate({ withSkills: true });
    },
    onError: (error, _next, context) => {
      if (context?.previous) setCategories(context.previous);
      toast.error(errorMessage(error, 'Could not reorder the categories'));
    }
  });
}
