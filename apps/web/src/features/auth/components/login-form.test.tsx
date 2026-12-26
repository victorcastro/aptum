import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';

import { signIn } from '@/lib/auth/session-client';
import { LoginForm } from './login-form';

const query = vi.hoisted(() => ({ value: '' }));
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(query.value)
}));
vi.mock('@/lib/auth/session-client', () => {
  class SessionError extends Error {
    constructor(
      readonly status: number,
      message: string,
      readonly retryAfterSeconds: number | null = null
    ) {
      super(message);
    }
  }
  return { SessionError, signIn: vi.fn(), endSession: vi.fn() };
});
const { SessionError } = await import('@/lib/auth/session-client');

const assign = vi.fn();

async function submit(search = '') {
  query.value = search;
  render(<LoginForm />);
  await userEvent.type(screen.getByLabelText(/^Email/), 'jane@example.com');
  await userEvent.type(screen.getByLabelText(/^Password/), 'correct horse battery');
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
}

const answer = (must_change_password: boolean) =>
  vi.mocked(signIn).mockResolvedValue({ id: 1, email: 'jane@example.com', must_change_password });

beforeEach(() => {
  assign.mockClear();
  vi.mocked(signIn).mockReset();
  vi.stubGlobal('location', { ...window.location, assign });
});

it('goes to the page the user came from', async () => {
  answer(false);
  await submit('next=%2Fdashboard%2Fsettings');
  expect(signIn).toHaveBeenCalledWith({
    email: 'jane@example.com',
    password: 'correct horse battery'
  });
  expect(assign).toHaveBeenCalledWith('/dashboard/settings');
});

it('ignores a destination on another site', async () => {
  answer(false);
  await submit('next=%2F%5Cevil.example');
  expect(assign).toHaveBeenCalledWith('/dashboard/cv');
});

it('asks for a new password first when it is required', async () => {
  answer(true);
  await submit('next=%2Fdashboard%2Fsettings');
  expect(assign).toHaveBeenCalledWith('/change-password?next=%2Fdashboard%2Fsettings');
});

it.each([
  [new SessionError(401, 'Invalid email or password'), 'Invalid email or password'],
  [new SessionError(403, 'Inactive user'), /has been deactivated/],
  [new SessionError(429, 'x', 90), 'Too many attempts. Wait 2 minutes and try again.']
])('explains a failed sign-in: %s', async (error, message) => {
  vi.mocked(signIn).mockRejectedValue(error);
  await submit();
  expect(await screen.findByText(message)).toBeTruthy();
  expect(assign).not.toHaveBeenCalled();
});

it('shows and hides the password from the keyboard', async () => {
  render(<LoginForm />);
  const password = screen.getByLabelText<HTMLInputElement>(/^Password/);
  await userEvent.type(password, 'correct horse battery');
  expect(password.type).toBe('password');

  await userEvent.tab();
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Show password' }));
  await userEvent.keyboard('{Enter}');
  expect(password.type).toBe('text');
  expect(password.value).toBe('correct horse battery');
  expect(password.autocomplete).toBe('current-password');

  await userEvent.click(screen.getByRole('button', { name: 'Hide password' }));
  expect(password.type).toBe('password');
  expect(signIn).not.toHaveBeenCalled();
});

it('has no sign-up nor other providers', () => {
  render(<LoginForm />);
  expect(screen.getAllByRole('button').map((button) => button.getAttribute('type'))).toEqual([
    'button',
    'submit'
  ]);
  expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
    '/forgot-password'
  ]);
});
