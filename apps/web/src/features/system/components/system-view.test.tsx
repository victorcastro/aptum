import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';

import type { SystemInfoRead } from '@/lib/api/generated/models';
import { json, stubFetch } from '@/test/http';
import { renderWithQuery } from '@/test/render';
import { SystemView } from './system-view';

const GIB = 1024 ** 3;
const info: SystemInfoRead = {
  installation_name: 'Example CVs',
  installed_at: '2026-12-25T10:00:00Z',
  api_version: '0.4.0',
  server: {
    hostname: 'a1b2c3d4e5f6',
    operating_system: 'Debian GNU/Linux 12 (bookworm)',
    kernel: '6.8.0',
    architecture: 'x86_64',
    python_version: '3.12.9',
    cpu_count: 4,
    memory_bytes: 8 * GIB,
    environment: 'production',
    started_at: '2026-12-26T08:00:00Z'
  },
  storage: { path: '/data', total_bytes: 100 * GIB, used_bytes: 25 * GIB, free_bytes: 70 * GIB },
  database: {
    host: 'db.example.com',
    port: 5432,
    name: 'aptum',
    postgres_version: '18.1',
    vector_version: '0.8.1',
    migration: '0002',
    size_bytes: 9 * 1024 ** 2
  }
};

const serve = (body: unknown, status = 200) =>
  stubFetch({ 'GET /api/proxy/admin/system': () => json(body, status) });
const valueOf = async (label: string) =>
  (await screen.findByText(label, { selector: 'dt' })).nextElementSibling?.textContent;

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_APP_VERSION', '0.5.0');
  vi.stubEnv('NEXT_PUBLIC_WEB_VERSION', '0.5.1');
});

it('shows what identifies the installation, its versions and its disk', async () => {
  serve(info);
  renderWithQuery(<SystemView />);
  expect(await valueOf('Hostname')).toBe('a1b2c3d4e5f6');
  expect(await valueOf('Address')).toBe(window.location.origin);
  expect(await valueOf('Aptum version')).toBe('0.5.0');
  expect(await valueOf('Web version')).toBe('0.5.1');
  expect(await valueOf('API version')).toBe('0.4.0');
  expect(await valueOf('Available')).toBe('70 GB');
  expect(await valueOf('Used')).toBe('25 GB (25%)');
  expect(await valueOf('Host')).toBe('db.example.com:5432');
  expect(screen.getByRole('progressbar', { name: 'Disk used' })).toBeTruthy();
});

it('keeps the other details when the disk cannot be read', async () => {
  serve({ ...info, storage: null });
  renderWithQuery(<SystemView />);
  expect(await valueOf('Disk')).toBe('Not available');
  expect(await valueOf('Hostname')).toBe('a1b2c3d4e5f6');
  expect(screen.queryByRole('progressbar')).toBeNull();
});

it('copies every detail as text', async () => {
  const writeText = vi.fn(async (_text: string) => {});
  serve(info);
  renderWithQuery(<SystemView />);
  const button = await screen.findByRole('button', { name: 'Copy details' });
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  await userEvent.click(button);
  const text = writeText.mock.calls[0][0];
  expect(text).toContain('Installation\n- Name: Example CVs');
  expect(text).toContain('- Hostname: a1b2c3d4e5f6');
  expect(text).toContain('- Migration: 0002');
  expect(await screen.findByRole('button', { name: 'Copied' })).toBeTruthy();
});

it('offers to try again after an error', async () => {
  serve({ detail: 'Database unavailable' }, 503);
  renderWithQuery(<SystemView />);
  const alert = await screen.findByRole('alert');
  expect(within(alert).getByRole('button', { name: 'Try again' })).toBeTruthy();
});
