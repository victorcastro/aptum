import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { describe, expect, it } from 'vitest';

import { categoryRef, skillCategoriesFixture } from '@/test/fixtures';
import { json, stubFetch } from '@/test/http';
import { renderWithQuery } from '@/test/render';
import {
  CATEGORIES,
  categoriesRoute,
  GROUPED,
  groupedSkillsFixture,
  skillItem
} from '../test/grouped-skills';
import { SkillList } from './skill-list';

const groupLists = () =>
  screen.queryAllByRole('list').filter((list) => list.hasAttribute('data-skill-group'));

const skillNames = (list: HTMLElement) =>
  within(list)
    .getAllByRole('listitem')
    .map((item) => item.querySelector('span.font-medium')?.textContent);

describe('skills page from GET /cvs/current/skills/grouped', () => {
  it("renders one block per category in the user's order, skills in server order inside", async () => {
    const fetchMock = stubFetch({
      [GROUPED]: () => json(groupedSkillsFixture),
      ...categoriesRoute
    });
    renderWithQuery(<SkillList />);

    await screen.findByRole('list', { name: /Backend/ });
    await waitFor(() =>
      expect(groupLists().map((list) => list.getAttribute('data-skill-group'))).toEqual([
        '1',
        '2',
        '3',
        'other'
      ])
    );
    const tables = groupLists();
    expect(screen.getByRole('list', { name: /Other/ })).toBeTruthy();
    expect(skillNames(tables[1])).toEqual(['Zig', 'Elixir']);
    expect(fetchMock.mock.calls.map(([url]) => String(url))).toContain(
      '/api/proxy/cvs/current/skills/grouped'
    );
    expect(screen.queryByRole('button', { name: /Move .* (up|down)/ })).toBeNull();
  });

  it('does not show a category selector on each skill', async () => {
    stubFetch({ [GROUPED]: () => json(groupedSkillsFixture), ...categoriesRoute });
    renderWithQuery(<SkillList />);

    await screen.findByRole('list', { name: /Backend/ });
    expect(screen.queryByRole('combobox', { name: /Category of/ })).toBeNull();
  });

  it('renames a category from its card, and Other has no actions', async () => {
    const fetchMock = stubFetch({
      [GROUPED]: () => json(groupedSkillsFixture),
      ...categoriesRoute,
      'GET /api/proxy/cvs/current': () => json({}),
      'GET /api/proxy/cvs/current/languages': () => json([]),
      'PATCH /api/proxy/cvs/current/skill-categories/3': () =>
        json({ id: 3, name: 'Mobile apps', position: 3 })
    });
    renderWithQuery(<SkillList />);

    expect(await screen.findByRole('button', { name: 'Open actions for Mobile' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Open actions for Other' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Rename Mobile' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Open actions for Mobile' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Rename' }));
    const input = screen.getByLabelText('New name for Mobile');
    await userEvent.clear(input);
    await userEvent.type(input, 'Mobile apps{Enter}');

    await waitFor(() => expect(screen.queryByLabelText('New name for Mobile')).toBeNull());
    const patch = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH');
    expect(JSON.parse(String(patch?.[1]?.body))).toEqual({ name: 'Mobile apps' });
  });

  it('asks before deleting a category and says its skills move to Other', async () => {
    const fetchMock = stubFetch({
      [GROUPED]: () => json(groupedSkillsFixture),
      ...categoriesRoute,
      'GET /api/proxy/cvs/current': () => json({}),
      'GET /api/proxy/cvs/current/languages': () => json([]),
      'DELETE /api/proxy/cvs/current/skill-categories/3': () => new Response(null, { status: 204 })
    });
    renderWithQuery(<SkillList />);

    await userEvent.click(await screen.findByRole('button', { name: 'Open actions for Mobile' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    expect(
      await screen.findByText(
        'The skills in this category will move to Other. This cannot be undone.'
      )
    ).toBeTruthy();
    const deletes = () => fetchMock.mock.calls.filter(([, init]) => init?.method === 'DELETE');
    expect(deletes()).toHaveLength(0);
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(deletes()).toHaveLength(1));
  });

  it('shows a card for every category, empty ones included, all draggable but Other', async () => {
    stubFetch({
      [GROUPED]: () => json(groupedSkillsFixture),
      [CATEGORIES]: () => json([...skillCategoriesFixture, { id: 4, name: 'Data', position: 4 }])
    });
    renderWithQuery(<SkillList />);

    const cards = within(await screen.findByRole('list', { name: 'Categories' }));
    await cards.findByRole('button', { name: 'Reorder Data' });
    for (const name of ['LLMs & AI', 'Backend', 'Mobile', 'Data']) {
      expect(cards.getByRole('button', { name: `Reorder ${name}` })).toBeTruthy();
    }
    expect(cards.queryByRole('button', { name: 'Reorder Other' })).toBeNull();
    expect(cards.getByText(/No skills yet/).closest('li')?.textContent).toContain('Data');
    expect(cards.getAllByRole('button', { name: 'Add skill' })).toHaveLength(5);
  });

  it('shows the empty state for { total: 0, groups: [] }', async () => {
    stubFetch({ [GROUPED]: () => json({ total: 0, groups: [] }) });
    renderWithQuery(<SkillList />);

    expect(await screen.findByText('No skills yet')).toBeTruthy();
    expect(groupLists()).toHaveLength(0);
  });

  it('changes the category from the edit form with the CV skill id and refetches so the skill moves', async () => {
    let grouped = groupedSkillsFixture;
    const fetchMock = stubFetch({
      [GROUPED]: () => json(grouped),
      ...categoriesRoute,
      'GET /api/proxy/cvs/current': () => json({}),
      'PATCH /api/proxy/cvs/current/skills/2': () => {
        grouped = {
          total: 4,
          groups: [
            {
              category: categoryRef(2),
              skills: [...groupedSkillsFixture.groups[0].skills, skillItem(2, 'Flutter')]
            },
            groupedSkillsFixture.groups[1]
          ]
        };
        return json({});
      }
    });
    renderWithQuery(<SkillList />);

    await userEvent.click(await screen.findByRole('button', { name: 'Open actions for Flutter' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    await userEvent.click(await screen.findByRole('combobox', { name: 'Category' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Backend' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(screen.queryByRole('list', { name: /Mobile/ })).toBeNull());
    const patch = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH');
    expect(JSON.parse(String(patch?.[1]?.body))).toEqual({ category_id: 2 });
    expect(skillNames(groupLists()[1])).toEqual(['Zig', 'Elixir', 'Flutter']);
    expect(fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/grouped'))).toHaveLength(
      2
    );
  });

  it('deletes with the CV skill id, never the catalog skill_id', async () => {
    const fetchMock = stubFetch({
      [GROUPED]: () => json(groupedSkillsFixture),
      ...categoriesRoute,
      'GET /api/proxy/cvs/current': () => json({}),
      'DELETE /api/proxy/cvs/current/skills/3': () => new Response(null, { status: 204 })
    });
    renderWithQuery(<SkillList />);

    await userEvent.click(await screen.findByRole('button', { name: 'Open actions for Agents' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: /Delete/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Delete' }));

    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(true)
    );
    expect(fetchMock.mock.calls.map(([url]) => String(url))).not.toContain(
      '/api/proxy/cvs/current/skills/503'
    );
  });

  it('groups the skills page by category', async () => {
    stubFetch({
      'GET /api/proxy/cvs/current/skills/grouped': () =>
        json({
          total: 1,
          groups: [
            {
              category: 'Backend',
              skills: [{ id: 7, skill_id: 107, name: 'FastAPI' }]
            }
          ]
        })
    });
    renderWithQuery(
      <NuqsTestingAdapter>
        <SkillList />
      </NuqsTestingAdapter>
    );

    expect(await screen.findByText('FastAPI')).toBeTruthy();
    expect(screen.queryByRole('combobox', { name: 'Category of FastAPI' })).toBeNull();
  });
});
