import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { ExperienceSkillsField, type ExperienceSkill } from './experience-skills-field';

vi.mock('@/features/skills/components/skill-combobox', () => ({
  SkillCombobox: ({
    onChange,
    ownedSkillIds
  }: {
    onChange: (skill: { id: number; name: string; slug: string }) => void;
    ownedSkillIds?: ReadonlySet<number>;
  }) => (
    <>
      <button onClick={() => onChange({ id: 2, name: 'FastAPI', slug: 'fastapi' })}>
        pick FastAPI
      </button>
      <button onClick={() => onChange({ id: 1, name: 'Python', slug: 'python' })}>
        pick Python
      </button>
      <output aria-label='owned'>{[...(ownedSkillIds ?? [])].join(',')}</output>
    </>
  )
}));

function Harness({ initial = [] as ExperienceSkill[], onValue = (_: ExperienceSkill[]) => {} }) {
  const [value, setValue] = useState(initial);
  return (
    <ExperienceSkillsField
      value={value}
      onChange={(next) => {
        setValue(next);
        onValue(next);
      }}
    />
  );
}

describe('ExperienceSkillsField', () => {
  it('adds the picked skill and keeps the order of the picks', async () => {
    const seen: ExperienceSkill[][] = [];
    render(<Harness initial={[{ id: 1, name: 'Python' }]} onValue={(next) => seen.push(next)} />);
    await userEvent.click(screen.getByText('pick FastAPI'));
    expect(seen.at(-1)?.map((skill) => skill.name)).toEqual(['Python', 'FastAPI']);
    expect(screen.getByLabelText('Remove FastAPI')).toBeTruthy();
  });

  it('does not add a skill twice', async () => {
    const seen: ExperienceSkill[][] = [];
    render(<Harness initial={[{ id: 1, name: 'Python' }]} onValue={(next) => seen.push(next)} />);
    await userEvent.click(screen.getByText('pick Python'));
    expect(seen).toHaveLength(0);
    expect(screen.getByLabelText('owned').textContent).toBe('1');
  });

  it('removes a skill from the chip', async () => {
    render(
      <Harness
        initial={[
          { id: 1, name: 'Python' },
          { id: 2, name: 'FastAPI' }
        ]}
      />
    );
    await userEvent.click(screen.getByLabelText('Remove Python'));
    expect(screen.queryByLabelText('Remove Python')).toBeNull();
    expect(screen.getByLabelText('Remove FastAPI')).toBeTruthy();
  });
});
