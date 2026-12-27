import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { CVSkillItem } from '@/lib/api/generated/models';
import { categoryRef } from '@/test/fixtures';
import { json, readBody, requestsOf, sentBody, stubFetch, type FetchMock } from '@/test/http';
import { renderWithQuery } from '@/test/render';
import { categoriesRoute, GROUPED, groupedSkillsFixture } from '../test/grouped-skills';
import { SkillFormDialog } from './skill-form-dialog';

const stubPatchOf = ({ id, skill_id, name }: CVSkillItem, slug: string, categoryId: number) =>
  stubFetch({
    ...categoriesRoute,
    [`PATCH /api/proxy/cvs/current/skills/${id}`]: (init) =>
      json({
        id,
        skill: { id: skill_id, name, slug },
        category: categoryRef(categoryId),
        ...readBody(init)
      })
  });

const patchCalls = (fetchMock: FetchMock) => requestsOf(fetchMock, 'PATCH');

const patchBody = (fetchMock: FetchMock) => sentBody(fetchMock, 'PATCH');

const patchBodies = (fetchMock: FetchMock) =>
  patchCalls(fetchMock).map(([, init]) => readBody(init));

describe('skill category', () => {
  const cvSkill: CVSkillItem = { id: 7, skill_id: 107, name: 'FastAPI' };
  const stubSkillPatch = () => stubPatchOf(cvSkill, 'fastapi', 2);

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
      <SkillFormDialog cvSkill={cvSkill} category={categoryRef(2)} onOpenChange={() => {}} />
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
      <SkillFormDialog cvSkill={cvSkill} category={categoryRef(2)} onOpenChange={() => {}} />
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
      <SkillFormDialog cvSkill={cvSkill} category={categoryRef(2)} onOpenChange={onOpenChange} />
    );

    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Category' }).textContent).toContain('Backend')
    );
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(patchBodies(fetchMock)).toEqual([]);
  });
});

describe('skill PATCH payloads', () => {
  const cvSkill: CVSkillItem = { id: 11, skill_id: 211, name: 'Kotlin' };
  const stubSkillPatch = () => stubPatchOf(cvSkill, 'kotlin', 3);

  it('edit form sends only category_id', async () => {
    const fetchMock = stubSkillPatch();
    renderWithQuery(
      <SkillFormDialog cvSkill={cvSkill} category={categoryRef(3)} onOpenChange={() => {}} />
    );

    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Category' }).textContent).toContain('Mobile')
    );
    await userEvent.click(screen.getByRole('combobox', { name: 'Category' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Backend' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(patchCalls(fetchMock)).toHaveLength(1));
    expect(patchBody(fetchMock)).toEqual({ category_id: 2 });
  });
});

describe('add skill form', () => {
  it('marks catalog skills the user already has and posts the catalog skill_id', async () => {
    const fetchMock = stubFetch({
      [GROUPED]: () => json(groupedSkillsFixture),
      ...categoriesRoute,
      'GET /api/proxy/skills?q=a': () =>
        json([
          { id: 503, name: 'Agents', slug: 'agents' },
          { id: 777, name: 'Kafka', slug: 'kafka' }
        ]),
      'POST /api/proxy/cvs/current/skills': () => json({}, 201),
      'GET /api/proxy/cvs/current': () => json({})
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
