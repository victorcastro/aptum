import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SidebarProvider } from '@/components/ui/sidebar';
import { AccountChangeGuard } from '@/features/auth/components/account-change-guard';
import { useUnsavedChanges } from '@/hooks/use-unsaved-changes';
import { HOME_PATH } from '@/lib/auth/constants';
import { reloadForCvChange } from '@/lib/auth/session-client';
import { cvExportPath, cvPath } from '@/lib/cvs/paths';
import { cvId, cvSummary, userFixture } from '@/test/fixtures';
import { json, sentBody } from '@/test/http';
import { renderWithQuery } from '@/test/render';
import { backend, main, stubCvs } from '../test/cvs';
import { CvNavGroup } from './cv-nav-group';

const page = vi.hoisted(() => ({ pathname: '/dashboard/settings' }));
vi.mock('next/navigation', () => ({ usePathname: () => page.pathname }));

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

beforeEach(() => {
  page.pathname = '/dashboard/settings';
  vi.mocked(reloadForCvChange).mockClear();
});

describe('CvNavGroup', () => {
  it('shows only the CV when it is the only one and there is no permission', async () => {
    stubCvs({ user: userFixture, cvs: [main] });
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
    stubCvs();
    renderGroup();

    const current = await screen.findByRole('link', { name: 'Main' });
    expect(current.getAttribute('aria-current')).toBe(expected);
    expect(current.hasAttribute('data-active')).toBe(true);
  });

  it('keeps a link to the CV when the current CV fails to load', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    stubCvs({ routes: { 'GET /api/proxy/cvs/current': () => json({}, 500) } });
    renderGroup();

    const link = await screen.findByRole('link', { name: 'My CV' });
    expect(link.getAttribute('href')).toBe(HOME_PATH);
  });

  it('switches but does not create without the permission', async () => {
    stubCvs({ user: userFixture });
    renderGroup();

    const other = await screen.findByRole('button', { name: 'Switch to Backend' });
    expect(screen.queryByRole('button', { name: 'New CV' })).toBeNull();
    await userEvent.click(other);

    expect(reloadForCvChange).toHaveBeenCalledWith(cvId(2), null, cvPath(cvId(2)));
  });

  it('asks before losing unsaved changes of this tab', async () => {
    stubCvs();
    renderGroup(<DirtyPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Switch to Backend' }));

    expect(reloadForCvChange).not.toHaveBeenCalled();
    await userEvent.click(await screen.findByRole('button', { name: 'Switch anyway' }));
    expect(reloadForCvChange).toHaveBeenCalledOnce();
  });

  it('disables New CV at the limit', async () => {
    stubCvs({ cvs: [main, ...[2, 3, 4, 5].map((id) => cvSummary(id, `P${id}`))] });
    renderGroup();

    const item = await screen.findByRole<HTMLButtonElement>('button', { name: /^New CV/ });
    await waitFor(() => expect(item.textContent).toContain('5/5'));
    expect(item.disabled).toBe(true);
  });

  it('marks the current CV and opens the form to add another', async () => {
    stubCvs();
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
    const fetchMock = stubCvs({
      routes: {
        'GET /api/proxy/cvs': () => json(cvs),
        [`PATCH /api/proxy/cvs/${cvId(2)}`]: () => {
          const renamed = cvSummary(2, 'AI Engineer');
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
    expect(sentBody(fetchMock, 'PATCH')).toEqual({ name: 'AI Engineer' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(reloadForCvChange).not.toHaveBeenCalled();
  });

  it('offers a retry when the list fails to load', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let fail = true;
    stubCvs({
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
