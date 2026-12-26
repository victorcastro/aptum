'use client';

import { useQuery } from '@tanstack/react-query';

import { fullName } from '@/lib/cvs/full-name';
import { readMyCv, useListMyCvs, useReadMyCv } from '@/lib/api/generated/endpoints/cvs/cvs';
import { CV_HEADER } from '@/lib/cvs/constants';

export function useAccountName(): string {
  const { data: cv } = useReadMyCv();
  const elsewhere = cv?.is_default === false;
  const { data: cvs } = useListMyCvs({ query: { enabled: elsewhere } });
  const defaultId = cvs?.find((item) => item.is_default)?.id;
  const { data: defaultName } = useQuery({
    queryKey: ['account-name', defaultId],
    queryFn: async ({ signal }) =>
      fullName(await readMyCv({ signal, headers: { [CV_HEADER]: defaultId ?? '' } })),
    enabled: elsewhere && defaultId !== undefined
  });

  if (!cv) return '';
  if (cv.is_default) return fullName(cv);
  return defaultName ?? '';
}
