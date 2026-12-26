import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { describe, expect, it, vi } from 'vitest';

import { skillCategoriesFixture } from '@/test/fixtures';
import { json, renderWithQuery, stubFetch } from '@/test/utils';
import { AddCategoryButton } from './add-category-button';

const URL = '/api/proxy/cvs/current/skill-categories';
const CATEGORIES = `GET ${URL}`;

const callsTo = (fetchMock: ReturnType<typeof stubFetch>, method: string) =>
  fetchMock.mock.calls.filter(([, init]) => init?.method === method);

describe('AddCategoryButton', () => {
  it('opens a dialog, creates the category and closes', async () => {
    const fetchMock = stubFetch({
      [CATEGORIES]: () => json(skillCategoriesFixture),
      [`POST ${URL}`]: () => json({ id: 9, name: 'Data', position: 4 }, 201)
    });
    renderWithQuery(<AddCategoryButton />);

    await userEvent.click(screen.getByRole('button', { name: 'Add category' }));
    await userEvent.type(await screen.findByLabelText('New category name'), 'Data{Enter}');

    await waitFor(() => expect(callsTo(fetchMock, 'POST')).toHaveLength(1));
    expect(JSON.parse(String(callsTo(fetchMock, 'POST')[0][1]?.body))).toEqual({ name: 'Data' });
    await waitFor(() => expect(screen.queryByLabelText('New category name')).toBeNull());
  });

  it('shows the 409 detail on a duplicate name', async () => {
    const detail = 'A skill category with this name already exists';
    const toastError = vi.spyOn(toast, 'error');
    stubFetch({
      [CATEGORIES]: () => json(skillCategoriesFixture),
      [`POST ${URL}`]: () => json({ detail }, 409)
    });
    renderWithQuery(<AddCategoryButton />);

    await userEvent.click(screen.getByRole('button', { name: 'Add category' }));
    await userEvent.type(await screen.findByLabelText('New category name'), 'Backend{Enter}');

    await waitFor(() => expect(toastError).toHaveBeenCalledWith(detail));
    expect(screen.getByLabelText('New category name')).toBeTruthy();
  });
});
