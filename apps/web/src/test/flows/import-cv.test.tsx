import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { features } from '@/config/features';
import { CvEditorView } from '@/features/cv-editor/components/cv-editor-view';
import { MAX_CV_BYTES } from '@/features/cv-import/lib/cv-file';
import type { CVImportRead, CVRead } from '@/lib/api/generated/models';
import { countriesFixture, cvFixture, cvId, emptyCvFixture, reviewFixture } from '@/test/fixtures';
import { json, requestsOf, stubFetch } from '@/test/http';
import { renderWithQuery } from '@/test/render';

const IMPORT_ID = '00000000-0000-4000-8000-0000000000aa';
const IMPORTS = '/api/proxy/cvs/current/imports';

const options = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    value: `v${index + 1}`,
    label: `Option ${index + 1}`
  }));

const item = {
  section: 'experience' as const,
  detail: null,
  replaces: null
};

const draft: CVImportRead = {
  id: IMPORT_ID,
  expires_at: '2030-01-01T00:00:00Z',
  items: [
    {
      ...item,
      id: 'name',
      section: 'header',
      title: 'Name',
      detail: 'Ana Example',
      replaces: 'Jane Example'
    },
    { ...item, id: 'job', title: 'Analyst at Comercial Ejemplo', detail: 'Lima, Peru' },
    { ...item, id: 'degree', section: 'education', title: 'Business Administration' },
    { ...item, id: 'english', section: 'languages', title: 'English' }
  ],
  questions: [
    {
      id: 'job-end',
      item_id: 'job',
      kind: 'month',
      text: 'When did you leave?',
      reason: 'Only the year is shown.',
      options: []
    },
    {
      id: 'job-city',
      item_id: 'job',
      kind: 'text',
      text: 'In which city was it?',
      reason: 'No city is shown.',
      options: []
    },
    {
      id: 'degree-title',
      item_id: 'degree',
      kind: 'choice',
      text: 'What did you obtain?',
      reason: 'No degree is shown.',
      options: options(8)
    },
    {
      id: 'english-level',
      item_id: 'english',
      kind: 'choice',
      text: 'What is your English level?',
      reason: 'No level is shown.',
      options: options(7)
    }
  ],
  notices: ['Your photo was left out.']
};

const simpleDraft: CVImportRead = {
  ...draft,
  items: [{ ...item, id: 'job', title: 'Analyst at Comercial Ejemplo' }],
  questions: [],
  notices: []
};

const pdf = (name = 'my-cv.pdf', content = 'cv') => new File([content], name);

interface Setup {
  cv?: CVRead;
  provider?: string | null;
  isEnabled?: boolean;
  start?: (init: RequestInit | undefined) => Response | Promise<Response>;
  confirm?: () => Response | Promise<Response>;
  readCv?: () => CVRead;
  cancel?: () => Response | Promise<Response>;
}

function setup({
  cv = emptyCvFixture,
  provider = 'anthropic',
  isEnabled = true,
  start = () => json(draft, 201),
  confirm,
  readCv,
  cancel = () => new Response(null, { status: 204 })
}: Setup = {}) {
  let current = cv;
  const fetchMock = stubFetch({
    'GET /api/proxy/cvs/current': () => json(readCv?.() ?? current),
    'GET /api/proxy/users/me/ai-settings': () =>
      json({
        provider,
        model: provider && 'model-1',
        api_key_hint: provider && 'abcd',
        is_enabled: isEnabled
      }),
    'GET /api/proxy/cvs/current/review': () => json(reviewFixture),
    'GET /api/proxy/cvs/current/skills/grouped': () => json({ total: 0, groups: [] }),
    'GET /api/proxy/commons/countries': () => json(countriesFixture),
    [`POST ${IMPORTS}`]: start,
    [`POST ${IMPORTS}/${IMPORT_ID}/confirm`]:
      confirm ??
      (() => {
        current = { ...current, headline: 'Imported headline' };
        return json(current);
      }),
    [`DELETE ${IMPORTS}/${IMPORT_ID}`]: cancel
  });
  renderWithQuery(<CvEditorView />);
  const requests = (method: string) => requestsOf(fetchMock, method);
  return { requests };
}

async function openDialog() {
  const user = userEvent.setup({ applyAccept: false });
  await user.click(await screen.findByRole('button', { name: 'Import your CV' }));
  return user;
}

async function upload(user: ReturnType<typeof userEvent.setup>) {
  await user.upload(await screen.findByLabelText('CV file'), pdf());
}

const checkbox = (name: string) => screen.getByRole('checkbox', { name });
const click = (user: ReturnType<typeof userEvent.setup>, name: string | RegExp) =>
  user.click(screen.getByRole('button', { name }));
const closed = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

const blocksUnload = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));

describe('Import CV', () => {
  beforeEach(() => {
    vi.spyOn(toast, 'success');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('is turned on, and is not offered on a CV with content', async () => {
    expect(features.cvImport).toBe(true);
    setup({ cv: cvFixture });
    await screen.findByRole('button', { name: 'Edit header' });
    expect(screen.queryByRole('button', { name: /Import/ })).toBeNull();
  });

  it('says who receives the file and who pays', async () => {
    setup();
    await openDialog();
    expect(
      await screen.findByText(
        'The text of your CV, contact details included, is sent to Anthropic, your AI provider, which charges you for it.'
      )
    ).toBeTruthy();
    expect(screen.queryByText(/sample data/)).toBeNull();
  });

  it.each([
    ['there is no key', { provider: null }, /Add your own API key/],
    ['AI is off', { isEnabled: false }, /Turn on the AI Assistant/]
  ])('leads to AI Assistant when %s', async (_name, options, text) => {
    setup(options);
    expect(await screen.findByText(text)).toBeTruthy();
    const link = screen.getByRole('link', { name: 'Import your CV' });
    expect(link.getAttribute('href')).toBe('/dashboard/ai-assistant#ai-key');
    expect(screen.queryByRole('button', { name: 'Import your CV' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Enter it manually' })).toBeTruthy();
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
    const { requests } = setup();
    const user = await openDialog();
    await user.upload(await screen.findByLabelText('CV file'), file());
    expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Import your current CV' })).toBeTruthy();
    expect(requests('POST')).toHaveLength(0);
  });

  it('sends the file as multipart for the open CV', async () => {
    const { requests } = setup();
    const user = await openDialog();
    await upload(user);
    await screen.findByRole('dialog', { name: 'Clarify some details' });

    const [[, init]] = requests('POST');
    const headers = new Headers(init?.headers);
    const form = init?.body as FormData;
    expect(form.get('file')).toHaveProperty('name', 'my-cv.pdf');
    expect(headers.has('content-type')).toBe(false);
    expect(headers.get('x-aptum-cv')).toBe(cvId(1));
  });

  it('shows progress and aborts the upload when closed', async () => {
    let signal: AbortSignal | null | undefined;
    setup({
      start: (init) => {
        signal = init?.signal;
        return new Promise<Response>((_resolve, reject) =>
          signal?.addEventListener('abort', () => reject(signal?.reason))
        );
      }
    });
    const user = await openDialog();
    await upload(user);
    expect((await screen.findByRole('status')).textContent).toMatch(/a minute or two/);
    await click(user, 'Cancel');
    expect(await screen.findByRole('dialog', { name: 'Stop reading your CV?' })).toBeTruthy();
    expect(screen.getByText(/may still charge you/)).toBeTruthy();
    expect(signal?.aborted).toBe(false);
    await click(user, 'Stop reading');
    await closed();
    expect(signal?.aborted).toBe(true);
  });

  it('shows the message of the API when the file cannot be read', async () => {
    setup({ start: () => json({ detail: 'Your Anthropic account has no credit left' }, 400) });
    const user = await openDialog();
    await upload(user);
    expect(await screen.findByText('Your Anthropic account has no credit left')).toBeTruthy();
    expect(screen.getByLabelText('CV file')).toBeTruthy();
  });

  it('selects an item only when all its questions are answered', async () => {
    const { requests } = setup();
    const user = await openDialog();
    await upload(user);

    await screen.findByRole('dialog', { name: 'Clarify some details' });
    expect(screen.getAllByRole('radio')).toHaveLength(7);
    await click(user, 'Continue');

    expect(screen.getByText('Your photo was left out.')).toBeTruthy();
    expect(checkbox('Name').ariaChecked).toBe('false');
    expect(checkbox('Analyst at Comercial Ejemplo').ariaDisabled).toBe('true');
    expect(screen.getAllByText('Needs a detail')).toHaveLength(3);
    expect(screen.getByRole('button', { name: 'Add to my CV' })).toHaveProperty('disabled', true);

    await click(user, 'Answer question about English');
    const level = within(screen.getByRole('radiogroup', { name: 'What is your English level?' }));
    await waitFor(() =>
      expect(document.activeElement).toBe(level.getByRole('radio', { name: 'Option 1' }))
    );
    await user.click(screen.getByRole('radio', { name: 'Option 2' }));
    await user.click(screen.getByRole('combobox', { name: 'What did you obtain?' }));
    await user.click(await screen.findByRole('option', { name: 'Option 8' }));
    await click(user, /When did you leave\?/);
    await user.click(await screen.findByRole('button', { name: /^Mar \d{4}$/ }));
    await click(user, 'Continue');

    expect(checkbox('Analyst at Comercial Ejemplo').ariaChecked).toBe('false');
    await click(user, 'Answer question about Analyst at Comercial Ejemplo');
    await user.type(screen.getByRole('textbox', { name: 'In which city was it?' }), 'Cusco');
    await click(user, 'Continue');

    expect(screen.queryByText('Needs a detail')).toBeNull();
    expect(checkbox('Analyst at Comercial Ejemplo').ariaChecked).toBe('true');
    expect(checkbox('English').ariaChecked).toBe('true');
    expect(checkbox('Name').ariaChecked).toBe('false');
    expect(
      within(screen.getByRole('region', { name: 'Education' })).getByText('Option 8')
    ).toBeTruthy();

    await click(user, 'Add to my CV');
    await closed();
    const year = new Date().getFullYear();
    expect(JSON.parse(String(requests('POST')[1][1]?.body))).toEqual({
      item_ids: ['job', 'degree', 'english'],
      answers: {
        'job-end': `${year}-03`,
        'job-city': 'Cusco',
        'degree-title': 'v8',
        'english-level': 'v2'
      }
    });
    expect(await screen.findByText('Imported headline')).toBeTruthy();
    expect(toast.success).toHaveBeenCalledWith('Your CV was updated');
    expect(requests('DELETE')).toHaveLength(0);
  }, 15000);

  it('lets a job be the current one instead of asking for a month', async () => {
    const current = {
      ...simpleDraft,
      questions: [
        {
          ...draft.questions[0],
          options: [{ value: 'current', label: 'I still work here' }]
        }
      ]
    };
    const { requests } = setup({ start: () => json(current, 201) });
    const user = await openDialog();
    await user.upload(await screen.findByLabelText('CV file'), pdf());
    await user.click(await screen.findByRole('checkbox', { name: 'I still work here' }));
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByText(/I still work here/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Add to my CV' }));
    await waitFor(() => expect(requests('POST')).toHaveLength(2));
    expect(JSON.parse(String(requests('POST')[1][1]?.body))).toEqual({
      item_ids: ['job'],
      answers: { 'job-end': 'current' }
    });
  });

  it('keeps the answers and shows the message when saving fails', async () => {
    setup({ confirm: () => json({ detail: 'This CV is no longer empty' }, 409) });
    const user = await openDialog();
    await upload(user);
    await screen.findByRole('dialog', { name: 'Clarify some details' });
    await user.click(screen.getByRole('radio', { name: 'Option 1' }));
    await click(user, 'Continue');
    await click(user, 'Add to my CV');

    expect((await screen.findByRole('alert')).textContent).toBe('This CV is no longer empty');
    expect(checkbox('English').ariaChecked).toBe('true');
    await click(user, 'Back');
    expect(screen.getByRole('radio', { name: 'Option 1' }).ariaChecked).toBe('true');
  });

  it('returns to the file step when the import expired', async () => {
    const { requests } = setup({
      start: () => json(simpleDraft, 201),
      confirm: () => json({ detail: 'Import not found' }, 404)
    });
    const user = await openDialog();
    await upload(user);
    await screen.findByRole('dialog', { name: 'Review what was found' });
    await click(user, 'Add to my CV');

    expect(await screen.findByText('This import expired. Choose your file again.')).toBeTruthy();
    expect(screen.getByLabelText('CV file')).toBeTruthy();
    await click(user, 'Cancel');
    await closed();
    expect(requests('DELETE')).toHaveLength(0);
  });

  it.each(['Cancel', 'Close', 'Change file'])(
    'cancels the draft on the server with %s, without waiting for it',
    async (action) => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const { requests } = setup({
        start: () => json(simpleDraft, 201),
        cancel: () => json({ detail: 'Unavailable' }, 500)
      });
      const user = await openDialog();
      await upload(user);
      await screen.findByRole('dialog', { name: 'Review what was found' });
      await click(user, action);
      expect(await screen.findByRole('dialog', { name: 'Discard this import?' })).toBeTruthy();
      expect(requests('DELETE')).toHaveLength(0);
      await click(user, 'Discard');

      if (action === 'Change file') expect(await screen.findByLabelText('CV file')).toBeTruthy();
      else await closed();
      await waitFor(() => expect(requests('DELETE')).toHaveLength(1));
      expect(new Headers(requests('DELETE')[0][1]?.headers).get('x-aptum-cv')).toBe(cvId(1));
    }
  );

  it.each(['Escape', 'Cancel', 'Close', 'Change file'])(
    'keeps the answers when %s is not confirmed',
    async (action) => {
      const { requests } = setup();
      const user = await openDialog();
      await upload(user);
      await screen.findByRole('dialog', { name: 'Clarify some details' });
      await user.click(screen.getByRole('radio', { name: 'Option 1' }));

      if (action === 'Escape') await user.keyboard('{Escape}');
      else await click(user, action);
      expect(await screen.findByRole('dialog', { name: 'Discard this import?' })).toBeTruthy();
      expect(screen.getByText(/charged again/)).toBeTruthy();
      await click(user, 'Cancel');

      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: 'Discard this import?' })).toBeNull()
      );
      expect(screen.getByRole('radio', { name: 'Option 1' }).ariaChecked).toBe('true');
      expect(requests('DELETE')).toHaveLength(0);
    }
  );

  it('warns before the page is left while there is something to lose', async () => {
    setup({ start: () => json(simpleDraft, 201) });
    const user = await openDialog();
    expect(blocksUnload()).toBe(false);
    await upload(user);
    await screen.findByRole('dialog', { name: 'Review what was found' });
    expect(blocksUnload()).toBe(true);
  });

  it.each([
    ['the reply is lost', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['the import is gone', () => json({ detail: 'Import not found' }, 404)],
    ['the CV has content', () => json({ detail: 'This CV is no longer empty' }, 409)]
  ])('treats a CV with content as saved when %s', async (_name, confirm) => {
    let saved = false;
    const { requests } = setup({
      start: () => json(simpleDraft, 201),
      confirm: () => {
        saved = true;
        return confirm();
      },
      readCv: () => (saved ? { ...emptyCvFixture, headline: 'Saved headline' } : emptyCvFixture)
    });
    const user = await openDialog();
    await upload(user);
    await screen.findByRole('dialog', { name: 'Review what was found' });
    await click(user, 'Add to my CV');

    await closed();
    expect(await screen.findByText('Saved headline')).toBeTruthy();
    expect(toast.success).toHaveBeenCalledWith('Your CV was updated');
    expect(requests('DELETE')).toHaveLength(0);
  });

  it('keeps the answers when the reply is lost and nothing was saved', async () => {
    setup({ confirm: () => Promise.reject(new TypeError('Failed to fetch')) });
    const user = await openDialog();
    await upload(user);
    await screen.findByRole('dialog', { name: 'Clarify some details' });
    await user.click(screen.getByRole('radio', { name: 'Option 1' }));
    await click(user, 'Continue');
    await click(user, 'Add to my CV');

    expect((await screen.findByRole('alert')).textContent).toMatch(/Network error/);
    expect(checkbox('English').ariaChecked).toBe('true');
  });

  it('keeps line breaks in the details and wraps long words', async () => {
    const lines = `First line\n${'x'.repeat(200)}`;
    setup({
      start: () =>
        json({ ...simpleDraft, items: [{ ...simpleDraft.items[0], detail: lines }] }, 201)
    });
    const user = await openDialog();
    await upload(user);
    const detail = await screen.findByText(/First line/);
    expect(detail.textContent).toBe(lines);
    expect(detail.classList).toContain('whitespace-pre-line');
    expect(detail.parentElement?.classList).toContain('wrap-anywhere');
  });

  it('warns that AI can make mistakes before saving', async () => {
    setup({ start: () => json(simpleDraft, 201) });
    const user = await openDialog();
    await upload(user);
    expect(await screen.findByText(/AI can make mistakes. Check everything/)).toBeTruthy();
  });
});
