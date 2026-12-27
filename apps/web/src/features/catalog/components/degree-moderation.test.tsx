import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { describe, expect, it, vi } from 'vitest';

import type { DegreeGroupRead } from '@/lib/api/generated/models';
import { moderatorFixture } from '@/test/fixtures';
import { json, stubFetch, type Routes } from '@/test/http';
import { renderWithQuery } from '@/test/render';
import { DegreeModeration } from './degree-moderation';

const groups: DegreeGroupRead[] = [
  { heading: 'Undergraduate', options: [{ id: 1, name: 'Bachelor of Science' }] },
  { heading: 'Graduate', options: [{ id: 2, name: 'Master of Science' }] }
];

const created = { id: 3, name: 'PhD', level: 'Doctorate', rank: 1 };

function setup(routes: Routes = {}) {
  return stubFetch({
    'GET /api/proxy/users/me': () => json(moderatorFixture),
    'GET /api/proxy/commons/degrees': () => json(groups),
    ...routes
  });
}

describe('DegreeModeration', () => {
  it('lists degrees by level', async () => {
    setup();
    renderWithQuery(<DegreeModeration />);
    expect(await screen.findByText('Bachelor of Science')).toBeTruthy();
    expect(screen.getByText('Master of Science')).toBeTruthy();
    expect(screen.getByText('Undergraduate')).toBeTruthy();
  });

  it('creates a degree in a new level and refetches the list', async () => {
    const fetchMock = setup({ 'POST /api/proxy/commons/degrees': () => json(created, 201) });
    renderWithQuery(<DegreeModeration />);
    await screen.findByText('Bachelor of Science');

    await userEvent.click(screen.getByRole('button', { name: 'New degree' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText(/^Name/), 'PhD');
    await userEvent.click(within(dialog).getByRole('combobox'));
    await userEvent.click(await screen.findByRole('option', { name: 'New level…' }));
    await userEvent.type(within(dialog).getByLabelText(/^New level name/), 'Doctorate');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add degree' }));

    await waitFor(() => {
      const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST');
      expect(JSON.parse(String(post?.[1]?.body))).toEqual({ name: 'PhD', level: 'Doctorate' });
    });
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/commons/degrees')).length
      ).toBeGreaterThan(2)
    );
  });

  it('sends only the changed field when renaming', async () => {
    const fetchMock = setup({
      'PATCH /api/proxy/commons/degrees/1': () =>
        json({ id: 1, name: 'BSc', level: 'Undergraduate', rank: 1 })
    });
    renderWithQuery(<DegreeModeration />);

    await userEvent.click(await screen.findByRole('button', { name: 'Edit Bachelor of Science' }));
    const input = await screen.findByLabelText(/^Name/);
    await userEvent.clear(input);
    await userEvent.type(input, 'BSc');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      const patch = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH');
      expect(JSON.parse(String(patch?.[1]?.body))).toEqual({ name: 'BSc' });
    });
  });

  it('shows a 409 on the name field', async () => {
    setup({
      'POST /api/proxy/commons/degrees': () => json({ detail: 'Degree already exists' }, 409)
    });
    renderWithQuery(<DegreeModeration />);
    await screen.findByText('Bachelor of Science');

    await userEvent.click(screen.getByRole('button', { name: 'New degree' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText(/^Name/), 'Master of Science');
    await userEvent.click(within(dialog).getByRole('combobox'));
    await userEvent.click(await screen.findByRole('option', { name: 'Graduate' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add degree' }));

    expect(await within(dialog).findByText('A degree with this name already exists')).toBeTruthy();
  });

  it('asks for confirmation and reports a degree in use', async () => {
    const toastError = vi.spyOn(toast, 'error');
    const fetchMock = setup({
      'DELETE /api/proxy/commons/degrees/2': () => json({ detail: 'Degree in use' }, 409)
    });
    renderWithQuery(<DegreeModeration />);

    await userEvent.click(await screen.findByRole('button', { name: 'Delete Master of Science' }));
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false);
    await userEvent.click(await screen.findByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith('In use, cannot be deleted'));
  });

  it('refreshes the list when the degree is already gone', async () => {
    const toastError = vi.spyOn(toast, 'error');
    const fetchMock = setup({
      'DELETE /api/proxy/commons/degrees/2': () => json({ detail: 'Not found' }, 404)
    });
    renderWithQuery(<DegreeModeration />);

    await userEvent.click(await screen.findByRole('button', { name: 'Delete Master of Science' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Delete' }));

    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith(
        'This degree no longer exists. The list was refreshed.'
      )
    );
    expect(
      fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/commons/degrees')).length
    ).toBeGreaterThan(1);
  });
});
