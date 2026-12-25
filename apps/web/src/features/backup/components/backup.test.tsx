import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { reloadForProfileChange } from '@/features/auth/lib/session-client';
import type {
  BackupProfilePreview,
  CurrentUserRead,
  ProfileSummary
} from '@/lib/api/generated/models';
import { adminFixture, cvId, profileFixture, userFixture } from '@/test/fixtures';
import { json, renderWithQuery, stubFetch } from '@/test/utils';
import {
  DAMAGED_BACKUP_MESSAGE,
  NEWER_BACKUP_MESSAGE,
  NOT_A_BACKUP_MESSAGE
} from '../lib/backup-file';
import { BackupCard } from './backup-card';

const summary = (id: number, name: string, is_default = false): ProfileSummary => ({
  id: cvId(id),
  name,
  is_default,
  headline: null,
  created_at: '2026-12-22T12:00:00Z'
});
const main = summary(1, 'Main', true);
const mobile = summary(2, 'Mobile');

const preview = (
  index: number,
  name: string,
  fields: Partial<BackupProfilePreview> = {}
): BackupProfilePreview => ({
  index,
  name,
  headline: null,
  experiences: 2,
  educations: 1,
  skills: 0,
  languages: 0,
  certifications: 0,
  projects: 0,
  same_name_profile_id: null,
  suggested_action: 'add',
  suggested_name: name,
  suggested_profile_id: null,
  missing_degrees: [],
  skill_matches: [],
  ...fields
});

const backup = { format: 'aptum-backup', format_version: 1, profiles: [] };
const file = (content: unknown) =>
  new File([typeof content === 'string' ? content : JSON.stringify(content)], 'backup.json', {
    type: 'application/json'
  });

function stub(
  previews: BackupProfilePreview[] = [],
  user: CurrentUserRead = adminFixture,
  routes: Parameters<typeof stubFetch>[0] = {}
) {
  return stubFetch({
    'GET /api/proxy/users/me': () => json(user),
    'GET /api/proxy/profiles': () => json([main, mobile]),
    'GET /api/proxy/profile/me': () => json(profileFixture),
    'GET /api/proxy/commons/degrees': () =>
      json([{ heading: 'Undergraduate', options: [{ id: 9, name: 'Bachelor' }] }]),
    'POST /api/proxy/backup/preview': () => json({ profiles: previews }),
    'POST /api/proxy/backup/restore': () => json([main]),
    ...routes
  });
}

const bodyOf = (fetchMock: ReturnType<typeof stubFetch>, path: string) => {
  const call = fetchMock.mock.calls.find(([url]) => url === `/api/proxy/backup/${path}`);
  return call && JSON.parse(String(call[1]?.body));
};

async function openDialog(name: string) {
  renderWithQuery(<BackupCard />);
  const button = await screen.findByRole<HTMLButtonElement>('button', { name });
  await waitFor(() => expect(button.disabled).toBe(false));
  await userEvent.click(button);
}

async function restoreFile(content: unknown = backup) {
  await openDialog('Restore backup');
  await userEvent.upload(await screen.findByLabelText('Backup file'), file(content));
}

const item = async (name: string) => within(await screen.findByRole('listitem', { name }));
const restoreButton = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Restore' });

beforeEach(() => vi.mocked(reloadForProfileChange).mockClear());

describe('Download backup', () => {
  it('downloads only the chosen profiles', async () => {
    const downloads: string[] = [];
    URL.createObjectURL = vi.fn(() => 'blob:test/1');
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(
      function (this: HTMLAnchorElement) {
        downloads.push(this.download);
      }
    );
    const fetchMock = stub([], adminFixture, {
      'POST /api/proxy/backup/export': () => json(backup)
    });
    await openDialog('Download backup');
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Mobile' }));
    await userEvent.click(screen.getByRole('button', { name: 'Download' }));

    await waitFor(() => expect(downloads).toHaveLength(1));
    expect(downloads[0]).toMatch(/^Aptum-backup-\d{4}-\d{2}-\d{2}\.json$/);
    expect(bodyOf(fetchMock, 'export')).toEqual({ profile_ids: [cvId(1)] });
  });

  it('needs at least one profile', async () => {
    stub();
    await openDialog('Download backup');
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Main' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Mobile' }));

    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Download' }).disabled).toBe(true);
  });
});

describe('Restore backup', () => {
  it.each([
    ['text', 'hello', NOT_A_BACKUP_MESSAGE],
    ['another JSON', { name: 'x' }, NOT_A_BACKUP_MESSAGE],
    ['a newer backup', { ...backup, format_version: 2 }, NEWER_BACKUP_MESSAGE]
  ])('rejects %s without sending it', async (_label, content, message) => {
    const fetchMock = stub();
    await restoreFile(content);

    expect(await screen.findByText(message)).toBeTruthy();
    expect(bodyOf(fetchMock, 'preview')).toBeUndefined();
  });

  it('opens a file dropped on the dialog', async () => {
    stub([preview(0, 'Data')]);
    await openDialog('Restore backup');
    const zone = await screen.findByLabelText('Backup file');
    fireEvent.dragEnter(zone);
    expect(screen.getByText('Drop the file here')).toBeTruthy();
    fireEvent.drop(zone, { dataTransfer: { files: [file(backup)] } });

    expect(await item('Data')).toBeTruthy();
    expect(screen.getByText('backup.json')).toBeTruthy();
  });

  it('lets the user change the file', async () => {
    stub([preview(0, 'Data')]);
    await restoreFile();
    await item('Data');
    await userEvent.click(screen.getByRole('button', { name: 'Change file' }));

    expect(screen.getByLabelText('Backup file')).toBeTruthy();
    expect(screen.queryByRole('listitem', { name: 'Data' })).toBeNull();
  });

  it('explains a file that the API cannot read', async () => {
    stub([], adminFixture, {
      'POST /api/proxy/backup/preview': () => json({ detail: [{ loc: [], msg: 'bad' }] }, 422)
    });
    await restoreFile();
    expect(await screen.findByText(DAMAGED_BACKUP_MESSAGE)).toBeTruthy();
  });

  it('adds with the suggested name and leaves out what the user skips', async () => {
    const fetchMock = stub([
      preview(0, 'Main', { same_name_profile_id: cvId(1), suggested_name: 'Main (2)' }),
      preview(1, 'Data')
    ]);
    await restoreFile();
    const data = await item('Data');
    await userEvent.selectOptions(data.getByLabelText('What to do'), 'Do not restore');
    expect(screen.getByText('You will have 3 of 5 CVs.')).toBeTruthy();
    await userEvent.click(restoreButton());

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(bodyOf(fetchMock, 'restore')).toEqual({
      backup,
      profiles: [{ index: 0, action: 'add', name: 'Main (2)' }],
      degrees: {}
    });
    expect(reloadForProfileChange).not.toHaveBeenCalled();
  });

  it('names what is deleted before replacing, and reloads the open profile', async () => {
    const fetchMock = stub([preview(0, 'Main', { suggested_name: 'Main (2)' })]);
    await restoreFile();
    await userEvent.selectOptions(
      (await item('Main')).getByLabelText('What to do'),
      'Replace Main'
    );
    await userEvent.click(restoreButton());

    const dialog = await screen.findByRole('dialog', { name: 'Replace these CVs?' });
    expect(within(dialog).getByText('Main')).toBeTruthy();
    expect(bodyOf(fetchMock, 'restore')).toBeUndefined();
    await userEvent.click(screen.getByRole('button', { name: 'Replace and restore' }));

    await waitFor(() =>
      expect(reloadForProfileChange).toHaveBeenCalledWith(cvId(1), 'Backup restored.')
    );
    expect(bodyOf(fetchMock, 'restore').profiles).toEqual([
      { index: 0, action: 'replace', name: 'Main', replace_profile_id: cvId(1) }
    ]);
  });

  it('asks for a degree that this installation does not have', async () => {
    const fetchMock = stub([preview(0, 'Data', { missing_degrees: ['Bachiller'] })]);
    await restoreFile();
    const degree = await screen.findByLabelText('Bachiller');
    expect(restoreButton().disabled).toBe(true);
    await userEvent.click(degree);
    await userEvent.click(await screen.findByRole('option', { name: 'Bachelor' }));
    await userEvent.click(restoreButton());

    await waitFor(() => expect(bodyOf(fetchMock, 'restore')?.degrees).toEqual({ Bachiller: 9 }));
  });

  it('stops repeated names and more than 5 profiles', async () => {
    stub(['A', 'B', 'C', 'D'].map((name, index) => preview(index, name)));
    await restoreFile();
    const first = await item('A');
    expect(screen.getByText(/You will have 6 of 5 CVs/)).toBeTruthy();
    expect(restoreButton().disabled).toBe(true);

    await userEvent.selectOptions((await item('D')).getByLabelText('What to do'), 'Do not restore');
    expect(restoreButton().disabled).toBe(false);
    const input = first.getByLabelText('CV name');
    await userEvent.clear(input);
    await userEvent.type(input, 'móbile');
    expect(first.getByText('Another CV has this name')).toBeTruthy();
    expect(restoreButton().disabled).toBe(true);
  });

  it('does not offer to add without the permission', async () => {
    stub([preview(0, 'Data', { suggested_action: 'skip' })], userFixture);
    await restoreFile();
    const data = await item('Data');
    expect(data.queryByRole('option', { name: 'Add as a new CV' })).toBeNull();
    expect(data.getByRole('option', { name: 'Replace Main' })).toBeTruthy();
    expect(restoreButton().disabled).toBe(true);
  });

  it('keeps the choices when it fails', async () => {
    stub([preview(0, 'Data')], adminFixture, {
      'POST /api/proxy/backup/restore': () => json({ detail: 'try again' }, 409)
    });
    await restoreFile();
    await item('Data');
    await userEvent.click(restoreButton());

    await waitFor(() => expect(restoreButton().disabled).toBe(false));
    expect(await item('Data')).toBeTruthy();
  });
});
