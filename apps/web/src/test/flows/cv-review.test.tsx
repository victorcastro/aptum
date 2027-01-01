import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CvEditorView } from '@/features/cv-editor/components/cv-editor-view';
import { hasUnsavedChanges } from '@/hooks/use-unsaved-changes';
import { getReadMyCvQueryKey } from '@/lib/api/generated/endpoints/cvs/cvs';
import type {
  CVRead,
  ReviewAnalysisRead,
  ReviewFinding,
  ReviewRead,
  ReviewSection
} from '@/lib/api/generated/models';
import {
  countriesFixture,
  cvFixture,
  cvId,
  experienceRead,
  findingFixture,
  languageLevelsFixture,
  languagesFixture,
  reviewFixture
} from '@/test/fixtures';
import { json, readBody, requestsOf, sentBody, stubFetch } from '@/test/http';
import { renderWithQuery } from '@/test/render';

const ANALYSIS = '/api/proxy/cvs/current/review/analysis';

const job = experienceRead({
  description: 'I sold bread.',
  functions: [
    { id: 1, description: 'Sold bread' },
    { id: 2, description: '**Closed** the till' }
  ],
  skills: []
});

const fullCv: CVRead = {
  ...cvFixture,
  target_role: 'Store manager',
  summary: 'I sell things.',
  links: [{ kind: 'github', label: 'GitHub', url: 'https://github.com/jane', visible: false }],
  experiences: [
    { ...job, id: 7 },
    { ...job, id: 8, position: 'Cashier', start_date: '2018-01' }
  ],
  projects: [
    {
      id: 9,
      name: 'Bakery website',
      description: 'A page.',
      url: null,
      start_date: null,
      end_date: '2020-01',
      show_url: true,
      is_active: true
    }
  ],
  educations: [
    {
      id: 5,
      institution: 'Instituto Ejemplo',
      degree_id: 1,
      degree: { id: 1, name: 'Diploma' },
      field_of_study: null,
      start_year: null,
      end_year: null,
      is_active: true
    }
  ],
  certifications: [
    {
      id: 6,
      name: 'Food safety',
      issuing_organization: 'Example Org',
      issue_date: null,
      expiration_date: '2020-01',
      credential_id: null,
      credential_url: null,
      show_credential_url: true,
      is_active: true
    }
  ],
  languages: [
    { id: 4, language_code: 'es', language_name: 'Spanish', proficiency: 'B2', is_active: true }
  ]
};

const finding = (overrides: Partial<ReviewFinding>): ReviewFinding => ({
  ...findingFixture,
  text_kind: null,
  ...overrides
});

const reviewOf = (...findings: ReviewFinding[]): ReviewRead => ({ ...reviewFixture, findings });

const ruleFinding = finding({ id: 'rule-1', title: 'There are few skills', section: 'skills' });
const aiFinding = finding({
  id: 'ai-1',
  source: 'ai',
  code: 'vague_text',
  category: null,
  severity: 'suggestion',
  section: 'experience',
  entry_id: 7,
  field: 'functions',
  text_kind: 'responsibilities',
  title: 'Di cuánto pan vendías',
  detail: 'Texto <img src=x onerror=alert(1)> **literal**',
  quote: 'Closed the till'
});

const analysis: ReviewAnalysisRead = {
  fit: 'medium',
  summary: 'Encajas <b>en parte</b> con el puesto.',
  strengths: [{ text: 'Atención al cliente', quote: 'I sell things.' }],
  requirements: [
    { text: 'Atender clientes', status: 'shown' },
    { text: 'Llevar un equipo', status: 'missing' }
  ],
  findings: [aiFinding],
  priorities: ['ai-1', 'rule-1'],
  review: reviewOf(ruleFinding),
  notices: ['Your CV is long'],
  failed_sections: []
};

type Reply = (init: RequestInit | undefined) => Response | Promise<Response>;

interface Setup {
  cv?: CVRead;
  review?: () => Response | Promise<Response>;
  analyse?: Reply;
  provider?: () => string | null;
  isEnabled?: () => boolean;
}

function setup({
  cv = fullCv,
  review = () => json(reviewOf(ruleFinding)),
  analyse = () => json(analysis),
  provider = () => 'deepseek',
  isEnabled = () => true
}: Setup = {}) {
  let current = cv;
  const fetchMock = stubFetch({
    'GET /api/proxy/cvs/current': () => json(current),
    'PATCH /api/proxy/cvs/current': (init) => {
      current = { ...current, ...readBody(init) };
      return json(current);
    },
    'GET /api/proxy/cvs': () => json([]),
    'GET /api/proxy/cvs/current/review': review,
    [`POST ${ANALYSIS}`]: analyse,
    [`DELETE ${ANALYSIS}`]: () => new Response(null, { status: 204 }),
    'GET /api/proxy/users/me/ai-settings': () =>
      json({
        provider: provider(),
        model: 'model-1',
        api_key_hint: 'abcd',
        is_enabled: isEnabled()
      }),
    'GET /api/proxy/cvs/current/skills/grouped': () => json({ total: 0, groups: [] }),
    'GET /api/proxy/cvs/current/skill-categories': () => json([]),
    'GET /api/proxy/commons/countries': () => json(countriesFixture),
    'GET /api/proxy/commons/degrees': () => json([]),
    'GET /api/proxy/commons/languages': () => json(languagesFixture),
    'GET /api/proxy/commons/language-levels': () => json(languageLevelsFixture)
  });
  const view = renderWithQuery(<CvEditorView />);
  const requests = (method: string, url = '') =>
    requestsOf(fetchMock, method).filter(([input]) => String(input).endsWith(url));
  const sent = (method: string) => sentBody(fetchMock, method);
  const user = userEvent.setup();
  return { ...view, user, requests, sent };
}

type User = ReturnType<typeof userEvent.setup>;

const card = async () => within(await screen.findByRole('region', { name: 'CV review' }));
const click = async (user: User, name: string | RegExp) =>
  user.click(await screen.findByRole('button', { name }));
const showDetails = (user: User) => click(user, 'Show details');
const reviewWithAi = async (user: User) => {
  await click(user, 'Review with AI');
  await click(user, 'Start review');
};
const result = async () => within(await screen.findByRole('region', { name: 'Review with AI' }));

const pending =
  (seen?: (signal: AbortSignal) => void): Reply =>
  (init) =>
    new Promise<Response>((_resolve, reject) => {
      const signal = init!.signal!;
      seen?.(signal);
      signal.addEventListener('abort', () => reject(signal.reason));
    });

function matchOnly(matching: string) {
  const { matchMedia } = window;
  vi.stubGlobal('matchMedia', (query: string) => ({
    ...matchMedia(query),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    matches: query === matching
  }));
}

describe('score of the CV', () => {
  it.each([
    [92, 'strong', 'Strong'],
    [72, 'good', 'Good'],
    [55, 'fair', 'Fair'],
    [20, 'needs_work', 'Needs work']
  ] as const)('shows %i with its level in words', async (score, level, label) => {
    setup({ review: () => json({ ...reviewFixture, score, level }) });
    const panel = await card();
    expect(await panel.findByText(String(score))).toBeTruthy();
    expect(panel.getByText(label)).toBeTruthy();
    expect(panel.getByText(new RegExp(`Your score is ${score} out of 100: ${label}`))).toBeTruthy();
    expect(panel.getByText(/how complete and detailed your CV is.*not judge/)).toBeTruthy();
    expect(screen.queryByText(/ATS score/i)).toBeNull();
  });

  it('keeps the details closed until asked, with the parts of the score', async () => {
    const { user } = setup();
    const toggle = await screen.findByRole('button', { name: 'Show details' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('heading', { name: ruleFinding.title })).toBeNull();
    await user.click(toggle);
    expect(screen.getByRole('heading', { name: ruleFinding.title })).toBeTruthy();
    const part = screen.getByRole('progressbar', { name: 'Introduction and contact' });
    expect(part.getAttribute('aria-valuetext')).toBe('88 out of 100');
  });

  it('keeps the details open beside the CV on a wide screen', async () => {
    matchOnly('(min-width: 90rem)');
    setup();
    expect(await screen.findByRole('heading', { name: ruleFinding.title })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Show details' })).toBeNull();
  });

  it('invites to open the details with a short text on a phone', async () => {
    matchOnly('(max-width: 767px)');
    const { user } = setup();
    const toggle = await screen.findByRole('button', { name: 'See what to improve' });
    expect(screen.queryByText(/how complete and detailed your CV is/)).toBeNull();
    await user.click(toggle);
    expect(screen.getByRole('heading', { name: ruleFinding.title })).toBeTruthy();
    expect(screen.getByText(/how complete and detailed your CV is/)).toBeTruthy();
  });

  it('is kind to an empty CV and shows no number', async () => {
    const empty = { ...reviewFixture, score: null, level: null };
    setup({ review: () => json(empty) });
    const panel = await card();
    expect(await panel.findByText(/Your CV is still empty/)).toBeTruthy();
    expect(panel.queryByText(/\d/)).toBeNull();
    expect(panel.queryByRole('button')).toBeNull();
  });

  it('shows its own error without blocking the page', async () => {
    let fails = true;
    const { user } = setup({
      review: () => (fails ? json({ detail: 'No' }, 400) : json(reviewFixture))
    });
    const panel = await card();
    const retry = await panel.findByRole('button', { name: 'Try again' });
    expect(screen.getByRole('region', { name: 'Experience' })).toBeTruthy();
    fails = false;
    await user.click(retry);
    expect(await panel.findByText('72')).toBeTruthy();
    expect(panel.queryByRole('alert')).toBeNull();
  });

  it('updates after a save and keeps the old score meanwhile', async () => {
    let answer: ((response: Response) => void) | undefined;
    let calls = 0;
    const { user } = setup({
      review: () =>
        ++calls === 1
          ? json(reviewFixture)
          : new Promise<Response>((resolve) => {
              answer = resolve;
            })
    });
    const panel = await card();
    await panel.findByText('72');
    await click(user, 'Edit about');
    await click(user, 'Save changes');
    await waitFor(() => expect(calls).toBe(2));
    expect(panel.getByText('72')).toBeTruthy();
    expect(panel.queryByRole('status', { name: 'Loading your score' })).toBeNull();
    act(() => answer?.(json({ ...reviewFixture, score: 90, level: 'strong' })));
    expect(await panel.findByText('90')).toBeTruthy();
  });
});

describe('from a finding to its form', () => {
  it.each<[string, Partial<ReviewFinding>, string, () => HTMLElement]>([
    [
      'the name',
      { section: 'header', field: 'headline' },
      'Edit header',
      () => screen.getByLabelText('Headline')
    ],
    [
      'the contact details',
      { section: 'header', field: 'contact' },
      'Edit header',
      () => screen.getByLabelText('Contact email')
    ],
    [
      'the location',
      { section: 'header', field: 'location' },
      'Edit header',
      () => screen.getByRole('button', { name: 'Based in' })
    ],
    [
      'a hidden link',
      { section: 'header', field: 'links' },
      'Edit header',
      () => screen.getByRole('switch', { name: 'Show GitHub on CV' })
    ],
    [
      'the summary',
      { section: 'summary', field: null },
      'Edit about',
      () => screen.getByRole('textbox', { name: 'About' })
    ],
    [
      'the work mode of a job',
      { section: 'experience', entry_id: 8, field: 'work_mode' },
      'Edit experience',
      () => screen.getByRole('combobox', { name: 'Work mode' })
    ],
    [
      'the description of a job',
      { section: 'experience', entry_id: 7, field: 'description' },
      'Edit experience',
      () => screen.getByRole('textbox', { name: 'Description' })
    ],
    [
      'the quoted line of a job',
      { section: 'experience', entry_id: 7, field: 'functions', quote: 'Closed the till' },
      'Edit experience',
      () => screen.getByRole('textbox', { name: 'Responsibility 2' })
    ],
    [
      'a project',
      { section: 'projects', entry_id: 9, field: 'start_date' },
      'Edit project',
      () => screen.getByRole('button', { name: /Start/ })
    ],
    [
      'some studies',
      { section: 'education', entry_id: 5, field: 'years' },
      'Edit education',
      () => screen.getByLabelText('End year')
    ],
    [
      'a certification',
      { section: 'certifications', entry_id: 6, field: 'expiration_date' },
      'Edit certification',
      () => screen.getByRole('button', { name: /Expires/ })
    ]
  ])('opens %s and puts the focus there', async (_name, overrides, title, field) => {
    const { user } = setup({
      review: () => json(reviewOf(finding({ title: 'Check this', ...overrides })))
    });
    await showDetails(user);
    await click(user, /^Edit Check this/);
    expect(await screen.findByRole('dialog', { name: title })).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(field()));
  });

  it('opens a hidden link of another kind when it is the only one', async () => {
    const { user } = setup({
      cv: { ...fullCv, links: [{ kind: 'other', url: 'https://example.com', visible: false }] },
      review: () => json(reviewOf(finding({ section: 'header', field: 'links' })))
    });
    await showDetails(user);
    await click(user, /^Edit The summary is missing/);
    const toggle = await screen.findByRole('switch', { name: 'Show Other link 1 on CV' });
    await waitFor(() => expect(document.activeElement).toBe(toggle));
  });

  it('edits the entry of the finding, not another one', async () => {
    const { user } = setup({
      review: () =>
        json(reviewOf(finding({ section: 'experience', entry_id: 8, field: 'position' })))
    });
    await showDetails(user);
    await click(user, /^Edit The summary is missing Experience · Cashier/);
    const position = await screen.findByRole<HTMLInputElement>('textbox', { name: /Position/ });
    expect(position.value).toBe('Cashier');
  });

  it('opens the panel of skills', async () => {
    const { user } = setup();
    await showDetails(user);
    await click(user, /^Edit There are few skills/);
    expect(await screen.findByRole('dialog', { name: 'Skills' })).toBeTruthy();
  });

  it.each([
    ['experience', 'functions', 'Experience'],
    ['languages', 'languages', 'Languages']
  ] as const)('goes to the section of a finding about all of %s', async (section, field, name) => {
    const { user } = setup({ review: () => json(reviewOf(finding({ section, field }))) });
    await showDetails(user);
    await click(user, /^Show The summary is missing/);
    expect(document.activeElement).toBe(screen.getByRole('region', { name }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('adds an entry when the section has none', async () => {
    const { user } = setup({
      cv: { ...fullCv, experiences: [] },
      review: () => json(reviewOf(finding({ section: 'experience', field: null })))
    });
    await showDetails(user);
    await click(user, /^Add The summary is missing/);
    expect(await screen.findByRole('dialog', { name: 'Add experience' })).toBeTruthy();
  });

  it('highlights Improve with AI in that field only, without starting it', async () => {
    const { user, requests } = setup({ review: () => json(reviewOf(aiFinding)) });
    await showDetails(user);
    await click(user, /^Edit Di cuánto/);
    const suggested = await screen.findByRole('button', {
      name: 'Improve with AI: Responsibilities'
    });
    expect(suggested.getAttribute('aria-description')).toBe('Suggested for this text');
    expect(
      screen
        .getByRole('button', { name: 'Improve with AI: Description' })
        .getAttribute('aria-description')
    ).toBeNull();
    expect(screen.queryByRole('dialog', { name: 'Improve with AI' })).toBeNull();
    expect(requests('POST')).toHaveLength(0);
  });
});

const returnToTab = () => fireEvent(document, new Event('visibilitychange', { bubbles: true }));

describe('review with AI', () => {
  afterEach(() => vi.restoreAllMocks());

  it('explains who charges and shows the result apart from the score', async () => {
    const { user, sent, requests } = setup();
    await click(user, 'Review with AI');
    expect(
      await screen.findByText(/sent to DeepSeek, your AI provider, which charges/)
    ).toBeTruthy();
    expect(screen.getByText('Store manager')).toBeTruthy();
    expect(screen.queryByLabelText('What job do you want?')).toBeNull();
    await user.click(screen.getByRole('radio', { name: 'Spanish' }));
    await click(user, 'Start review');

    const ai = await result();
    expect(sent('POST')).toEqual({ language: 'es' });
    expect(requests('PATCH')).toHaveLength(0);
    expect(ai.getByText('Medium')).toBeTruthy();
    expect(ai.getByText(/according to AI/)).toBeTruthy();
    expect(ai.getByText(/It does not change your score/)).toBeTruthy();
    expect(ai.getByText('Atención al cliente')).toBeTruthy();
    expect(ai.getByText('I sell things.').tagName).toBe('BLOCKQUOTE');
    expect(ai.getByText('Not shown')).toBeTruthy();
    expect(ai.getByText('Your CV is long')).toBeTruthy();
    expect(ai.queryByText('72')).toBeNull();
    await waitFor(() =>
      expect(document.activeElement).toBe(ai.getByRole('heading', { name: 'Review with AI' }))
    );
  });

  it('mixes the priorities in their order, with their source, and keeps the rest behind', async () => {
    const other = finding({ id: 'rule-2', title: 'There are no languages', section: 'languages' });
    const { user } = setup({ review: () => json(reviewOf(ruleFinding, other)) });
    await reviewWithAi(user);
    const list = within(await screen.findByRole('region', { name: 'What to do first' }));
    const rows = list.getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByRole('heading', { name: aiFinding.title })).toBeTruthy();
    expect(within(rows[0]).getByText('AI')).toBeTruthy();
    expect(within(rows[1]).getByRole('heading', { name: ruleFinding.title })).toBeTruthy();
    expect(within(rows[1]).getByText('Aptum rules')).toBeTruthy();
    await user.click(list.getByRole('button', { name: 'Show 1 more' }));
    expect(list.getByRole('heading', { name: other.title })).toBeTruthy();
  });

  it('shows the texts of the AI as plain text', async () => {
    const { user, container } = setup();
    await reviewWithAi(user);
    expect((await result()).getByText(analysis.summary)).toBeTruthy();
    expect(screen.getByText(aiFinding.detail)).toBeTruthy();
    expect(container.querySelector('img[src=x]')).toBeNull();
  });

  it('asks for the job, proposes one and saves it before the review', async () => {
    const { user, sent, requests } = setup({ cv: { ...fullCv, target_role: null } });
    await click(user, 'Review with AI');
    const role = await screen.findByLabelText<HTMLInputElement>('What job do you want?');
    expect(role.value).toBe('Backend Engineer');
    await user.clear(role);
    await click(user, 'Start review');
    expect(await screen.findByText('Write the job you want.')).toBeTruthy();
    expect(document.activeElement).toBe(role);
    expect(requests('PATCH')).toHaveLength(0);

    await user.type(role, ' Store manager ');
    await click(user, 'Start review');
    const ai = await result();
    expect(sent('PATCH')).toEqual({ target_role: 'Store manager' });
    expect(requests('POST')).toHaveLength(1);
    expect(ai.getByText('Store manager')).toBeTruthy();
    expect(ai.queryByText(/Your CV changed/)).toBeNull();
  });

  it('does not start the review when the job could not be saved', async () => {
    const { user, requests } = setup({ cv: { ...fullCv, target_role: null } });
    const fetchMock = vi.mocked(fetch);
    const answer = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (input, init) =>
      init?.method === 'PATCH' ? json({ detail: 'Not saved' }, 422) : answer(input, init)
    );
    await reviewWithAi(user);
    expect(await screen.findByText('Not saved')).toBeTruthy();
    expect(requests('POST')).toHaveLength(0);
  });

  it('confirms before it stops, then aborts and tells the API', async () => {
    let signal: AbortSignal | undefined;
    const { user, requests } = setup({
      analyse: pending((used) => {
        signal = used;
      })
    });
    await reviewWithAi(user);
    expect(await screen.findByText(/Working… This can take up to 4 minutes/)).toBeTruthy();
    expect(hasUnsavedChanges()).toBe(true);
    await waitFor(() => expect(signal).toBeDefined());

    await click(user, 'Cancel');
    const confirm = within(await screen.findByRole('dialog', { name: 'Stop this review?' }));
    expect(confirm.getByText(/may still charge you/)).toBeTruthy();
    await user.click(confirm.getByRole('button', { name: 'Cancel' }));
    expect(signal?.aborted).toBe(false);

    await user.keyboard('{Escape}');
    await click(user, 'Stop review');
    await waitFor(() => expect(requests('DELETE', ANALYSIS)).toHaveLength(1));
    expect(signal?.aborted).toBe(true);
    expect(screen.queryByRole('dialog', { name: 'Review with AI' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Review with AI' })).toBeNull();
    expect(hasUnsavedChanges()).toBe(false);
  });

  it('shows the error of the API and lets the user try again', async () => {
    let attempts = 0;
    const { user, requests } = setup({
      analyse: () =>
        ++attempts === 1 ? json({ detail: 'Your account has no credit left' }, 400) : json(analysis)
    });
    await reviewWithAi(user);
    expect((await screen.findByRole('alert')).textContent).toBe('Your account has no credit left');
    await click(user, 'Start review');
    expect(await result()).toBeTruthy();
    expect(requests('DELETE')).toHaveLength(0);
  });

  it('shows a partial result, also without a fit', async () => {
    const partial: ReviewAnalysisRead = {
      ...analysis,
      fit: null,
      failed_sections: ['projects', 'background']
    };
    const { user } = setup({ analyse: () => json(partial) });
    await reviewWithAi(user);
    const ai = await result();
    expect(ai.getByText('Not decided')).toBeTruthy();
    expect(
      ai.getByText(/could not review your projects and your studies, skills and languages/)
    ).toBeTruthy();
  });

  it('keeps an old result, says so and has no button for an entry that is gone', async () => {
    const { user, queryClient } = setup();
    await reviewWithAi(user);
    const ai = await result();
    expect(ai.queryByText(/Your CV changed/)).toBeNull();
    expect(screen.getByRole('button', { name: /^Edit Di cuánto/ })).toBeTruthy();

    act(() => {
      queryClient.setQueryData<CVRead>(getReadMyCvQueryKey(), {
        ...fullCv,
        experiences: fullCv.experiences!.slice(1)
      });
    });
    expect(await ai.findByText('Your CV changed since this review.')).toBeTruthy();
    expect(ai.getByText('Medium')).toBeTruthy();
    expect(screen.getByRole('heading', { name: aiFinding.title })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Di cuánto/ })).toBeNull();
    expect(screen.getByText('This is no longer on your CV.')).toBeTruthy();

    await user.click(ai.getByRole('button', { name: 'Review again' }));
    await click(user, 'Start review');
    await waitFor(() => expect(ai.queryByText(/Your CV changed/)).toBeNull());
    await waitFor(() =>
      expect(document.activeElement).toBe(ai.getByRole('heading', { name: 'Review with AI' }))
    );
  });

  it('never shows the result of one CV in another, and keeps both', async () => {
    const { user, queryClient } = setup();
    await reviewWithAi(user);
    await result();
    const open = (cv: CVRead) =>
      act(() => {
        queryClient.setQueryData<CVRead>(getReadMyCvQueryKey(), cv);
      });
    open({ ...fullCv, id: cvId(2), headline: 'Baker' });
    await screen.findByText('Baker');
    await showDetails(user);
    expect(screen.queryByRole('region', { name: 'Review with AI' })).toBeNull();
    open(fullCv);
    await screen.findByText('Backend Engineer');
    await showDetails(user);
    expect((await result()).getByText('Medium')).toBeTruthy();
  });

  it('asks for a key instead of offering the review, and notices the new key', async () => {
    let provider: string | null = null;
    const { user } = setup({ provider: () => provider });
    expect(await screen.findByText('72')).toBeTruthy();
    const link = await screen.findByRole('link', { name: /Add API key/ });
    expect(link.getAttribute('href')).toBe('/dashboard/ai-assistant#ai-key');
    expect(screen.queryByRole('button', { name: 'Review with AI' })).toBeNull();
    provider = 'openai';
    fireEvent(document, new Event('visibilitychange', { bubbles: true }));
    await click(user, 'Review with AI');
    expect(await screen.findByText(/sent to OpenAI/)).toBeTruthy();
  });

  it('hides the result and its marks while AI is off, and brings them back', async () => {
    let isEnabled = true;
    const { user } = setup({ isEnabled: () => isEnabled });
    await reviewWithAi(user);
    await result();
    isEnabled = false;
    returnToTab();
    expect(await screen.findByRole('link', { name: /Turn on AI/ })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Review with AI' })).toBeNull();
    expect(screen.queryByRole('button', { name: /AI note/ })).toBeNull();
    expect(screen.getByText('72')).toBeTruthy();
    isEnabled = true;
    returnToTab();
    expect(await result()).toBeTruthy();
    expect(screen.getByRole('button', { name: /AI note/ })).toBeTruthy();
  });
});

const statusOf = (section: ReviewSection) =>
  document.getElementById(`cv-${section}`)!.getAttribute('data-review');

describe('parts of the CV with notes of the AI', () => {
  const note = { name: `1 AI note about ${job.position}` };

  it('highlights only the entry with a note, and not what the rules found', async () => {
    const { user } = setup();
    await screen.findByText('72');
    expect(screen.queryByRole('button', { name: /AI note/ })).toBeNull();
    await reviewWithAi(user);
    const mark = await screen.findByRole('button', note);
    expect(mark.closest('li')!.getAttribute('data-review')).toBe('flagged');
    expect(screen.getAllByRole('button', { name: /AI note/ })).toHaveLength(1);
    expect(statusOf('skills')).toBe('idle');
  });

  it('opens the form of the note from its entry, in its field', async () => {
    const { user } = setup();
    await reviewWithAi(user);
    await user.click(await screen.findByRole('button', note));
    const notes = within(await screen.findByRole('dialog', { name: 'What the AI noticed' }));
    expect(notes.getByText(aiFinding.detail)).toBeTruthy();
    await user.click(notes.getByRole('button', { name: /^Edit Di cuánto/ }));
    expect(await screen.findByRole('dialog', { name: 'Edit experience' })).toBeTruthy();
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Responsibility 2' }))
    );
  });

  it('stops highlighting when the text of the note changes', async () => {
    const { user, queryClient } = setup();
    await reviewWithAi(user);
    await screen.findByRole('button', note);
    const [first, ...others] = fullCv.experiences!;
    act(() => {
      queryClient.setQueryData<CVRead>(getReadMyCvQueryKey(), {
        ...fullCv,
        experiences: [{ ...first, functions: [{ id: 2, description: 'Balanced it' }] }, ...others]
      });
    });
    expect(await screen.findByText('Changed since the AI review')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /AI note/ })).toBeNull();
  });

  it('marks what is under review, and clears it when the review fails or stops', async () => {
    let attempts = 0;
    const { user } = setup({
      analyse: (init) => (++attempts === 2 ? json({ detail: 'No' }, 400) : pending()(init))
    });
    await reviewWithAi(user);
    await waitFor(() => expect(statusOf('experience')).toBe('reviewing'));
    expect(statusOf('skills')).toBe('idle');
    await click(user, 'Cancel');
    await click(user, 'Stop review');
    await waitFor(() => expect(statusOf('experience')).toBe('idle'));
    await reviewWithAi(user);
    expect((await screen.findByRole('alert')).textContent).toBe('No');
    expect(statusOf('experience')).toBe('idle');
  });
});
