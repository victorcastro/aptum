import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SidebarProvider } from '@/components/ui/sidebar';
import { AccountChangeGuard } from '@/features/auth/components/account-change-guard';
import { reloadForCvChange } from '@/lib/auth/session-client';
import { useUnsavedChanges } from '@/hooks/use-unsaved-changes';
import { getListMyCvsQueryKey } from '@/lib/api/generated/endpoints/cvs/cvs';
import type { CurrentUserRead, CVSummary } from '@/lib/api/generated/models';
import { adminFixture, cvId, cvFixture, userFixture } from '@/test/fixtures';
import { HOME_PATH } from '@/lib/auth/constants';
import { cvExportPath, cvPath } from '@/lib/cvs/paths';
import { json, renderWithQuery, stubFetch } from '@/test/utils';
import { CvNavGroup } from './cv-nav-group';
import { CvsView } from './cvs-view';

const page = vi.hoisted(() => ({ pathname: '/dashboard/settings' }));
vi.mock('next/navigation', () => ({ usePathname: () => page.pathname }));

const summary = (id: number, name: string, is_default = false): CVSummary => ({
  id: cvId(id),
  name,
  is_default,
  headline: null,
  created_at: '2026-12-22T12:00:00Z'
});
const main = summary(1, 'Main', true);
const backend = summary(2, 'Backend');

interface Setup {
  user?: CurrentUserRead;
  cvs?: CVSummary[];
  current?: CVSummary;
  routes?: Parameters<typeof stubFetch>[0];
}

function stub({ user = adminFixture, cvs = [main, backend], current = main, routes }: Setup = {}) {
  return stubFetch({
    'GET /api/proxy/users/me': () => json(user),
    'GET /api/proxy/cvs': () => json(cvs),
    'GET /api/proxy/cvs/current': () =>
      json({
        ...cvFixture,
        id: current.id,
        name: current.name,
        is_default: current.is_default
      }),
    ...routes
  });
}

const bodyOf = (fetchMock: ReturnType<typeof stubFetch>, method: string) =>
  JSON.parse(String(fetchMock.mock.calls.find(([, init]) => init?.method === method)?.[1]?.body));

function DirtyPage() {
  useUnsavedChanges(true);
  return null;
}

const renderGroup = (extra?: React.ReactNode) =>
  renderWithQuery(
    <SidebarProvider>
      <CvNavGroup />
      <AccountChangeGuard />
      {extra}
    </SidebarProvider>
  );

const row = async (name: string) => within(await screen.findByRole('listitem', { name }));

beforeEach(() => {
  page.pathname = '/dashboard/settings';
  vi.mocked(reloadForCvChange).mockClear();
});

describe('CvNavGroup', () => {
  it('shows only the CV when it is the only one and there is no permission', async () => {
    stub({ user: userFixture, cvs: [main] });
    renderGroup();

    const current = await screen.findByRole('link', { name: 'Main' });
    expect(current.getAttribute('href')).toBe(cvPath(main.id));
    expect(screen.queryByRole('link', { name: 'Manage CVs' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^New CV/ })).toBeNull();
  });

  it.each([
    [cvPath(cvId(1)), 'page'],
    [cvExportPath(cvId(1)), 'true']
  ])('marks the CV on %s', async (pathname, expected) => {
    page.pathname = pathname;
    stub();
    renderGroup();

    const current = await screen.findByRole('link', { name: 'Main' });
    expect(current.getAttribute('aria-current')).toBe(expected);
    expect(current.hasAttribute('data-active')).toBe(true);
  });

  it('keeps a link to the CV when the current CV fails to load', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    stub({ routes: { 'GET /api/proxy/cvs/current': () => json({}, 500) } });
    renderGroup();

    const link = await screen.findByRole('link', { name: 'My CV' });
    expect(link.getAttribute('href')).toBe(HOME_PATH);
  });

  it('switches but does not create without the permission', async () => {
    stub({ user: userFixture });
    renderGroup();

    const other = await screen.findByRole('button', { name: 'Switch to Backend' });
    expect(screen.queryByRole('button', { name: 'New CV' })).toBeNull();
    await userEvent.click(other);

    expect(reloadForCvChange).toHaveBeenCalledWith(cvId(2), null, cvPath(cvId(2)));
  });

  it('asks before losing unsaved changes of this tab', async () => {
    stub();
    renderGroup(<DirtyPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Switch to Backend' }));

    expect(reloadForCvChange).not.toHaveBeenCalled();
    await userEvent.click(await screen.findByRole('button', { name: 'Switch anyway' }));
    expect(reloadForCvChange).toHaveBeenCalledOnce();
  });

  it('disables New CV at the limit', async () => {
    stub({ cvs: [main, ...[2, 3, 4, 5].map((id) => summary(id, `P${id}`))] });
    renderGroup();

    const item = await screen.findByRole<HTMLButtonElement>('button', { name: /^New CV/ });
    await waitFor(() => expect(item.textContent).toContain('5/5'));
    expect(item.disabled).toBe(true);
  });

  it('marks the current CV and opens the form to add another', async () => {
    stub();
    renderGroup();

    const current = await screen.findByRole('link', { name: 'Main' });
    expect(current.getAttribute('aria-current')).toBeNull();
    expect(current.hasAttribute('data-active')).toBe(false);
    await screen.findByRole('button', { name: 'Switch to Backend' });
    await userEvent.click(screen.getByRole('button', { name: 'New CV' }));
    expect(await screen.findByRole('dialog', { name: 'New CV' })).toBeTruthy();
    expect(screen.getByRole('textbox', { name: /CV name/ })).toBeTruthy();
  });

  it('renames a CV without switching to it', async () => {
    let cvs = [main, backend];
    const fetchMock = stub({
      routes: {
        'GET /api/proxy/cvs': () => json(cvs),
        [`PATCH /api/proxy/cvs/${cvId(2)}`]: () => {
          const renamed = summary(2, 'AI Engineer');
          cvs = [main, renamed];
          return json(renamed);
        }
      }
    });
    renderGroup();
    await userEvent.click(await screen.findByRole('button', { name: 'Rename Backend' }));
    const input = screen.getByRole<HTMLInputElement>('textbox', { name: /CV name/ });
    expect(input.value).toBe('Backend');
    await userEvent.clear(input);
    await userEvent.type(input, 'AI Engineer');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('button', { name: 'Switch to AI Engineer' })).toBeTruthy();
    expect(bodyOf(fetchMock, 'PATCH')).toEqual({ name: 'AI Engineer' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(reloadForCvChange).not.toHaveBeenCalled();
  });

  it('offers a retry when the list fails to load', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let fail = true;
    stub({
      routes: { 'GET /api/proxy/cvs': () => (fail ? json({}, 500) : json([main, backend])) }
    });
    renderGroup();

    const retry = await screen.findByRole('button', { name: /Try again/ });
    const create = screen.getByRole<HTMLButtonElement>('button', { name: 'New CV' });
    expect(create.disabled).toBe(true);
    expect(screen.queryByText('0/5')).toBeNull();

    fail = false;
    await userEvent.click(retry);
    expect(await screen.findByRole('button', { name: 'Switch to Backend' })).toBeTruthy();
  });
});

describe('CvsView', () => {
  it('creates a copy of the current CV and opens it', async () => {
    const fetchMock = stub({
      current: backend,
      routes: { 'POST /api/proxy/cvs': () => json(summary(3, 'Data'), 201) }
    });
    renderWithQuery(<CvsView />);
    await userEvent.click(await screen.findByRole('button', { name: 'New CV' }));
    await userEvent.type(screen.getByRole('textbox', { name: /CV name/ }), ' Data ');
    await userEvent.click(screen.getByRole('button', { name: 'Create CV' }));

    await waitFor(() =>
      expect(reloadForCvChange).toHaveBeenCalledWith(cvId(3), null, cvPath(cvId(3)))
    );
    expect(bodyOf(fetchMock, 'POST')).toEqual({ name: 'Data', source_cv_id: cvId(2) });
  });

  it('creates an empty CV', async () => {
    const fetchMock = stub({
      routes: { 'POST /api/proxy/cvs': () => json(summary(3, 'Data'), 201) }
    });
    renderWithQuery(<CvsView />);
    await userEvent.click(await screen.findByRole('button', { name: 'New CV' }));
    await userEvent.type(screen.getByRole('textbox', { name: /CV name/ }), 'Data');
    await userEvent.click(screen.getByRole('radio', { name: /Start empty/ }));
    expect(screen.queryByLabelText('CV to copy')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Create CV' }));

    await waitFor(() => expect(reloadForCvChange).toHaveBeenCalled());
    expect(bodyOf(fetchMock, 'POST')).toEqual({ name: 'Data', source_cv_id: null });
  });

  it('shows a repeated name on the field', async () => {
    const detail = 'A CV with that name already exists';
    stub({ routes: { [`PATCH /api/proxy/cvs/${cvId(2)}`]: () => json({ detail }, 409) } });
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
    const fetchMock = stub({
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
    stub();
    renderWithQuery(<CvsView />);
    const button = (await row('Main')).getByRole('button', { name: 'Delete Main' });

    expect((button as HTMLButtonElement).disabled).toBe(true);
  });

  it.each([
    ['the current CV goes back to the default', backend, 1],
    ['another CV stays where it is', main, 0]
  ])('deleting %s', async (_label, current, reloads) => {
    const fetchMock = stub({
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
    const fetchMock = stub({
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
    stub({ routes: { 'GET /api/proxy/cvs/current': () => json({}, 500) } });
    renderWithQuery(<CvsView />);

    expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'New CV' })).toBeNull();
  });

  it('cannot be closed while the CV is being created', async () => {
    let answer!: (response: Response) => void;
    stub({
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

    answer(json(summary(3, 'Data'), 201));
    await waitFor(() => expect(reloadForCvChange).toHaveBeenCalledOnce());
  });

  it('stops copying a CV that was deleted elsewhere', async () => {
    let cvs = [main, backend];
    const fetchMock = stub({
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
      expect(bodyOf(fetchMock, 'POST')).toEqual({ name: 'Data', source_cv_id: cvId(1) })
    );
  });

  it('keeps an open dialog when a refetch of the list fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let fail = false;
    stub({ routes: { 'GET /api/proxy/cvs': () => (fail ? json({}, 502) : json([main])) } });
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
    stub({ cvs: [main], routes: { 'GET /api/proxy/users/me': () => json({}, 500) } });
    renderWithQuery(<CvsView />);

    expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(screen.queryByText('Your account has one CV')).toBeNull();
  });

  it('explains itself to someone without the feature', async () => {
    stub({ user: userFixture, cvs: [main] });
    renderWithQuery(<CvsView />);

    expect(await screen.findByText('Your account has one CV')).toBeTruthy();
  });
});
