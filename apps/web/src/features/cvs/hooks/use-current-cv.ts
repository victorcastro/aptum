'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { trackEvent } from '@/lib/analytics';
import { errorMessage } from '@/lib/api/errors';
import {
  getListMyCvsQueryKey,
  getListMyLanguagesQueryKey,
  getListSkillsGroupedQueryKey,
  getReadMyCvQueryKey,
  useReadMyCv,
  useUpdateMyCv
} from '@/lib/api/generated/endpoints/cvs/cvs';
import { getGetCvReviewQueryKey } from '@/lib/api/generated/endpoints/cv-review/cv-review';
import type { LanguageRead, CVRead, CVUpdate } from '@/lib/api/generated/models';

export function useCurrentCvSection<TItem>(select: (cv: CVRead) => TItem[]) {
  return useReadMyCv({ query: { select } });
}

export function useRefreshReview() {
  const queryClient = useQueryClient();
  return () => void queryClient.invalidateQueries({ queryKey: getGetCvReviewQueryKey() });
}

export function useInvalidateCurrentCv() {
  const queryClient = useQueryClient();
  const refreshReview = useRefreshReview();
  return () => {
    refreshReview();
    return Promise.all([
      queryClient.invalidateQueries({ queryKey: getReadMyCvQueryKey() }),
      queryClient.invalidateQueries({ queryKey: getListMyLanguagesQueryKey() }),
      queryClient.invalidateQueries({ queryKey: getListSkillsGroupedQueryKey() })
    ]);
  };
}

export function useStoreCurrentCv() {
  const queryClient = useQueryClient();
  const refreshReview = useRefreshReview();
  return (updated: CVRead) => {
    queryClient.setQueryData(getReadMyCvQueryKey(), updated);
    void queryClient.invalidateQueries({ queryKey: getListMyCvsQueryKey() });
    refreshReview();
  };
}

export function useSectionSave(label: string, onDone: () => void, confirm = true) {
  const invalidateCurrentCv = useInvalidateCurrentCv();
  return async (action: 'added' | 'updated', request: () => Promise<unknown>) => {
    try {
      await request();
      await invalidateCurrentCv();
      if (confirm) toast.success(`${label} ${action}`);
      trackEvent('cv_item_saved', { section: label, action });
      onDone();
    } catch (error) {
      toast.error(errorMessage(error, `Could not save the ${label.toLowerCase()}`));
    }
  };
}

export function useSaveCurrentCv(label: string, onDone: () => void, confirm = true) {
  const storeCurrentCv = useStoreCurrentCv();
  const updateCurrentCv = useUpdateMyCv();
  return async (data: CVUpdate) => {
    try {
      storeCurrentCv(await updateCurrentCv.mutateAsync({ data }));
      if (confirm) toast.success(`${label} updated`);
      trackEvent('cv_section_saved', { section: label });
      onDone();
    } catch (error) {
      toast.error(errorMessage(error, `Could not update ${label.toLowerCase()}`));
    }
  };
}

export type ActiveSection =
  | 'experiences'
  | 'educations'
  | 'certifications'
  | 'projects'
  | 'languages';

function patchList<TRow extends { id: number }>(
  rows: TRow[] | undefined,
  id: number,
  changes: object
): TRow[] | undefined {
  return rows?.map((row) => (row.id === id ? { ...row, ...changes } : row));
}

function patchRow(
  cv: CVRead | undefined,
  section: ActiveSection,
  id: number,
  changes: object
): CVRead | undefined {
  if (!cv) return cv;
  const rows: Array<{ id: number }> = cv[section] ?? [];
  return {
    ...cv,
    [section]: rows.map((row) => (row.id === id ? { ...row, ...changes } : row))
  };
}

export function useToggleActive(
  section: ActiveSection,
  update: (id: number, data: { is_active: boolean }) => Promise<{ id: number }>
) {
  const queryClient = useQueryClient();
  const refreshReview = useRefreshReview();
  const queryKey = getReadMyCvQueryKey();
  const languagesKey = getListMyLanguagesQueryKey();

  return useMutation({
    mutationFn: ({ id, is_active }: { id: number; is_active: boolean }) =>
      update(id, { is_active }),
    onMutate: async ({ id, is_active }) => {
      await queryClient.cancelQueries({ queryKey });
      await queryClient.cancelQueries({ queryKey: languagesKey });
      const previous = queryClient.getQueryData<CVRead>(queryKey);
      const previousLanguages = queryClient.getQueryData<LanguageRead[]>(languagesKey);
      queryClient.setQueryData<CVRead>(queryKey, (cv) => patchRow(cv, section, id, { is_active }));
      if (section === 'languages') {
        queryClient.setQueryData<LanguageRead[]>(languagesKey, (rows) =>
          patchList(rows, id, { is_active })
        );
      }
      return { previous, previousLanguages };
    },
    onError: (error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(queryKey, context.previous);
      if (context?.previousLanguages)
        queryClient.setQueryData(languagesKey, context.previousLanguages);
      toast.error(errorMessage(error, 'Could not update the status'));
    },
    onSuccess: (row, { is_active }) => {
      trackEvent('cv_item_toggled', { section, active: is_active });
      refreshReview();
      queryClient.setQueryData<CVRead>(queryKey, (cv) => patchRow(cv, section, row.id, row));
      if (section === 'languages') {
        queryClient.setQueryData<LanguageRead[]>(languagesKey, (rows) =>
          patchList(rows, row.id, row)
        );
      }
    }
  });
}
