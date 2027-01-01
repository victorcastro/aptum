'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { useRefreshReview } from '@/features/cvs/hooks/use-current-cv';
import { errorMessage } from '@/lib/api/errors';
import { getReadMyCvQueryKey, reorderProjects } from '@/lib/api/generated/endpoints/cvs/cvs';
import type { CVRead, ProjectRead } from '@/lib/api/generated/models';

export function useReorderProjects() {
  const queryClient = useQueryClient();
  const refreshReview = useRefreshReview();
  const queryKey = getReadMyCvQueryKey();
  const store = (projects: ProjectRead[] | undefined) =>
    queryClient.setQueryData<CVRead>(queryKey, (cv) => cv && { ...cv, projects });

  return useMutation({
    mutationFn: (projects: ProjectRead[]) =>
      reorderProjects({ ids: projects.map((project) => project.id) }),
    onMutate: async (projects) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<CVRead>(queryKey)?.projects;
      store(projects);
      return { previous };
    },
    onSuccess: (saved) => {
      store(saved);
      refreshReview();
    },
    onError: (error, _projects, context) => {
      store(context?.previous);
      void queryClient.invalidateQueries({ queryKey });
      toast.error(errorMessage(error, 'Could not reorder the projects'));
    }
  });
}
