'use client';

import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';

import type { ReviewAnalysisRead, TextLanguage } from '@/lib/api/generated/models';

export interface StoredAnalysis {
  result: ReviewAnalysisRead;
  targetRole: string;
  language: TextLanguage;
  contentKey: string;
}

export function useStoredAnalysis(cvId: string) {
  const queryClient = useQueryClient();
  const queryKey = ['cv-review-analysis', cvId];
  const { data } = useQuery<StoredAnalysis>({
    queryKey,
    queryFn: skipToken,
    staleTime: Infinity,
    gcTime: Infinity
  });
  return {
    analysis: data,
    storeAnalysis: (analysis: StoredAnalysis) => {
      queryClient.setQueryData<StoredAnalysis>(queryKey, analysis);
    }
  };
}
