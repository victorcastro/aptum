import { render } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { bindCv, getBoundCv } from '@/lib/cvs/cv-binding';
import type { AccountMessage } from '@/lib/auth/session-client';
import { SessionSync } from './session-sync';
import { cvId } from '@/test/fixtures';

const channel = vi.hoisted(() => ({
  send: (_message: AccountMessage): void => undefined
}));

vi.mock('@/lib/auth/session-client', () => ({
  reloadForAccountChange: vi.fn(),
  takeAccountNotice: () => null,
  subscribeToAccountChanges: (onMessage: (message: AccountMessage) => void) => {
    channel.send = onMessage;
    return () => undefined;
  }
}));

it('forgets the CV when another tab signs out', () => {
  const assign = vi.fn();
  vi.stubGlobal('location', { ...window.location, assign });
  bindCv(cvId(4));
  render(<SessionSync />);

  channel.send({ type: 'signed-out' });

  expect(getBoundCv()).toBeNull();
  expect(assign).toHaveBeenCalledWith('/login');
  vi.unstubAllGlobals();
});
