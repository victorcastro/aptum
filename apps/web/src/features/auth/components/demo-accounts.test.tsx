import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';

import { DemoAccounts } from './demo-accounts';

const seeder = readFileSync(resolve(process.cwd(), '../api/aptum_api/db/seed_demo.py'), 'utf-8');
const seeded = [...seeder.matchAll(/SeedUser\([^)]*?"([^"]+@aptum\.test)"/g)].map((m) => m[1]);

it('copies the accounts and the password of the demo seeder', async () => {
  const writeText = vi.fn(async (_text: string) => {});
  const user = userEvent.setup();
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  render(<DemoAccounts />);

  expect(screen.getAllByRole('button')).toHaveLength(seeded.length + 1);
  for (const email of seeded) {
    await user.click(screen.getByRole('button', { name: `Copy ${email}` }));
    expect(writeText).toHaveBeenLastCalledWith(email);
  }
  await user.click(screen.getByRole('button', { name: 'Copy the password' }));
  expect(seeder).toContain(`DEMO_PASSWORD = "${writeText.mock.lastCall?.[0]}"`);
});
