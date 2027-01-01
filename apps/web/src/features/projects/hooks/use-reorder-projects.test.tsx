import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { useReadMyCv } from '@/lib/api/generated/endpoints/cvs/cvs';
import type { ProjectRead } from '@/lib/api/generated/models';
import { cvFixture } from '@/test/fixtures';
import { json, stubFetch } from '@/test/http';
import { renderWithQuery } from '@/test/render';
import { useReorderProjects } from './use-reorder-projects';

const CV = 'GET /api/proxy/cvs/current';
const ORDER = 'PUT /api/proxy/cvs/current/projects/order';

const project = (id: number, name: string): ProjectRead => ({
  id,
  name,
  url: null,
  show_url: true,
  description: null,
  start_date: null,
  end_date: null,
  is_active: true
});

const initial = [project(1, 'Shop'), project(2, 'Blog'), project(3, 'Map')];

function Harness() {
  const { data } = useReadMyCv();
  const reorder = useReorderProjects();
  const projects = data?.projects ?? [];
  return (
    <>
      <button onClick={() => reorder.mutate(projects.toReversed())}>Reverse</button>
      <ul>
        {projects.map((item) => (
          <li key={item.id}>{item.name}</li>
        ))}
      </ul>
    </>
  );
}

const names = () => screen.getAllByRole('listitem').map((node) => node.textContent);

describe('useReorderProjects', () => {
  it('sends the ids and shows the order the API returns', async () => {
    const fetchMock = stubFetch({
      [CV]: () => json({ ...cvFixture, projects: initial }),
      [ORDER]: () => json(initial.toReversed())
    });
    renderWithQuery(<Harness />);
    await screen.findByText('Shop');

    await userEvent.click(screen.getByRole('button', { name: 'Reverse' }));

    await waitFor(() => expect(names()).toEqual(['Map', 'Blog', 'Shop']));
    const put = fetchMock.mock.calls.find(([, init]) => init?.method === 'PUT');
    expect(JSON.parse(String(put?.[1]?.body))).toEqual({ ids: [3, 2, 1] });
  });

  it('puts the previous order back when the API rejects it', async () => {
    stubFetch({
      [CV]: () => json({ ...cvFixture, projects: initial }),
      [ORDER]: () => json({ detail: 'ids must list every project exactly once' }, 400)
    });
    renderWithQuery(<Harness />);
    await screen.findByText('Shop');

    await userEvent.click(screen.getByRole('button', { name: 'Reverse' }));

    await screen.findByText('Shop');
    await waitFor(() => expect(names()).toEqual(['Shop', 'Blog', 'Map']));
  });
});
