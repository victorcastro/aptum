'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { useInvalidateProfile } from '@/features/profile/hooks/use-profile';
import { errorMessage } from '@/lib/api/errors';
import {
  getListSkillsGroupedQueryKey,
  reorderSkills
} from '@/lib/api/generated/endpoints/profile/profile';
import type { ProfileSkillsGrouped } from '@/lib/api/generated/models';
import { applySkillOrder } from '../lib/skill-groups';

interface SkillOrder {
  categoryId: number | null;
  ids: number[];
}

export function useReorderSkills() {
  const queryClient = useQueryClient();
  const invalidateProfile = useInvalidateProfile();
  const queryKey = getListSkillsGroupedQueryKey();
  return useMutation({
    mutationFn: ({ categoryId, ids }: SkillOrder) =>
      reorderSkills({ category_id: categoryId, ids }),
    onMutate: async (order) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<ProfileSkillsGrouped>(queryKey);
      if (previous) queryClient.setQueryData(queryKey, applySkillOrder(previous, order));
      return { previous };
    },
    onSuccess: async (saved) => {
      queryClient.setQueryData(queryKey, saved);
      await invalidateProfile();
    },
    onError: (error, _order, context) => {
      if (context?.previous) queryClient.setQueryData(queryKey, context.previous);
      toast.error(errorMessage(error, 'Could not reorder the skills'));
    }
  });
}
