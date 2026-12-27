'use client';

import { useId } from 'react';

import { Icons } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Field, FieldLabel } from '@/components/ui/field';
import { SkillCombobox } from '@/features/skills/components/skill-combobox';
import type { SkillRead } from '@/lib/api/generated/models';

export type ExperienceSkill = Pick<SkillRead, 'id' | 'name'>;

export const MAX_EXPERIENCE_SKILLS = 15;

interface ExperienceSkillsFieldProps {
  value: readonly ExperienceSkill[];
  onChange: (value: ExperienceSkill[]) => void;
}

export function ExperienceSkillsField({ value, onChange }: ExperienceSkillsFieldProps) {
  const id = useId();
  const owned = new Set(value.map((skill) => skill.id));
  const full = value.length >= MAX_EXPERIENCE_SKILLS;

  return (
    <Field data-field='skill_ids'>
      <FieldLabel htmlFor={id}>Technologies</FieldLabel>
      <SkillCombobox
        id={id}
        value={null}
        ownedSkillIds={owned}
        disabled={full}
        placeholder={full ? `Up to ${MAX_EXPERIENCE_SKILLS} technologies` : 'Add a technology'}
        onChange={(skill) => {
          if (skill && !owned.has(skill.id))
            onChange([...value, { id: skill.id, name: skill.name }]);
        }}
      />
      {value.length > 0 && (
        <ul className='flex flex-wrap gap-2'>
          {value.map((skill) => (
            <li key={skill.id}>
              <Badge variant='secondary' className='h-auto gap-1 py-1 pr-1'>
                {skill.name}
                <button
                  type='button'
                  aria-label={`Remove ${skill.name}`}
                  className='hover:bg-foreground/10 rounded-full p-0.5'
                  onClick={() => onChange(value.filter((item) => item.id !== skill.id))}
                >
                  <Icons.close className='size-3' />
                </button>
              </Badge>
            </li>
          ))}
        </ul>
      )}
    </Field>
  );
}
