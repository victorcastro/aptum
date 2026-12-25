import { render } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { bindProfile, getBoundProfile } from '@/lib/profile/profile-binding';
import type { AccountMessage } from '../lib/session-client';
import { SessionSync } from './session-sync';
import { cvId } from '@/test/fixtures';

const channel = vi.hoisted(() => ({
  send: (_message: AccountMessage): void => undefined
}));

vi.mock('../lib/session-client', () => ({
  reloadForAccountChange: vi.fn(),
  takeAccountNotice: () => null,
  subscribeToAccountChanges: (onMessage: (message: AccountMessage) => void) => {
    channel.send = onMessage;
    return () => undefined;
  }
}));

it('forgets the profile when another tab signs out', () => {
  const assign = vi.fn();
  vi.stubGlobal('location', { ...window.location, assign });
  bindProfile(cvId(4));
  render(<SessionSync />);

  channel.send({ type: 'signed-out' });

  expect(getBoundProfile()).toBeNull();
  expect(assign).toHaveBeenCalledWith('/login');
  vi.unstubAllGlobals();
});
