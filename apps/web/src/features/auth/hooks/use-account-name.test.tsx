import { screen } from '@testing-library/react';
import { beforeEach, expect, it } from 'vitest';

import { bindProfile } from '@/lib/profile/profile-binding';
import { cvId, profileFixture } from '@/test/fixtures';
import { json, renderWithQuery, stubFetch } from '@/test/utils';
import { useAccountName } from './use-account-name';

const NAMES: Record<string, string> = { '1': 'Old', '2': 'Open', '3': 'Default' };

function Name() {
  return <p>name: {useAccountName()}</p>;
}

function stub(defaultId: number) {
  return stubFetch({
    'GET /api/proxy/profiles': () =>
      json([1, 2, 3].map((id) => ({ id, name: `P${id}`, is_default: id === defaultId }))),
    'GET /api/proxy/profile/me': (init) => {
      const id = new Headers(init?.headers).get('X-Aptum-Profile') ?? '';
      return json({
        ...profileFixture,
        id: Number(id),
        is_default: Number(id) === defaultId,
        first_name: NAMES[id],
        last_name: null
      });
    }
  });
}

beforeEach(() => {
  bindProfile(cvId(2));
});

it('uses the open profile when it is the default', async () => {
  stub(2);
  renderWithQuery(<Name />);
  expect(await screen.findByText('name: Open')).toBeTruthy();
});

it('reads the name of the default profile, not the open one', async () => {
  stub(3);
  renderWithQuery(<Name />);
  expect(await screen.findByText('name: Default')).toBeTruthy();
});
