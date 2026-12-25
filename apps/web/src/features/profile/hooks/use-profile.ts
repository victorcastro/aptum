'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { trackEvent } from '@/lib/analytics';
import { errorMessage } from '@/lib/api/errors';
import {
  getListMyLanguagesQueryKey,
  getListSkillsGroupedQueryKey,
  getReadMyProfileQueryKey,
  useReadMyProfile,
  useUpdateMyProfile
} from '@/lib/api/generated/endpoints/profile/profile';
import { getListMyProfilesQueryKey } from '@/lib/api/generated/endpoints/profiles/profiles';
import type { LanguageRead, ProfileRead, ProfileUpdate } from '@/lib/api/generated/models';

export function useProfileSection<TItem>(select: (profile: ProfileRead) => TItem[]) {
  return useReadMyProfile({ query: { select } });
}

export function useInvalidateProfile() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: getReadMyProfileQueryKey() }),
      queryClient.invalidateQueries({ queryKey: getListMyLanguagesQueryKey() }),
      queryClient.invalidateQueries({ queryKey: getListSkillsGroupedQueryKey() })
    ]);
}

export function useSectionSave(label: string, onDone: () => void, confirm = true) {
  const invalidateProfile = useInvalidateProfile();
  return async (action: 'added' | 'updated', request: () => Promise<unknown>) => {
    try {
      await request();
      await invalidateProfile();
      if (confirm) toast.success(`${label} ${action}`);
      trackEvent('cv_item_saved', { section: label, action });
      onDone();
    } catch (error) {
      toast.error(errorMessage(error, `Could not save the ${label.toLowerCase()}`));
    }
  };
}

export function useSaveProfile(label: string, onDone: () => void, confirm = true) {
  const queryClient = useQueryClient();
  const updateProfile = useUpdateMyProfile();
  return async (data: ProfileUpdate) => {
    try {
      const updated = await updateProfile.mutateAsync({ data });
      queryClient.setQueryData(getReadMyProfileQueryKey(), updated);
      void queryClient.invalidateQueries({ queryKey: getListMyProfilesQueryKey() });
      if (confirm) toast.success(`${label} updated`);
      trackEvent('profile_section_saved', { section: label });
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
  profile: ProfileRead | undefined,
  section: ActiveSection,
  id: number,
  changes: object
): ProfileRead | undefined {
  if (!profile) return profile;
  const rows: Array<{ id: number }> = profile[section] ?? [];
  return {
    ...profile,
    [section]: rows.map((row) => (row.id === id ? { ...row, ...changes } : row))
  };
}

export function useToggleActive(
  section: ActiveSection,
  update: (id: number, data: { is_active: boolean }) => Promise<{ id: number }>
) {
  const queryClient = useQueryClient();
  const queryKey = getReadMyProfileQueryKey();
  const languagesKey = getListMyLanguagesQueryKey();

  return useMutation({
    mutationFn: ({ id, is_active }: { id: number; is_active: boolean }) =>
      update(id, { is_active }),
    onMutate: async ({ id, is_active }) => {
      await queryClient.cancelQueries({ queryKey });
      await queryClient.cancelQueries({ queryKey: languagesKey });
      const previous = queryClient.getQueryData<ProfileRead>(queryKey);
      const previousLanguages = queryClient.getQueryData<LanguageRead[]>(languagesKey);
      queryClient.setQueryData<ProfileRead>(queryKey, (profile) =>
        patchRow(profile, section, id, { is_active })
      );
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
      queryClient.setQueryData<ProfileRead>(queryKey, (profile) =>
        patchRow(profile, section, row.id, row)
      );
      if (section === 'languages') {
        queryClient.setQueryData<LanguageRead[]>(languagesKey, (rows) =>
          patchList(rows, row.id, row)
        );
      }
    }
  });
}
