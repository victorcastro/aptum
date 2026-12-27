import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { describe, expect, it, vi } from 'vitest';

import { json, stubFetch } from '@/test/http';
import { renderWithQuery } from '@/test/render';
import { SkillModeration } from './skill-moderation';

describe('SkillModeration', () => {
  it('lists the skills before anything is typed', async () => {
    stubFetch({ 'GET /api/proxy/skills': () => json([{ id: 4, name: 'Python', slug: 'python' }]) });
    renderWithQuery(<SkillModeration />);
    expect(await screen.findByText('Python')).toBeTruthy();
  });

  it('shows the 409 detail when the new name clashes', async () => {
    const detail = 'Another skill has the same name';
    const toastError = vi.spyOn(toast, 'error');
    const fetchMock = stubFetch({
      'GET /api/proxy/skills': () => json([]),
      'GET /api/proxy/skills?q=py': () => json([{ id: 4, name: 'Pyhton', slug: 'pyhton' }]),
      'PATCH /api/proxy/skills/4': () => json({ detail }, 409)
    });
    renderWithQuery(<SkillModeration />);

    await userEvent.type(screen.getByLabelText('Search skills'), 'py');
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Pyhton' }));
    const name = await screen.findByLabelText(/Name/);
    await userEvent.clear(name);
    await userEvent.type(name, 'Python');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith(detail));
    const call = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH');
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({ name: 'Python' });
  });
});
