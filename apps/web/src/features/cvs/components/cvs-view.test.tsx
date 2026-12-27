import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getListMyCvsQueryKey } from '@/lib/api/generated/endpoints/cvs/cvs';
import { reloadForCvChange } from '@/lib/auth/session-client';
import { cvPath } from '@/lib/cvs/paths';
import { cvFixture, cvId, cvSummary, userFixture } from '@/test/fixtures';
import { json, sentBody } from '@/test/http';
import { renderWithQuery } from '@/test/render';
import { backend, main, stubCvs } from '../test/cvs';
import { CvsView } from './cvs-view';

vi.mock('next/navigation', () => ({ usePathname: () => '/dashboard/settings' }));

const row = async (name: string) => within(await screen.findByRole('listitem', { name }));

beforeEach(() => {
  vi.mocked(reloadForCvChange).mockClear();
});

describe('CvsView', () => {
  it('creates a copy of the current CV and opens it', async () => {
    const fetchMock = stubCvs({
      current: backend,
      routes: { 'POST /api/proxy/cvs': () => json(cvSummary(3, 'Data'), 201) }
    });
    renderWithQuery(<CvsView />);
    await userEvent.click(await screen.findByRole('button', { name: 'New CV' }));
    await userEvent.type(screen.getByRole('textbox', { name: /CV name/ }), ' Data ');
    await userEvent.click(screen.getByRole('button', { name: 'Create CV' }));

    await waitFor(() =>
      expect(reloadForCvChange).toHaveBeenCalledWith(cvId(3), null, cvPath(cvId(3)))
    );
    expect(sentBody(fetchMock, 'POST')).toEqual({ name: 'Data', source_cv_id: cvId(2) });
  });

  it('creates an empty CV', async () => {
    const fetchMock = stubCvs({
      routes: { 'POST /api/proxy/cvs': () => json(cvSummary(3, 'Data'), 201) }
    });
    renderWithQuery(<CvsView />);
    await userEvent.click(await screen.findByRole('button', { name: 'New CV' }));
    await userEvent.type(screen.getByRole('textbox', { name: /CV name/ }), 'Data');
    await userEvent.click(screen.getByRole('radio', { name: /Start empty/ }));
    expect(screen.queryByLabelText('CV to copy')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Create CV' }));

    await waitFor(() => expect(reloadForCvChange).toHaveBeenCalled());
    expect(sentBody(fetchMock, 'POST')).toEqual({ name: 'Data', source_cv_id: null });
  });

  it('shows a repeated name on the field', async () => {
    const detail = 'A CV with that name already exists';
    stubCvs({ routes: { [`PATCH /api/proxy/cvs/${cvId(2)}`]: () => json({ detail }, 409) } });
    renderWithQuery(<CvsView />);
    await userEvent.click((await row('Backend')).getByRole('button', { name: 'Rename Backend' }));
    const input = screen.getByRole('textbox', { name: /CV name/ });
    await userEvent.clear(input);
    await userEvent.type(input, 'Main');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText(detail)).toBeTruthy();
    expect(input.getAttribute('aria-invalid')).toBe('true');
  });

  it('makes another CV the default', async () => {
    const fetchMock = stubCvs({
      routes: {
        [`PUT /api/proxy/cvs/${cvId(2)}/default`]: () => json({ ...backend, is_default: true })
      }
    });
    renderWithQuery(<CvsView />);
    await userEvent.click((await row('Backend')).getByRole('button', { name: 'Make default' }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(`/api/proxy/cvs/${cvId(2)}/default`, expect.anything())
    );
    expect(reloadForCvChange).not.toHaveBeenCalled();
  });

  it('never deletes the default CV', async () => {
    stubCvs();
    renderWithQuery(<CvsView />);
    const button = (await row('Main')).getByRole('button', { name: 'Delete Main' });

    expect((button as HTMLButtonElement).disabled).toBe(true);
  });

  it.each([
    ['the current CV goes back to the default', backend, 1],
    ['another CV stays where it is', main, 0]
  ])('deleting %s', async (_label, current, reloads) => {
    const fetchMock = stubCvs({
      current,
      routes: {
        [`DELETE /api/proxy/cvs/${cvId(2)}`]: () => new Response(null, { status: 204 })
      }
    });
    renderWithQuery(<CvsView />);
    await userEvent.click((await row('Backend')).getByRole('button', { name: 'Delete Backend' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Delete CV' }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(`/api/proxy/cvs/${cvId(2)}`, expect.anything())
    );
    await waitFor(() => expect(reloadForCvChange).toHaveBeenCalledTimes(reloads));
    if (reloads) {
      expect(reloadForCvChange).toHaveBeenCalledWith(null, expect.stringContaining('Backend'));
    }
  });

  it('waits for the current CV before offering actions', async () => {
    let answer!: (response: Response) => void;
    const fetchMock = stubCvs({
      routes: {
        'GET /api/proxy/cvs/current': () => new Promise<Response>((resolve) => (answer = resolve))
      }
    });
    const { queryClient } = renderWithQuery(<CvsView />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    await waitFor(() => expect(queryClient.isFetching()).toBe(1));
    expect(screen.queryByRole('button', { name: 'New CV' })).toBeNull();

    answer(json(cvFixture));
    expect((await row('Main')).getByText('Current')).toBeTruthy();
  });

  it('offers a retry when the current CV fails to load', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    stubCvs({ routes: { 'GET /api/proxy/cvs/current': () => json({}, 500) } });
    renderWithQuery(<CvsView />);

    expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'New CV' })).toBeNull();
  });

  it('cannot be closed while the CV is being created', async () => {
    let answer!: (response: Response) => void;
    stubCvs({
      routes: {
        'POST /api/proxy/cvs': () => new Promise<Response>((resolve) => (answer = resolve))
      }
    });
    renderWithQuery(<CvsView />);
    await userEvent.click(await screen.findByRole('button', { name: 'New CV' }));
    await userEvent.type(screen.getByRole('textbox', { name: /CV name/ }), 'Data');
    await userEvent.click(screen.getByRole('button', { name: 'Create CV' }));

    const cancel = screen.getByRole('button', { name: 'Cancel' });
    await waitFor(() => expect((cancel as HTMLButtonElement).disabled).toBe(true));
    await userEvent.keyboard('{Escape}');
    expect(screen.getByRole('dialog')).toBeTruthy();

    answer(json(cvSummary(3, 'Data'), 201));
    await waitFor(() => expect(reloadForCvChange).toHaveBeenCalledOnce());
  });

  it('stops copying a CV that was deleted elsewhere', async () => {
    let cvs = [main, backend];
    const fetchMock = stubCvs({
      routes: {
        'GET /api/proxy/cvs': () => json(cvs),
        'POST /api/proxy/cvs': () => {
          cvs = [main];
          return json({ detail: 'CV not found' }, 404);
        }
      }
    });
    renderWithQuery(<CvsView />);
    await userEvent.click(await screen.findByRole('button', { name: 'New CV' }));
    await userEvent.type(screen.getByRole('textbox', { name: /CV name/ }), 'Data');
    await userEvent.selectOptions(screen.getByLabelText('CV to copy'), 'Backend');
    await userEvent.click(screen.getByRole('button', { name: 'Create CV' }));
    await waitFor(() => expect(screen.queryByRole('option', { name: 'Backend' })).toBeNull());

    fetchMock.mockClear();
    await userEvent.click(screen.getByRole('button', { name: 'Create CV' }));
    await waitFor(() =>
      expect(sentBody(fetchMock, 'POST')).toEqual({ name: 'Data', source_cv_id: cvId(1) })
    );
  });

  it('keeps an open dialog when a refetch of the list fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let fail = false;
    stubCvs({ routes: { 'GET /api/proxy/cvs': () => (fail ? json({}, 502) : json([main])) } });
    const { queryClient } = renderWithQuery(<CvsView />);
    await userEvent.click(await screen.findByRole('button', { name: 'New CV' }));
    await userEvent.type(screen.getByRole('textbox', { name: /CV name/ }), 'Data');

    fail = true;
    await act(() => queryClient.refetchQueries({ queryKey: getListMyCvsQueryKey() }));
    expect(queryClient.getQueryState(getListMyCvsQueryKey())?.status).toBe('error');
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: /CV name/ }).value).toBe('Data');
  });

  it('offers a retry when the permissions fail to load', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    stubCvs({ cvs: [main], routes: { 'GET /api/proxy/users/me': () => json({}, 500) } });
    renderWithQuery(<CvsView />);

    expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(screen.queryByText('Your account has one CV')).toBeNull();
  });

  it('explains itself to someone without the feature', async () => {
    stubCvs({ user: userFixture, cvs: [main] });
    renderWithQuery(<CvsView />);

    expect(await screen.findByText('Your account has one CV')).toBeTruthy();
  });
});
