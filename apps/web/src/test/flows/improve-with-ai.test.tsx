import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AboutSheet } from '@/features/cvs/components/about-section';
import { ExperienceFormSheet } from '@/features/experiences/components/experience-form-sheet';
import { ProjectFormSheet } from '@/features/projects/components/project-form-sheet';
import { hasUnsavedChanges } from '@/hooks/use-unsaved-changes';
import type { ProjectRead, TextImprovementRead } from '@/lib/api/generated/models';
import { cvFixture, cvId, experienceRead } from '@/test/fixtures';
import { json, requestsOf, sentBody, stubFetch } from '@/test/http';
import { renderWithQuery } from '@/test/render';

const DRAFT_ID = '00000000-0000-4000-8000-0000000000bb';
const START = '/api/proxy/cvs/current/text-improvements';

const experience = experienceRead({
  id: 7,
  description: 'I sold things.',
  functions: [
    { id: 1, description: 'Sold bread' },
    { id: 2, description: 'x'.repeat(320) }
  ],
  skills: []
});

const project: ProjectRead = {
  id: 9,
  name: 'Bakery website',
  description: null,
  url: null,
  start_date: null,
  end_date: null,
  show_url: false,
  is_active: true
};

const proposal: TextImprovementRead = {
  id: null,
  status: 'proposal',
  questions: [],
  text: 'Served customers in a busy shop.',
  items: null,
  notices: ['Check this part: "busy shop"']
};

const list: TextImprovementRead = {
  ...proposal,
  text: null,
  items: ['Served customers', 'Baked bread', 'Closed the till'],
  notices: []
};

const questions: TextImprovementRead = {
  id: DRAFT_ID,
  status: 'questions',
  questions: [
    { id: 'q1', text: 'How many customers a day?', reason: 'It shows the size of the shop.' },
    { id: 'q2', text: 'How many people did you train?', reason: 'It shows that you can lead.' }
  ],
  text: null,
  items: null,
  notices: []
};

type Reply = (init: RequestInit | undefined) => Response | Promise<Response>;

interface Setup {
  provider?: () => string | null;
  isEnabled?: () => boolean;
  start?: Reply;
  answer?: Reply;
  discard?: Reply;
}

function setup(
  sheet: (onOpenChange: (open: boolean) => void) => React.ReactElement,
  {
    provider = () => 'anthropic',
    isEnabled = () => true,
    start = () => json(proposal),
    answer = () => json(proposal),
    discard = () => new Response(null, { status: 204 })
  }: Setup = {}
) {
  const onOpenChange = vi.fn();
  const fetchMock = stubFetch({
    'GET /api/proxy/users/me/ai-settings': () =>
      json({
        provider: provider(),
        model: 'model-1',
        api_key_hint: 'abcd',
        is_enabled: isEnabled()
      }),
    [`POST ${START}`]: start,
    [`POST ${START}/${DRAFT_ID}/answers`]: answer,
    [`DELETE ${START}/${DRAFT_ID}`]: discard
  });
  const view = renderWithQuery(sheet(onOpenChange));
  const requests = (method: string) => requestsOf(fetchMock, method);
  const sent = (index = 0) => sentBody(fetchMock, 'POST', index);
  return { ...view, onOpenChange, requests, sent, user: userEvent.setup() };
}

const about = (summary: string | null) => (onOpenChange: (open: boolean) => void) => (
  <AboutSheet cv={{ ...cvFixture, summary }} onOpenChange={onOpenChange} />
);

type User = ReturnType<typeof userEvent.setup>;

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const click = async (user: User, name: string | RegExp) =>
  user.click(await screen.findByRole('button', { name }));
const dialog = (name: string) => screen.findByRole('dialog', { name });
const editorOf = (name: string) => screen.findByRole('textbox', { name });
const dialogGone = (name: string) =>
  waitFor(() => expect(screen.queryByRole('dialog', { name })).toBeNull());

const openDescribe = async (user: User, field: string, text = '') => {
  await click(user, `Improve with AI: ${field}`);
  const input = await within(await dialog('Improve with AI')).findByRole('textbox');
  if (text) await user.type(input, text);
  return input as HTMLTextAreaElement;
};

const pending = (seen: (signal: AbortSignal) => void): Reply => {
  return (init) =>
    new Promise<Response>((_resolve, reject) => {
      const signal = init!.signal!;
      seen(signal);
      signal.addEventListener('abort', () => reject(signal.reason));
    });
};

describe('Improve with AI', () => {
  afterEach(() => vi.restoreAllMocks());

  it('fills the summary without saving it', async () => {
    const { user, requests, sent, onOpenChange } = setup(about('I sell things.'));
    await openDescribe(user, 'About', 'I work in a shop');
    expect(screen.getByText(/sent to Anthropic, your AI provider, which charges you/)).toBeTruthy();
    await user.click(screen.getByRole('radio', { name: 'Spanish' }));
    await click(user, 'Continue');

    const review = within(await dialog('Review the new text'));
    expect(review.getByText('Check this part: "busy shop"')).toBeTruthy();
    expect(review.getByText('I sell things.')).toBeTruthy();
    expect(sent()).toEqual({
      kind: 'summary',
      language: 'es',
      description: 'I work in a shop',
      current_text: 'I sell things.',
      role: null,
      organization: null
    });
    await user.click(await editorOf('New text'));
    await user.keyboard('{Control>}a{/Control}Z');
    await click(user, 'Use this text');
    await dialogGone('Review the new text');

    expect((await editorOf('About')).textContent).toBe('Z');
    expect(screen.getByText(/not saved yet. Choose “Save changes”/)).toBeTruthy();
    expect(requests('PATCH')).toHaveLength(0);
    expect(requests('POST')).toHaveLength(1);
    expect(requests('DELETE')).toHaveLength(0);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('only improves the current text when nothing else is written', async () => {
    const { user, sent } = setup(about('I sell things.'));
    await openDescribe(user, 'About');
    await click(user, 'Continue');
    await dialog('Review the new text');
    expect(sent()).toMatchObject({ description: 'I sell things.' });
    expect(sent()).not.toHaveProperty('current_text');
  });

  it('fills the description of an experience', async () => {
    const { user, sent, requests } = setup((onOpenChange) => (
      <ExperienceFormSheet experience={experience} onOpenChange={onOpenChange} />
    ));
    await user.click(screen.getByRole('tab', { name: 'Description' }));
    await openDescribe(user, 'Description', 'I served people');
    await click(user, 'Continue');
    await dialog('Review the new text');
    expect(sent()).toMatchObject({
      kind: 'experience_description',
      role: 'Shop assistant',
      organization: 'Comercial Ejemplo',
      current_text: 'I sold things.'
    });
    await click(user, 'Use this text');
    await dialogGone('Review the new text');
    expect((await editorOf('Description')).textContent).toBe(proposal.text);
    expect(requests('PATCH')).toHaveLength(0);
  });

  it('replaces the whole list of responsibilities on the screen', async () => {
    const { user, sent, requests } = setup(
      (onOpenChange) => <ExperienceFormSheet experience={experience} onOpenChange={onOpenChange} />,
      { start: () => json(list) }
    );
    await user.click(screen.getByRole('tab', { name: 'Description' }));
    await openDescribe(user, 'Responsibilities', 'I also baked');
    await click(user, 'Continue');
    await dialog('Review the new text');
    expect(sent()).toMatchObject({
      kind: 'responsibilities',
      current_text: `Sold bread\n${'x'.repeat(320)}`
    });
    expect(sent()).not.toHaveProperty('current_items');
    await click(user, 'Remove new responsibility 2');
    fireEvent.paste(await editorOf('New responsibility 1'), {
      clipboardData: { getData: (type: string) => (type === 'text/plain' ? 'Fast\nand ' : '') }
    });
    await click(user, 'Use this text');
    await dialogGone('Review the new text');

    expect((await editorOf('Responsibility 1')).textContent).toContain('Fast and');
    expect((await editorOf('Responsibility 2')).textContent).toBe('Closed the till');
    expect(screen.queryByRole('textbox', { name: 'Responsibility 3' })).toBeNull();
    expect(requests('PATCH')).toHaveLength(0);
  });

  it('fills the description of a project', async () => {
    const { user, sent, requests } = setup((onOpenChange) => (
      <ProjectFormSheet project={project} onOpenChange={onOpenChange} />
    ));
    await openDescribe(user, 'Description', 'I built it');
    await click(user, 'Continue');
    await dialog('Review the new text');
    expect(screen.queryByRole('heading', { name: 'Your current text' })).toBeNull();
    expect(sent()).toMatchObject({ kind: 'project_description', role: 'Bakery website' });
    await click(user, 'Use this text');
    await dialogGone('Review the new text');
    expect((await editorOf('Description')).textContent).toBe(proposal.text);
    expect(requests('PATCH')).toHaveLength(0);
  });

  it('asks optional questions with a reason and an "I don’t know" option', async () => {
    const { user, sent } = setup(about(null), { start: () => json(questions) });
    await openDescribe(user, 'About', 'I work in a shop');
    await click(user, 'Continue');
    await dialog('A few more details');
    expect(screen.getByText('It shows the size of the shop.')).toBeTruthy();
    const customers = screen.getByRole('textbox', {
      name: 'How many customers a day?'
    }) as HTMLInputElement;
    expect(customers.maxLength).toBe(300);
    await user.type(customers, '80');
    const [, unknown] = screen.getAllByRole('checkbox', { name: 'I don’t know' });
    await user.click(unknown);
    expect(screen.getByRole('textbox', { name: 'How many people did you train?' })).toHaveProperty(
      'disabled',
      true
    );
    await click(user, 'Write my text');

    await dialog('Review the new text');
    expect(sent(1)).toEqual({
      answers: [
        { question_id: 'q1', answer: '80' },
        { question_id: 'q2', answer: null }
      ]
    });
  });

  it('keeps the answers after an error and retries the same draft', async () => {
    let attempts = 0;
    const { user, requests } = setup(about(null), {
      start: () => json(questions),
      answer: () =>
        ++attempts === 1 ? json({ detail: 'The AI model is busy' }, 400) : json(proposal)
    });
    await openDescribe(user, 'About', 'I work in a shop');
    await click(user, 'Continue');
    await dialog('A few more details');
    await user.type(screen.getByRole('textbox', { name: 'How many customers a day?' }), '80');
    await click(user, 'Write my text');
    expect((await screen.findByRole('alert')).textContent).toBe('The AI model is busy');
    expect(screen.getByDisplayValue('80')).toBeTruthy();

    await click(user, 'Write my text');
    await dialog('Review the new text');
    const [, first, second] = requests('POST');
    expect(second[0]).toBe(first[0]);
    expect(second[1]?.body).toBe(first[1]?.body);
  });

  it('keeps the description after an error at the start', async () => {
    const { user } = setup(about(null), {
      start: () => json({ detail: 'Your Anthropic account has no credit left' }, 400)
    });
    const input = await openDescribe(user, 'About', 'I work in a shop');
    await click(user, 'Continue');
    expect(await screen.findByText('Your Anthropic account has no credit left')).toBeTruthy();
    expect(input.value).toBe('I work in a shop');
    expect(button('Continue')).toHaveProperty('disabled', false);
  });

  it('starts again with everything that was written when the draft expired', async () => {
    let starts = 0;
    const { user, requests, sent } = setup(about(null), {
      start: () => json(++starts === 1 ? questions : proposal),
      answer: () => json({ detail: 'Text improvement not found; it may have expired' }, 404)
    });
    await openDescribe(user, 'About', 'I work in a shop');
    await click(user, 'Continue');
    await dialog('A few more details');
    await user.type(screen.getByRole('textbox', { name: 'How many customers a day?' }), '80');
    await click(user, 'Write my text');

    await dialog('Improve with AI');
    expect(screen.getByText(/These questions expired/)).toBeTruthy();
    await click(user, 'Continue');
    await dialog('Review the new text');
    expect(sent(2).description).toBe('I work in a shop\nHow many customers a day? 80');
    expect(requests('DELETE')).toHaveLength(0);
  });

  it.each([
    ['there is no key', { provider: () => null }],
    ['AI is off', { isEnabled: () => false }]
  ])('is not offered when %s', async (_name, options) => {
    const { requests } = setup(about('I sell things.'), options);
    await waitFor(() => expect(requests('GET')).toHaveLength(1));
    await act(async () => undefined);
    expect(screen.queryByRole('button', { name: /Improve with AI/ })).toBeNull();
  });

  it('is offered as soon as there is a key', async () => {
    let provider: string | null = null;
    setup(about(null), { provider: () => provider });
    await act(async () => undefined);
    provider = 'openai';
    fireEvent(document, new Event('visibilitychange', { bubbles: true }));
    expect(await screen.findByRole('button', { name: 'Improve with AI: About' })).toBeTruthy();
  });

  it.each([
    ['the key is gone', 'Add API key', { provider: null, isEnabled: false }],
    ['AI was turned off', 'Turn on AI', { provider: 'openai', isEnabled: false }]
  ])('keeps the dialog and links to AI Assistant when %s', async (_name, action, lost) => {
    let current: { provider: string | null; isEnabled: boolean } = {
      provider: 'openai',
      isEnabled: true
    };
    const { user } = setup(about('I sell things.'), {
      provider: () => current.provider,
      isEnabled: () => current.isEnabled
    });
    await openDescribe(user, 'About', 'I sell bread');
    current = lost;
    fireEvent(document, new Event('visibilitychange', { bubbles: true }));
    const link = await screen.findByRole('link', { name: new RegExp(action) });
    expect(link.getAttribute('href')).toBe('/dashboard/ai-assistant#ai-key');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
    current = { provider: 'openai', isEnabled: true };
    await click(user, 'Check again');
    const input = await within(await dialog('Improve with AI')).findByRole('textbox');
    expect((input as HTMLTextAreaElement).value).toBe('I sell bread');
  });

  it.each(['Cancel', 'Close', 'Escape'])(
    'confirms before it discards paid questions with %s',
    async (action) => {
      const { user, requests, onOpenChange } = setup(about(null), {
        start: () => json(questions)
      });
      await openDescribe(user, 'About', 'I work in a shop');
      await click(user, 'Continue');
      const box = within(await dialog('A few more details'));
      const leave = () =>
        action === 'Escape'
          ? user.keyboard('{Escape}')
          : user.click(box.getByRole('button', { name: action }));

      await leave();
      await user.click(
        within(await dialog('Discard these questions?')).getByRole('button', { name: 'Cancel' })
      );
      await dialogGone('Discard these questions?');
      expect(screen.getByRole('dialog', { name: 'A few more details' })).toBeTruthy();
      expect(requests('DELETE')).toHaveLength(0);

      await leave();
      await dialog('Discard these questions?');
      await click(user, 'Discard');
      await dialogGone('A few more details');
      await waitFor(() => expect(requests('DELETE')).toHaveLength(1));
      expect(new Headers(requests('DELETE')[0][1]?.headers).get('x-aptum-cv')).toBe(cvId(1));
      expect(screen.getByRole('dialog', { name: 'Edit about' })).toBeTruthy();
      expect(onOpenChange).not.toHaveBeenCalled();
    }
  );

  it('confirms before it discards the new text and leaves the form as it was', async () => {
    const { user, requests } = setup(about('I sell things.'));
    await openDescribe(user, 'About');
    await click(user, 'Continue');
    await dialog('Review the new text');
    expect(hasUnsavedChanges()).toBe(true);
    expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBe(false);
    await click(user, 'Discard');
    const confirm = within(await dialog('Discard the new text?'));
    await user.click(confirm.getByRole('button', { name: 'Discard' }));
    await dialogGone('Review the new text');
    expect((await editorOf('About')).textContent).toBe('I sell things.');
    expect(requests('DELETE')).toHaveLength(0);
    expect(hasUnsavedChanges()).toBe(false);
  });

  it('closes at once when there is nothing to lose', async () => {
    const { user } = setup(about('I sell things.'));
    await openDescribe(user, 'About');
    await user.keyboard('{Escape}');
    await dialogGone('Improve with AI');
    expect(screen.getByRole('dialog', { name: 'Edit about' })).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(button('Improve with AI: About')));
  });

  it('aborts the request in progress when it is closed', async () => {
    let signal: AbortSignal | undefined;
    const { user } = setup(about(null), { start: pending((seen) => (signal = seen)) });
    await openDescribe(user, 'About', 'I work in a shop');
    await click(user, 'Continue');
    expect(await screen.findByText(/This can take a few minutes/)).toBeTruthy();
    expect(button('Continue')).toHaveProperty('disabled', true);
    await click(user, 'Cancel');
    await dialog('Stop writing your text?');
    expect(signal?.aborted).toBe(false);
    await click(user, 'Stop writing');
    await dialogGone('Improve with AI');
    expect(signal?.aborted).toBe(true);
  });

  it('stops asking whether to stop when the text arrives', async () => {
    const reply = Promise.withResolvers<Response>();
    const { user } = setup(about(null), { start: () => reply.promise });
    await openDescribe(user, 'About', 'I served customers.');
    await click(user, 'Continue');
    await click(user, 'Cancel');
    await dialog('Stop writing your text?');

    reply.resolve(json(proposal));

    await dialog('Review the new text');
    expect(screen.queryByText('Discard the new text?')).toBeNull();
    await dialogGone('Stop writing your text?');
    expect(await screen.findByRole('dialog', { name: 'Review the new text' })).toBeTruthy();
  });

  it('aborts and discards the draft when it is closed while the answers are sent', async () => {
    let signal: AbortSignal | undefined;
    const { user, requests } = setup(about(null), {
      start: () => json(questions),
      answer: pending((seen) => (signal = seen)),
      discard: () => json({ detail: 'This text is already being written' }, 409)
    });
    await openDescribe(user, 'About', 'I work in a shop');
    await click(user, 'Continue');
    await dialog('A few more details');
    await click(user, 'Write my text');
    await waitFor(() => expect(signal).toBeTruthy());
    await click(user, 'Cancel');
    await dialog('Stop writing your text?');
    await click(user, 'Stop writing');
    await waitFor(() => expect(requests('DELETE')).toHaveLength(1));
    expect(signal?.aborted).toBe(true);
  });

  it('warns about the limits before it sends anything', async () => {
    const { user, requests } = setup(about(null));
    const input = await openDescribe(user, 'About');
    await click(user, 'Continue');
    expect(screen.getByText('Write a few words about what you did.')).toBeTruthy();
    fireEvent.change(input, { target: { value: 'x'.repeat(4001) } });
    expect(screen.getByText('Use at most 4000 characters. You have 4001.')).toBeTruthy();
    await click(user, 'Continue');
    expect(requests('POST')).toHaveLength(0);
  });

  it('says when the current text is too long to be used whole', async () => {
    const { user } = setup(about('x'.repeat(6001)));
    await openDescribe(user, 'About');
    expect(screen.getByText(/Only its first 6000 characters are used/)).toBeTruthy();
  });

  it('never submits the form behind the dialog', async () => {
    const { user, requests } = setup(about('I sell things.'), { start: () => json(questions) });
    await openDescribe(user, 'About', 'One{Enter}Two');
    expect(screen.getByRole('dialog', { name: 'Improve with AI' }).closest('form')).toBeNull();
    expect(document.querySelectorAll('form form')).toHaveLength(0);
    await click(user, 'Continue');
    await dialog('A few more details');
    await user.type(
      screen.getByRole('textbox', { name: 'How many customers a day?' }),
      '80{Enter}'
    );
    expect(requests('PATCH')).toHaveLength(0);
    expect(requests('POST')).toHaveLength(1);
  });
});

const acceptText = async (user: User) => {
  await openDescribe(user, 'About');
  await click(user, 'Continue');
  await dialog('Review the new text');
  await click(user, 'Use this text');
  await dialogGone('Review the new text');
};

describe('a form with a text from AI', () => {
  it.each(['Cancel', 'Close', 'Escape'])('confirms before %s loses it', async (action) => {
    const { user, onOpenChange } = setup(about('I sell things.'));
    await acceptText(user);
    const leave = () => (action === 'Escape' ? user.keyboard('{Escape}') : click(user, action));
    await leave();
    const confirm = within(await dialog('Close without saving?'));
    expect(onOpenChange).not.toHaveBeenCalled();
    await user.click(confirm.getByRole('button', { name: 'Cancel' }));
    await dialogGone('Close without saving?');
    expect((await editorOf('About')).textContent).toBe(proposal.text);

    await leave();
    await dialog('Close without saving?');
    await click(user, 'Close without saving');
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('still closes at once when only the user wrote in it', async () => {
    const { user, onOpenChange } = setup(about(null));
    await user.type(screen.getByLabelText('Target role'), 'Baker');
    await click(user, 'Cancel');
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
