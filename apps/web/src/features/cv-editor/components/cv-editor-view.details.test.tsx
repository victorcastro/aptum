import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import type { CVRead } from '@/lib/api/generated/models';
import { countriesFixture, cvFixture, reviewFixture } from '@/test/fixtures';
import { json, readBody, sentBody, stubFetch, type FetchMock } from '@/test/http';
import { renderWithQuery } from '@/test/render';
import { CvEditorView } from './cv-editor-view';

function setup(cv: CVRead = cvFixture) {
  const fetchMock = stubFetch({
    'GET /api/proxy/cvs/current': () => json(cv),
    'GET /api/proxy/cvs/current/review': () => json(reviewFixture),
    'GET /api/proxy/cvs/current/skills/grouped': () => json({ total: 0, groups: [] }),
    'GET /api/proxy/commons/countries': () => json(countriesFixture),
    'PATCH /api/proxy/cvs/current': (init) => json({ ...cv, ...readBody(init) })
  });
  renderWithQuery(<CvEditorView />);
  return fetchMock;
}

const savedCv = (fetchMock: FetchMock) => sentBody(fetchMock, 'PATCH');

const editCv = async () =>
  userEvent.click(await screen.findByRole('button', { name: 'Edit header' }));

const openTab = (name: string) => userEvent.click(screen.getByRole('tab', { name }));

const save = () => userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

describe('edit CV', () => {
  it('saves only the identity fields', async () => {
    const fetchMock = setup();
    await editCv();
    const headline = screen.getByLabelText('Headline');
    await userEvent.clear(headline);
    await userEvent.type(headline, 'Staff Engineer');
    await save();

    await waitFor(() => expect(savedCv(fetchMock)).toBeTruthy());
    expect(savedCv(fetchMock)).toEqual({
      first_name: 'Jane',
      last_name: 'Example',
      headline: 'Staff Engineer',
      contact_email: 'jane@example.com',
      phone: null,
      links: [],
      based_in: 'CA',
      timezone_label: null,
      work_authorization: null,
      work_authorization_country: null,
      work_preferences: [],
      available_immediately: false
    });
  });

  it('saves the location of a CV without a time zone, sending it as null', async () => {
    const fetchMock = setup();
    await editCv();
    await save();

    await waitFor(() => expect(savedCv(fetchMock)).toBeTruthy());
    expect(savedCv(fetchMock)).toMatchObject({
      based_in: 'CA',
      timezone_label: null
    });
  });

  it('searches the time zones by zone, city or country', async () => {
    const fetchMock = setup();
    await editCv();
    await openTab('Availability');

    await userEvent.click(screen.getByRole('button', { name: 'Time zone' }));
    await userEvent.type(screen.getByPlaceholderText('Search by zone, city or country…'), 'madrid');
    const [first] = screen.getAllByRole('option');
    expect(first.textContent).toBe('CET — Central Europe');
    await userEvent.click(first);
    await save();

    await waitFor(() => expect(savedCv(fetchMock)).toBeTruthy());
    expect(savedCv(fetchMock).timezone_label).toBe('CET');
  });

  it('validates the LinkedIn and GitHub domains', async () => {
    const fetchMock = setup();
    await editCv();
    await openTab('Links');

    const [, linkedinSwitch, githubSwitch] = screen.getAllByRole('switch', {
      name: /on CV/
    });
    await userEvent.click(linkedinSwitch);
    await userEvent.click(githubSwitch);
    await userEvent.type(screen.getByLabelText('LinkedIn'), 'https://example.com/in/jane');
    await userEvent.type(screen.getByLabelText('GitHub'), 'https://gitlab.com/jane');
    await save();

    expect(await screen.findByText(/Enter a LinkedIn URL/)).toBeTruthy();
    expect(screen.getByText(/Enter a GitHub URL/)).toBeTruthy();
    expect(savedCv(fetchMock)).toBeUndefined();
  });

  it('sends the links in CV order and lets a link be hidden on the CV', async () => {
    const fetchMock = setup();
    await editCv();
    await openTab('Links');

    const [portfolioSwitch, , githubSwitch] = screen.getAllByRole('switch', {
      name: /on CV/
    });
    await userEvent.click(portfolioSwitch);
    await userEvent.click(githubSwitch);
    await userEvent.type(screen.getByLabelText('Portfolio'), 'https://jane.example.dev');
    await userEvent.type(screen.getByLabelText('GitHub'), 'https://github.com/jane');
    await userEvent.click(githubSwitch);
    await save();

    await waitFor(() => expect(savedCv(fetchMock)).toBeTruthy());
    expect(savedCv(fetchMock).links).toEqual([
      {
        kind: 'portfolio',
        label: 'Portfolio',
        url: 'https://jane.example.dev',
        visible: true
      },
      {
        kind: 'github',
        label: 'GitHub',
        url: 'https://github.com/jane',
        visible: false
      }
    ]);
  });

  it('disables a link field while its switch is off', async () => {
    setup();
    await editCv();
    await openTab('Links');

    const [portfolioSwitch] = screen.getAllByRole('switch', { name: /on CV/ });
    expect(portfolioSwitch.getAttribute('aria-checked')).toBe('false');
    expect((screen.getByLabelText('Portfolio') as HTMLInputElement).disabled).toBe(true);
    await userEvent.click(portfolioSwitch);
    expect((screen.getByLabelText('Portfolio') as HTMLInputElement).disabled).toBe(false);
  });

  it('keeps the sponsorship need off the CV and explains why', async () => {
    setup({ ...cvFixture, work_authorization: 'requires_sponsorship' });
    await editCv();
    await openTab('Availability');
    expect(screen.getByText(/This won.t appear on your CV/)).toBeTruthy();
  });

  it('saves the location and availability fields, never sending relocation or preferences null', async () => {
    const fetchMock = setup();
    await editCv();
    await openTab('Availability');

    expect(screen.getByRole('button', { name: 'Authorized in' }).textContent).toBe("Don't specify");
    await userEvent.click(screen.getByRole('combobox', { name: 'Status' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Authorized to work' }));
    await userEvent.click(screen.getByRole('button', { name: 'Hybrid' }));
    await userEvent.click(screen.getByRole('button', { name: 'Remote' }));
    await userEvent.click(screen.getByRole('button', { name: 'Relocation' }));
    await save();

    await waitFor(() => expect(savedCv(fetchMock)).toBeTruthy());
    expect(savedCv(fetchMock)).toMatchObject({
      based_in: 'CA',
      timezone_label: null,
      work_authorization: 'authorized',
      work_authorization_country: null,
      work_preferences: ['remote', 'hybrid', 'relocation'],
      available_immediately: false
    });
  });

  it('saves the private target role with the summary', async () => {
    const fetchMock = setup({ ...cvFixture, summary: 'Backend engineer.' });
    await userEvent.click(await screen.findByRole('button', { name: 'Edit about' }));
    expect(screen.getByText(/private and never printed on your CV/)).toBeTruthy();
    const role = screen.getByLabelText('Target role') as HTMLInputElement;
    expect(role.maxLength).toBe(255);
    await userEvent.type(role, 'Data analyst');
    await save();

    await waitFor(() => expect(savedCv(fetchMock)).toBeTruthy());
    expect(savedCv(fetchMock)).toEqual({
      summary: 'Backend engineer.',
      target_role: 'Data analyst'
    });
  });

  it('clears the target role', async () => {
    const fetchMock = setup({
      ...cvFixture,
      summary: 'Backend engineer.',
      target_role: 'Data analyst'
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Edit about' }));
    await userEvent.clear(screen.getByLabelText('Target role'));
    await save();
    await waitFor(() => expect(savedCv(fetchMock)?.target_role).toBeNull());
  });

  it('shows the CV links and work authorization fields', async () => {
    stubFetch({
      'GET /api/proxy/cvs/current': () => json(cvFixture),
      'GET /api/proxy/cvs/current/skills/grouped': () => json({ total: 0, groups: [] }),
      'GET /api/proxy/commons/countries': () => json(countriesFixture)
    });
    renderWithQuery(<CvEditorView />);

    await userEvent.click(await screen.findByRole('button', { name: 'Edit header' }));
    for (const label of ['LinkedIn', 'GitHub', 'Portfolio']) {
      expect(screen.getByLabelText(label)).toBeTruthy();
    }
    await userEvent.click(screen.getByRole('tab', { name: 'Availability' }));
    expect(screen.getByRole('button', { name: 'Relocation' })).toBeTruthy();
    expect(screen.queryByLabelText('English level')).toBeNull();
  });
});
