'use client';

import { useState } from 'react';

import { isEmptyCv } from '@/features/cvs/lib/empty-cv';
import type { CVRead } from '@/lib/api/generated/models';
import { BasicsStep } from './basics-step';
import { EducationStep } from './education-step';
import { ExperienceStep } from './experience-step';

const STEPS = [BasicsStep, ExperienceStep, EducationStep];

interface CvGuideProps {
  cv: CVRead;
  onLeave: () => void;
  onFinish: () => void;
}

export function CvGuide({ cv, onLeave, onFinish }: CvGuideProps) {
  const [index, setIndex] = useState(0);
  const Step = STEPS[index];
  const leave = isEmptyCv(cv) ? onLeave : undefined;

  return (
    <Step
      cv={cv}
      navigation={{
        position: index + 1,
        total: STEPS.length,
        onBack: index > 0 ? () => setIndex(index - 1) : leave,
        onNext: index < STEPS.length - 1 ? () => setIndex(index + 1) : onFinish
      }}
    />
  );
}
