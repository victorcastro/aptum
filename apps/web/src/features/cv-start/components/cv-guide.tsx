'use client';

import { useState } from 'react';

import { isEmptyCv } from '@/features/cv-profile/lib/empty-cv';
import type { ProfileRead } from '@/lib/api/generated/models';
import { BasicsStep } from './basics-step';
import { EducationStep } from './education-step';
import { ExperienceStep } from './experience-step';

const STEPS = [BasicsStep, ExperienceStep, EducationStep];

interface CvGuideProps {
  profile: ProfileRead;
  onLeave: () => void;
  onFinish: () => void;
}

export function CvGuide({ profile, onLeave, onFinish }: CvGuideProps) {
  const [index, setIndex] = useState(0);
  const Step = STEPS[index];
  const leave = isEmptyCv(profile) ? onLeave : undefined;

  return (
    <Step
      profile={profile}
      navigation={{
        position: index + 1,
        total: STEPS.length,
        onBack: index > 0 ? () => setIndex(index - 1) : leave,
        onNext: index < STEPS.length - 1 ? () => setIndex(index + 1) : onFinish
      }}
    />
  );
}
