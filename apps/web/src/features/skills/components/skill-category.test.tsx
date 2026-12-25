import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { ProfileSkillItem } from '@/lib/api/generated/models';
import { categoryRef, skillCategoriesFixture } from '@/test/fixtures';
import { json, renderWithQuery, stubFetch } from '@/test/utils';
import { SkillFormDialog } from './skill-form-dialog';

const profileSkill: ProfileSkillItem = {
  id: 7,
  skill_id: 107,
  name: 'FastAPI'
};

function stubSkillPatch() {
  return stubFetch({
    'GET /api/proxy/profile/me/skill-categories': () => json(skillCategoriesFixture),
    'PATCH /api/proxy/profile/me/skills/7': (init) =>
      json({
        id: 7,
        skill: { id: 107, name: 'FastAPI', slug: 'fastapi' },
        category: categoryRef(2),
        ...JSON.parse(String(init?.body))
      })
  });
}

const patchBodies = (fetchMock: ReturnType<typeof stubFetch>) =>
  fetchMock.mock.calls
    .filter(([, init]) => init?.method === 'PATCH')
    .map(([, init]) => JSON.parse(String(init?.body)));

describe('skill category', () => {
  it('add form: defaults to Other, sent as null', async () => {
    stubSkillPatch();
    renderWithQuery(<SkillFormDialog onOpenChange={() => {}} />);

    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Category' }).textContent).toContain('Other')
    );
  });

  it('edit form: picking a category sends its id, and only what changed', async () => {
    const fetchMock = stubSkillPatch();
    renderWithQuery(
      <SkillFormDialog
        profileSkill={profileSkill}
        category={categoryRef(2)}
        onOpenChange={() => {}}
      />
    );

    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Category' }).textContent).toContain('Backend')
    );
    await userEvent.click(screen.getByRole('combobox', { name: 'Category' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Mobile' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(patchBodies(fetchMock)).toEqual([{ category_id: 3 }]));
  });

  it('edit form: Other sends category_id null', async () => {
    const fetchMock = stubSkillPatch();
    renderWithQuery(
      <SkillFormDialog
        profileSkill={profileSkill}
        category={categoryRef(2)}
        onOpenChange={() => {}}
      />
    );

    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Category' }).textContent).toContain('Backend')
    );
    await userEvent.click(screen.getByRole('combobox', { name: 'Category' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Other' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(patchBodies(fetchMock)).toEqual([{ category_id: null }]));
  });

  it('edit form: an untouched category is left out of the PATCH', async () => {
    const fetchMock = stubSkillPatch();
    const onOpenChange = vi.fn();
    renderWithQuery(
      <SkillFormDialog
        profileSkill={profileSkill}
        category={categoryRef(2)}
        onOpenChange={onOpenChange}
      />
    );

    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Category' }).textContent).toContain('Backend')
    );
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(patchBodies(fetchMock)).toEqual([]);
  });
});
