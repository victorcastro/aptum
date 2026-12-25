import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, expectTypeOf, it } from 'vitest';

import type { ProfileSkillItem, ProfileSkillsGrouped } from '@/lib/api/generated/models';
import { ListSkillsGroupedResponse } from '@/lib/api/generated/zod/profile/profile.zod';
import { categoryRef, skillCategoriesFixture } from '@/test/fixtures';
import { json, renderWithQuery, stubFetch } from '@/test/utils';
import { SkillFormDialog } from './skill-form-dialog';
import { SkillList } from './skill-list';

const GROUPED = 'GET /api/proxy/profile/me/skills/grouped';
const CATEGORIES = 'GET /api/proxy/profile/me/skill-categories';
const categoriesRoute = { [CATEGORIES]: () => json(skillCategoriesFixture) };

const item = (id: number, name: string): ProfileSkillItem => ({ id, skill_id: 500 + id, name });

const response: ProfileSkillsGrouped = {
  total: 5,
  groups: [
    { category: categoryRef(2), skills: [item(1, 'Zig'), item(4, 'Elixir')] },
    { category: categoryRef(1), skills: [item(3, 'Agents')] },
    { category: categoryRef(3), skills: [item(2, 'Flutter')] },
    { category: null, skills: [item(6, 'Excel')] }
  ]
};

const groupLists = () =>
  screen.queryAllByRole('list').filter((list) => list.hasAttribute('data-skill-group'));

const skillNames = (list: HTMLElement) =>
  within(list)
    .getAllByRole('listitem')
    .map((item) => item.querySelector('span.font-medium')?.textContent);

describe('grouped skills contract', () => {
  it('items are flat, with both ids and no nested skill or category', () => {
    expectTypeOf<ProfileSkillItem>().toHaveProperty('skill_id').toEqualTypeOf<number>();
    expectTypeOf<ProfileSkillItem>().not.toHaveProperty('skill');
    expectTypeOf<ProfileSkillItem>().not.toHaveProperty('category');
    expect(ListSkillsGroupedResponse.parse(response)).toEqual(response);
  });
});

describe('skills page from GET /profile/me/skills/grouped', () => {
  it("renders one block per category in the user's order, skills in server order inside", async () => {
    const fetchMock = stubFetch({ [GROUPED]: () => json(response), ...categoriesRoute });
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
      '/api/proxy/profile/me/skills/grouped'
    );
    expect(screen.queryByRole('button', { name: /Move .* (up|down)/ })).toBeNull();
  });

  it('does not show a category selector on each skill', async () => {
    stubFetch({ [GROUPED]: () => json(response), ...categoriesRoute });
    renderWithQuery(<SkillList />);

    await screen.findByRole('list', { name: /Backend/ });
    expect(screen.queryByRole('combobox', { name: /Category of/ })).toBeNull();
  });

  it('renames a category from its card, and Other has no actions', async () => {
    const fetchMock = stubFetch({
      [GROUPED]: () => json(response),
      ...categoriesRoute,
      'GET /api/proxy/profile/me': () => json({}),
      'GET /api/proxy/profile/me/languages': () => json([]),
      'PATCH /api/proxy/profile/me/skill-categories/3': () =>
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
      [GROUPED]: () => json(response),
      ...categoriesRoute,
      'GET /api/proxy/profile/me': () => json({}),
      'GET /api/proxy/profile/me/languages': () => json([]),
      'DELETE /api/proxy/profile/me/skill-categories/3': () => new Response(null, { status: 204 })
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
      [GROUPED]: () => json(response),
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

  it('changes the category from the edit form with the profile skill id and refetches so the skill moves', async () => {
    let grouped = response;
    const fetchMock = stubFetch({
      [GROUPED]: () => json(grouped),
      ...categoriesRoute,
      'GET /api/proxy/profile/me': () => json({}),
      'PATCH /api/proxy/profile/me/skills/2': () => {
        grouped = {
          total: 4,
          groups: [
            {
              category: categoryRef(2),
              skills: [...response.groups[0].skills, item(2, 'Flutter')]
            },
            response.groups[1]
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

  it('deletes with the profile skill id, never the catalog skill_id', async () => {
    const fetchMock = stubFetch({
      [GROUPED]: () => json(response),
      ...categoriesRoute,
      'GET /api/proxy/profile/me': () => json({}),
      'DELETE /api/proxy/profile/me/skills/3': () => new Response(null, { status: 204 })
    });
    renderWithQuery(<SkillList />);

    await userEvent.click(await screen.findByRole('button', { name: 'Open actions for Agents' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: /Delete/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Delete' }));

    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(true)
    );
    expect(fetchMock.mock.calls.map(([url]) => String(url))).not.toContain(
      '/api/proxy/profile/me/skills/503'
    );
  });
});

describe('add skill form', () => {
  it('marks catalog skills the user already has and posts the catalog skill_id', async () => {
    const fetchMock = stubFetch({
      [GROUPED]: () => json(response),
      ...categoriesRoute,
      'GET /api/proxy/skills?q=a': () =>
        json([
          { id: 503, name: 'Agents', slug: 'agents' },
          { id: 777, name: 'Kafka', slug: 'kafka' }
        ]),
      'POST /api/proxy/profile/me/skills': () => json({}, 201),
      'GET /api/proxy/profile/me': () => json({})
    });
    renderWithQuery(<SkillFormDialog onOpenChange={() => {}} />);

    await userEvent.click(screen.getByRole('button', { name: /^Skill/ }));
    await userEvent.type(screen.getByPlaceholderText('Type a skill name…'), 'a');

    const owned = await screen.findByRole('option', { name: /Agents/ });
    expect(owned.textContent).toContain('Already added');
    expect(owned.getAttribute('aria-disabled')).toBe('true');

    await userEvent.click(screen.getByRole('option', { name: /Kafka/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Add skill' }));

    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(true)
    );
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({
      skill_id: 777,
      category_id: null
    });
  });
});
