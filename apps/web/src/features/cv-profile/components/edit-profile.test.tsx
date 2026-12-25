import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import type { ProfileRead } from '@/lib/api/generated/models';
import { countriesFixture, profileFixture } from '@/test/fixtures';
import { json, renderWithQuery, stubFetch } from '@/test/utils';
import { CvProfileView } from './cv-profile-view';

function setup(profile: ProfileRead = profileFixture) {
  const fetchMock = stubFetch({
    'GET /api/proxy/profile/me': () => json(profile),
    'GET /api/proxy/profile/me/skills/grouped': () => json({ total: 0, groups: [] }),
    'GET /api/proxy/commons/countries': () => json(countriesFixture),
    'PATCH /api/proxy/profile/me': (init) => json({ ...profile, ...JSON.parse(String(init?.body)) })
  });
  renderWithQuery(<CvProfileView />);
  return fetchMock;
}

const sentBody = (fetchMock: ReturnType<typeof stubFetch>) => {
  const call = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH');
  return call ? JSON.parse(String(call[1]?.body)) : undefined;
};

const editProfile = async () =>
  userEvent.click(await screen.findByRole('button', { name: 'Edit profile' }));

const openTab = (name: string) => userEvent.click(screen.getByRole('tab', { name }));

const save = () => userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

describe('edit profile', () => {
  it('saves only the identity fields', async () => {
    const fetchMock = setup();
    await editProfile();
    const headline = screen.getByLabelText('Headline');
    await userEvent.clear(headline);
    await userEvent.type(headline, 'Staff Engineer');
    await save();

    await waitFor(() => expect(sentBody(fetchMock)).toBeTruthy());
    expect(sentBody(fetchMock)).toEqual({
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

  it('saves the location of a profile without a time zone, sending it as null', async () => {
    const fetchMock = setup();
    await editProfile();
    await save();

    await waitFor(() => expect(sentBody(fetchMock)).toBeTruthy());
    expect(sentBody(fetchMock)).toMatchObject({
      based_in: 'CA',
      timezone_label: null
    });
  });

  it('searches the time zones by zone, city or country', async () => {
    const fetchMock = setup();
    await editProfile();
    await openTab('Availability');

    await userEvent.click(screen.getByRole('button', { name: 'Time zone' }));
    await userEvent.type(screen.getByPlaceholderText('Search by zone, city or country…'), 'madrid');
    const [first] = screen.getAllByRole('option');
    expect(first.textContent).toBe('CET — Central Europe');
    await userEvent.click(first);
    await save();

    await waitFor(() => expect(sentBody(fetchMock)).toBeTruthy());
    expect(sentBody(fetchMock).timezone_label).toBe('CET');
  });

  it('validates the LinkedIn and GitHub domains', async () => {
    const fetchMock = setup();
    await editProfile();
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
    expect(sentBody(fetchMock)).toBeUndefined();
  });

  it('sends the links in CV order and lets a link be hidden on the CV', async () => {
    const fetchMock = setup();
    await editProfile();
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

    await waitFor(() => expect(sentBody(fetchMock)).toBeTruthy());
    expect(sentBody(fetchMock).links).toEqual([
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
    await editProfile();
    await openTab('Links');

    const [portfolioSwitch] = screen.getAllByRole('switch', { name: /on CV/ });
    expect(portfolioSwitch.getAttribute('aria-checked')).toBe('false');
    expect((screen.getByLabelText('Portfolio') as HTMLInputElement).disabled).toBe(true);
    await userEvent.click(portfolioSwitch);
    expect((screen.getByLabelText('Portfolio') as HTMLInputElement).disabled).toBe(false);
  });

  it('keeps the sponsorship need off the CV and explains why', async () => {
    setup({ ...profileFixture, work_authorization: 'requires_sponsorship' });
    await editProfile();
    await openTab('Availability');
    expect(screen.getByText(/This won.t appear on your CV/)).toBeTruthy();
  });

  it('saves the location and availability fields, never sending relocation or preferences null', async () => {
    const fetchMock = setup();
    await editProfile();
    await openTab('Availability');

    expect(screen.getByRole('button', { name: 'Authorized in' }).textContent).toBe("Don't specify");
    await userEvent.click(screen.getByRole('combobox', { name: 'Status' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Authorized to work' }));
    await userEvent.click(screen.getByRole('button', { name: 'Hybrid' }));
    await userEvent.click(screen.getByRole('button', { name: 'Remote' }));
    await userEvent.click(screen.getByRole('button', { name: 'Relocation' }));
    await save();

    await waitFor(() => expect(sentBody(fetchMock)).toBeTruthy());
    expect(sentBody(fetchMock)).toMatchObject({
      based_in: 'CA',
      timezone_label: null,
      work_authorization: 'authorized',
      work_authorization_country: null,
      work_preferences: ['remote', 'hybrid', 'relocation'],
      available_immediately: false
    });
  });
});
