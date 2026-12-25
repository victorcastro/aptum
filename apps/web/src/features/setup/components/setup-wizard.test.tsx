import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';

import { json, stubFetch } from '@/test/utils';
import type { SetupStatus } from '../schemas/setup';
import { SetupWizard } from './setup-wizard';

const CODE = 'ABCD-EFGH';
const PASSWORD = 'correct horse battery';
const DATABASE_URL = 'postgresql://aptum:s3cret@db.example.com/aptum';

const status = (overrides: Partial<SetupStatus> = {}): SetupStatus => ({
  state: 'database_required',
  database_from_env: false,
  bundled_database_available: true,
  version: '0.1.0',
  ...overrides
});
const ready = status({ state: 'setup_required' });
const installed = status({ state: 'installed', version: null });
const noContent = () => new Response(null, { status: 204 });
const heading = (name: string) => screen.findByRole('heading', { name });
const click = (name: string) => userEvent.click(screen.getByRole('button', { name }));

function start(initial: SetupStatus, routes: Parameters<typeof stubFetch>[0] = {}) {
  const fetchMock = stubFetch({
    'GET /api/setup/status': () => json(initial),
    'POST /api/setup/verify-code': noContent,
    ...routes
  });
  render(<SetupWizard initialStatus={initial} />);
  return fetchMock;
}

async function enterCode() {
  await userEvent.type(screen.getByLabelText(/^Setup code/), CODE);
  await click('Continue');
}

async function useOwnDatabase(url: string) {
  await userEvent.click(await screen.findByRole('radio', { name: 'External database' }));
  await userEvent.type(screen.getByLabelText(/^Connection URL/), url);
}

const progress = () => within(screen.getByRole('navigation', { name: 'Setup progress' }));

async function fillAdmin() {
  await userEvent.type(await screen.findByLabelText(/^First name/), 'Jane');
  await userEvent.type(screen.getByLabelText(/^Last name/), 'Example');
  await userEvent.type(screen.getByLabelText(/^Email/), 'jane@example.com');
  await userEvent.type(screen.getByLabelText(/^Password/), PASSWORD);
  await userEvent.type(screen.getByLabelText(/^Confirm password/), PASSWORD);
  await click('Continue');
}

it('prepares the bundled database by itself and installs', async () => {
  const fetchMock = start(status(), {
    'POST /api/setup/database': () => json(ready),
    'POST /api/setup/install': () => json(installed, 201)
  });

  await enterCode();
  await heading('Create your account');
  expect(progress().queryByText('Database')).toBeNull();
  await fillAdmin();
  await userEvent.clear(await screen.findByLabelText(/^Name of your Aptum/));
  await userEvent.type(screen.getByLabelText(/^Name of your Aptum/), 'Acme CVs');
  await userEvent.click(screen.getByRole('switch', { name: 'Add a sample CV' }));
  await click('Install');

  await heading('Aptum is ready');
  expect(screen.getByRole('link', { name: 'Go to sign in' }).getAttribute('href')).toBe('/login');
  const bodyOf = (url: string) =>
    JSON.parse(String(fetchMock.mock.calls.find(([input]) => input === url)?.[1]?.body));
  expect(bodyOf('/api/setup/database')).toEqual({ mode: 'bundled' });
  expect(bodyOf('/api/setup/install')).toEqual({
    installation_name: 'Acme CVs',
    install_demo: true,
    multi_accounts: false,
    admin: {
      first_name: 'Jane',
      last_name: 'Example',
      email: 'jane@example.com',
      password: PASSWORD
    }
  });
  for (const [url, init] of fetchMock.mock.calls) {
    expect(String(url)).not.toContain(CODE);
    if (init?.method === 'POST') {
      expect(new Headers(init.headers).get('X-Aptum-Setup-Code')).toBe(CODE);
    }
  }
  const stored = JSON.stringify({ ...window.localStorage, ...window.sessionStorage });
  expect(stored).not.toContain(CODE);
  expect(stored).not.toContain(PASSWORD);
});

it('tests an external database and drops the result when the URL changes', async () => {
  start(ready, {
    'POST /api/setup/database/test': (init) => {
      expect(JSON.parse(String(init?.body))).toEqual({ mode: 'external', url: DATABASE_URL });
      return json({
        ok: true,
        postgres_version: '17.2',
        vector_available: false,
        has_aptum_data: true,
        error: null,
        warnings: ['pgvector is not installed']
      });
    }
  });
  await enterCode();
  await heading('Create your account');
  await click('Use my own database');
  await useOwnDatabase(DATABASE_URL);
  await click('Test connection');

  expect(await screen.findByText('Connection works')).toBeTruthy();
  expect(screen.getByText('17.2')).toBeTruthy();
  expect(screen.getByText('Not available')).toBeTruthy();
  expect(screen.getByText('pgvector is not installed')).toBeTruthy();
  expect(screen.getByText(/already has Aptum data/)).toBeTruthy();

  await userEvent.type(screen.getByLabelText(/^Connection URL/), 'x');
  expect(screen.queryByText('Connection works')).toBeNull();
});

it('offers the database step when the bundled one cannot be prepared', async () => {
  start(status(), {
    'POST /api/setup/database/test': () =>
      json({
        ok: false,
        postgres_version: null,
        vector_available: false,
        has_aptum_data: false,
        error: 'Wrong user or password',
        warnings: []
      }),
    'POST /api/setup/database': () => json({ detail: 'Wrong user or password' }, 400)
  });
  await enterCode();
  await heading('Choose the database');
  expect(screen.getByText('Could not use this database')).toBeTruthy();
  expect(screen.getByText('Wrong user or password')).toBeTruthy();
  await click('Test connection');
  expect(await screen.findByText('Could not connect')).toBeTruthy();
  await click('Continue');
  expect(await screen.findByText('Could not use this database')).toBeTruthy();
  expect(await heading('Choose the database')).toBeTruthy();
});

it('disables the bundled database when it is not available', async () => {
  start(status({ bundled_database_available: false }));
  await enterCode();
  const bundled = await screen.findByRole('radio', { name: 'Bundled database' });
  expect(bundled.getAttribute('aria-disabled') ?? bundled.getAttribute('data-disabled')).not.toBe(
    null
  );
  expect(screen.getByLabelText(/^Connection URL/)).toBeTruthy();
});

it('has no database step when the environment sets the database', async () => {
  start(status({ state: 'setup_required', database_from_env: true }));
  expect(progress().queryByText('Database')).toBeNull();
  await enterCode();
  await heading('Create your account');
  expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Use my own database' })).toBeNull();
});

it('resumes on the account after a reload and can switch to another database', async () => {
  start(ready);
  await enterCode();
  await heading('Create your account');
  await click('Use my own database');
  await heading('Choose the database');
  expect(progress().getByText('Database')).toBeTruthy();
  await click('Keep this database');
  await heading('Create your account');
  await click('Back');
  await heading('Choose the database');
});

it('finishes without an administrator on a database that already has users', async () => {
  start(status(), { 'POST /api/setup/database': () => json(installed) });
  await enterCode();
  await heading('Aptum was already installed');
});

it('reports a wrong code and the wait after too many', async () => {
  const answers = [
    json({ detail: 'Invalid setup code' }, 403),
    new Response('{"detail":"Too many attempts"}', {
      status: 429,
      headers: { 'retry-after': '30' }
    })
  ];
  start(status(), { 'POST /api/setup/verify-code': () => answers.shift()! });
  await enterCode();
  expect(await screen.findByText('That setup code is not valid.')).toBeTruthy();
  await click('Continue');
  expect(await screen.findByText('Too many attempts. Wait 30 seconds and try again.')).toBeTruthy();
});

it('asks for the code again when it changed on the server', async () => {
  start(status({ bundled_database_available: false }), {
    'POST /api/setup/database': () => json({ detail: 'Invalid setup code' }, 403)
  });
  await enterCode();
  await heading('Choose the database');
  await userEvent.type(screen.getByLabelText(/^Connection URL/), DATABASE_URL);
  await click('Continue');
  expect(await screen.findByText(/no longer valid/)).toBeTruthy();
  expect(screen.getByLabelText<HTMLInputElement>(/^Setup code/).value).toBe('');
});

it('returns to the administrator when the API rejects a field', async () => {
  start(ready, {
    'POST /api/setup/install': () =>
      json(
        { detail: [{ loc: ['body', 'admin', 'email'], msg: 'Not a valid email', type: 'x' }] },
        422
      )
  });
  await enterCode();
  await fillAdmin();
  await click('Install');
  expect(await screen.findByText('Not a valid email')).toBeTruthy();
  expect(screen.getByLabelText<HTMLInputElement>(/^First name/).value).toBe('Jane');
});

it('recovers when the installation finished but the answer was lost', async () => {
  let current = ready;
  start(ready, {
    'GET /api/setup/status': () => json(current),
    'POST /api/setup/install': () => {
      current = installed;
      return json({ detail: 'The Aptum API is not reachable' }, 502);
    }
  });
  await enterCode();
  await fillAdmin();
  await click('Install');
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Aptum is ready' })).toBeTruthy());
});

it('leaves for the error page when the database stops answering', async () => {
  const assign = vi.fn();
  vi.stubGlobal('location', { ...window.location, assign });
  start(ready, {
    'POST /api/setup/install': () => json({ detail: 'Database unavailable' }, 503)
  });
  await enterCode();
  await fillAdmin();
  await click('Install');
  await waitFor(() => expect(assign).toHaveBeenCalledWith('/unavailable?next=%2Fsetup'));
});

it('continues with the administrator when DATABASE_URL already sets the database', async () => {
  let current = status();
  start(current, {
    'GET /api/setup/status': () => json(current),
    'POST /api/setup/database': () => {
      current = status({ state: 'setup_required', database_from_env: true });
      return json({ detail: 'The database is set by DATABASE_URL' }, 409);
    }
  });
  await enterCode();
  await heading('Create your account');
  expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
});

it('returns to the database when none is chosen at install time', async () => {
  let current = ready;
  start(ready, {
    'GET /api/setup/status': () => json(current),
    'POST /api/setup/install': () => {
      current = status();
      return json({ detail: 'Database required' }, 409);
    }
  });
  await enterCode();
  await fillAdmin();
  await click('Install');
  await heading('Choose the database');
  expect(screen.getByText('Database required')).toBeTruthy();
});

it('shows why the installation failed and keeps the options', async () => {
  start(ready, {
    'POST /api/setup/install': () => json({ detail: 'The database could not be prepared' }, 400)
  });
  await enterCode();
  await fillAdmin();
  await click('Install');
  expect(await screen.findByText('The database could not be prepared')).toBeTruthy();
  await heading('Options');
});
