import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { useListSkillsGrouped } from '@/lib/api/generated/endpoints/cvs/cvs';
import type { CVSkillsGrouped } from '@/lib/api/generated/models';
import { categoryRef } from '@/test/fixtures';
import { json, stubFetch } from '@/test/http';
import { renderWithQuery } from '@/test/render';
import { GROUPED, skillItem } from '../test/grouped-skills';
import { useReorderSkills } from './use-reorder-skills';

const ORDER = 'PUT /api/proxy/cvs/current/skills/order';

const initial: CVSkillsGrouped = {
  total: 3,
  groups: [
    {
      category: categoryRef(2),
      skills: [skillItem(1, 'Zig'), skillItem(2, 'Elixir'), skillItem(3, 'Go')]
    }
  ]
};

const saved: CVSkillsGrouped = {
  total: 3,
  groups: [
    {
      category: categoryRef(2),
      skills: [skillItem(3, 'Go'), skillItem(1, 'Zig'), skillItem(2, 'Elixir')]
    }
  ]
};

function Harness() {
  const skills = useListSkillsGrouped();
  const reorder = useReorderSkills();
  return (
    <>
      <button onClick={() => reorder.mutate({ categoryId: 2, ids: [3, 1, 2] })}>Reorder</button>
      <ul>
        {skills.data?.groups[0].skills.map((skill) => (
          <li key={skill.id}>{skill.name}</li>
        ))}
      </ul>
    </>
  );
}

const names = () => screen.getAllByRole('listitem').map((node) => node.textContent);

describe('useReorderSkills', () => {
  it('sends the category and ids and shows the order the API returns', async () => {
    let current = initial;
    const fetchMock = stubFetch({
      [GROUPED]: () => json(current),
      [ORDER]: () => {
        current = saved;
        return json(saved);
      },
      'GET /api/proxy/cvs/current': () => json({}),
      'GET /api/proxy/cvs/current/languages': () => json([])
    });
    renderWithQuery(<Harness />);
    await screen.findByText('Zig');

    await userEvent.click(screen.getByRole('button', { name: 'Reorder' }));

    await waitFor(() => expect(names()).toEqual(['Go', 'Zig', 'Elixir']));
    const put = fetchMock.mock.calls.find(([, init]) => init?.method === 'PUT');
    expect(JSON.parse(String(put?.[1]?.body))).toEqual({ category_id: 2, ids: [3, 1, 2] });
  });

  it('puts the previous order back when the API rejects it', async () => {
    stubFetch({
      [GROUPED]: () => json(initial),
      [ORDER]: () => json({ detail: 'ids must list every skill of the category exactly once' }, 400)
    });
    renderWithQuery(<Harness />);
    await screen.findByText('Zig');

    await userEvent.click(screen.getByRole('button', { name: 'Reorder' }));

    await waitFor(() => expect(names()).toEqual(['Zig', 'Elixir', 'Go']));
  });
});
