'use client';

import { createContext, use, useMemo, useState } from 'react';

import { useAiAccess } from '@/features/ai-settings/hooks/use-ai-access';
import type { AiStatus } from '@/features/ai-settings/lib/ai-status';
import type { CVRead } from '@/lib/api/generated/models';
import { useStoredAnalysis, type StoredAnalysis } from '../hooks/use-stored-analysis';
import { partReview, type CvPart, type PartReview } from '../lib/part-review';
import type { FindingActionFor } from './finding-list';

interface CvReviewState {
  cv: CVRead;
  aiStatus: AiStatus;
  canUseAi: boolean;
  analysis: StoredAnalysis | undefined;
  storeAnalysis: (analysis: StoredAnalysis) => void;
  isReviewing: boolean;
  setIsReviewing: (isReviewing: boolean) => void;
  actionFor: FindingActionFor;
}

const CvReviewContext = createContext<CvReviewState | null>(null);

export function CvReviewProvider({
  cv,
  actionFor,
  children
}: {
  cv: CVRead;
  actionFor: FindingActionFor;
  children: React.ReactNode;
}) {
  const { status: aiStatus, canUseAi } = useAiAccess();
  const { analysis: stored, storeAnalysis } = useStoredAnalysis(cv.id);
  const analysis = canUseAi ? stored : undefined;
  const [isReviewing, setIsReviewing] = useState(false);
  return (
    <CvReviewContext
      value={{
        cv,
        aiStatus,
        canUseAi,
        analysis,
        storeAnalysis,
        isReviewing,
        setIsReviewing,
        actionFor
      }}
    >
      {children}
    </CvReviewContext>
  );
}

export function useCvReview(): CvReviewState {
  const state = use(CvReviewContext);
  if (!state) throw new Error('useCvReview needs a CvReviewProvider');
  return state;
}

export function usePartReview({ section, entryId }: CvPart): PartReview {
  const { cv, analysis, isReviewing } = useCvReview();
  return useMemo(
    () => partReview({ section, entryId }, { cv, analysis, isReviewing }),
    [section, entryId, cv, analysis, isReviewing]
  );
}
