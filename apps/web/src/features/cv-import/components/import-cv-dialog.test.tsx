import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { features } from '@/config/features';
import { CvProfileView } from '@/features/cv-profile/components/cv-profile-view';
import { countriesFixture, profileFixture } from '@/test/fixtures';
import { json, renderWithQuery, stubFetch } from '@/test/utils';
import { MAX_CV_BYTES } from '../lib/cv-file';
import { READING_MS } from '../lib/interpret-cv-mock';

const flags = vi.hoisted(() => ({ cvImport: true }));
vi.mock('@/config/features', () => ({ features: flags }));

const pdf = (name = 'my-cv.pdf', content = 'cv') => new File([content], name);

function setup() {
  const fetchMock = stubFetch({
    'GET /api/proxy/profile/me': () => json(profileFixture),
    'GET /api/proxy/profile/me/skills/grouped': () => json({ total: 0, groups: [] }),
    'GET /api/proxy/commons/countries': () => json(countriesFixture)
  });
  renderWithQuery(<CvProfileView />);
  return fetchMock;
}

async function openDialog() {
  const user = userEvent.setup({
    applyAccept: false,
    advanceTimers: vi.advanceTimersByTime
  });
  await user.click(await screen.findByRole('button', { name: 'Import CV' }));
  return user;
}

describe('Import CV', () => {
  beforeEach(() => {
    flags.cvImport = true;
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('is not offered while the flag is off', async () => {
    flags.cvImport = false;
    expect(features.cvImport).toBe(false);
    setup();
    await screen.findByRole('button', { name: 'Edit header' });
    expect(screen.queryByRole('button', { name: 'Import CV' })).toBeNull();
  });

  it('asks for the missing details and lets the user choose what to add', async () => {
    const fetchMock = setup();
    const user = await openDialog();
    await user.upload(screen.getByLabelText('CV file'), pdf());
    await vi.advanceTimersByTimeAsync(READING_MS);

    expect(await screen.findByRole('dialog', { name: 'Clarify some details' })).toBeTruthy();
    await user.click(screen.getByRole('radio', { name: 'Advanced' }));
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    const languages = within(screen.getByRole('region', { name: 'Languages' }));
    expect(languages.getByText('Advanced')).toBeTruthy();
    expect(languages.queryByText('Needs a detail')).toBeNull();
    expect(
      within(screen.getByRole('region', { name: 'Education' })).getAllByText('Needs a detail')
    ).toHaveLength(1);
    expect(screen.getByRole('checkbox', { name: 'Headline' }).ariaChecked).toBe('false');
    expect(screen.getByRole('checkbox', { name: 'About' }).ariaChecked).toBe('true');

    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('radio', { name: 'Advanced' }).ariaChecked).toBe('true');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await user.click(screen.getByRole('button', { name: 'Add to my CV' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(fetchMock.mock.calls.every(([, init]) => (init?.method ?? 'GET') === 'GET')).toBe(true);
  });

  it.each([
    ['another format', () => pdf('my-cv.png'), /Save your CV as PDF or Word/],
    ['an empty file', () => pdf('my-cv.pdf', ''), 'This file is empty.'],
    [
      'a file that is too large',
      () => {
        const file = pdf();
        Object.defineProperty(file, 'size', { value: MAX_CV_BYTES + 1 });
        return file;
      },
      'This file is larger than 10 MB.'
    ]
  ])('rejects %s', async (_name, file, message) => {
    setup();
    const user = await openDialog();
    await user.upload(screen.getByLabelText('CV file'), file());
    expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Import your current CV' })).toBeTruthy();
  });

  it('can be cancelled while the file is being read', async () => {
    setup();
    const user = await openDialog();
    await user.upload(screen.getByLabelText('CV file'), pdf());
    expect(await screen.findByText('Reading your CV…')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});
