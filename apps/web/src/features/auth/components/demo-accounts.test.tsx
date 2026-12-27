import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';

import { DemoAccounts } from './demo-accounts';

const seeder = readFileSync(resolve(process.cwd(), '../api/aptum_api/db/seed_demo.py'), 'utf-8');
const customRole = seeder.match(/CUSTOM_ROLE = \("(\w+)"/)?.[1] ?? '';
const seeded = [
  ...seeder.matchAll(/SeedUser\((?:UserRole\.(\w+)|CUSTOM_ROLE\[0\]), "([^"]+@aptum\.test)"/g)
].map(([, role = customRole, email]) => ({ role: role.replace('_', ' '), email }));
const roles = [...new Set(seeded.map(({ role }) => role))];

const group = (role: string) =>
  within(screen.getByRole('group', { name: new RegExp(`^${role}$`, 'i') }));

it('copies each account and password of the demo seeder from the group of its role', async () => {
  const writeText = vi.fn(async (_text: string) => {});
  const user = userEvent.setup();
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  render(<DemoAccounts />);

  expect(screen.getAllByRole('button')).toHaveLength(seeded.length + roles.length);
  for (const { role, email } of seeded) {
    await user.click(group(role).getByRole('button', { name: `Copy email ${email}` }));
    expect(writeText).toHaveBeenLastCalledWith(email);
  }
  for (const role of roles) {
    await user.click(group(role).getByRole('button', { name: /^Copy password/ }));
    expect(seeder).toContain(`DEMO_PASSWORD = "${writeText.mock.lastCall?.[0]}"`);
  }
  expect(writeText).toHaveBeenCalledTimes(seeded.length + roles.length);
});
