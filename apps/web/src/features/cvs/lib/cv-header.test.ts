import { describe, expect, it } from 'vitest';

import type { CVLink, CVRead } from '@/lib/api/generated/models';
import {
  authorizationPhrase,
  availabilityLine,
  availabilityTags,
  formatLinkDisplay,
  headerLinks,
  locationWithTimezone,
  normalizeLinkHref,
  workPreferencePhrase
} from './cv-header';

const names: Record<string, string> = { ES: 'Spain', CA: 'Canada' };
const countryName = (code: string | null | undefined) => (code ? (names[code] ?? code) : '');

describe('workPreferencePhrase', () => {
  it.each([
    [null, null],
    [[], null],
    [['onsite'], null],
    [['remote'], 'Open to remote'],
    [['hybrid'], 'Open to hybrid'],
    [['remote', 'hybrid'], 'Open to remote or hybrid'],
    [['hybrid', 'remote'], 'Open to remote or hybrid'],
    [['remote', 'onsite'], 'Open to remote'],
    [['hybrid', 'onsite'], 'Open to hybrid'],
    [['remote', 'hybrid', 'onsite'], 'Open to remote or hybrid'],
    [['relocation'], 'Open to relocation'],
    [['onsite', 'relocation'], 'Open to relocation'],
    [['remote', 'relocation'], 'Open to remote or relocation'],
    [['hybrid', 'relocation'], 'Open to hybrid or relocation'],
    [['relocation', 'hybrid', 'remote'], 'Open to remote, hybrid or relocation']
  ])('%j -> %j', (preferences, expected) => {
    expect(workPreferencePhrase(preferences)).toBe(expected);
  });
});

describe('authorizationPhrase', () => {
  it.each([
    ['authorized', 'Spain', 'Authorized to work in Spain'],
    ['authorized', null, 'Authorized to work'],
    ['authorized', '', 'Authorized to work'],
    ['requires_sponsorship', 'Spain', null],
    ['requires_sponsorship', null, null],
    [null, 'Spain', null],
    [null, null, null]
  ])('%j in %j -> %j', (status, country, expected) => {
    expect(authorizationPhrase(status, country)).toBe(expected);
  });
});

describe('locationWithTimezone', () => {
  it.each([
    ['Based in Spain', 'CET', 'Based in Spain (CET)'],
    ['Based in Spain', null, 'Based in Spain'],
    ['', 'CET', null],
    [null, null, null]
  ])('%j with %j -> %j', (location, timezone, expected) => {
    expect(locationWithTimezone(location, timezone)).toBe(expected);
  });
});

describe('availabilityLine', () => {
  const base: Partial<CVRead> = {
    based_in: 'ES',
    timezone_label: null,
    work_preferences: [],
    available_immediately: false,
    work_authorization: null,
    work_authorization_country: null
  };
  const noLocation = { based_in: null };

  it.each<[Partial<CVRead>, string | null]>([
    [
      {
        timezone_label: 'CET',
        work_preferences: ['remote', 'relocation'],
        work_authorization: 'authorized',
        work_authorization_country: 'ES'
      },
      'Based in Spain (CET) | Open to remote or relocation | Authorized to work in Spain'
    ],
    [
      {
        timezone_label: 'CET',
        work_preferences: ['remote'],
        work_authorization: 'authorized',
        work_authorization_country: 'ES'
      },
      'Based in Spain (CET) | Open to remote | Authorized to work in Spain'
    ],
    [{}, 'Based in Spain'],
    [
      { timezone_label: 'CET', available_immediately: true, work_preferences: ['remote'] },
      'Based in Spain (CET) | Available immediately | Open to remote'
    ],
    [{ ...noLocation, available_immediately: true }, 'Available immediately'],
    [{ work_authorization: 'authorized' }, 'Based in Spain | Authorized to work'],
    [
      { work_authorization: 'requires_sponsorship', work_authorization_country: 'ES' },
      'Based in Spain'
    ],
    [
      { work_authorization: 'requires_sponsorship', work_preferences: ['relocation'] },
      'Based in Spain | Open to relocation'
    ],
    [{ work_preferences: ['onsite', 'relocation'] }, 'Based in Spain | Open to relocation'],
    [{ work_preferences: ['hybrid', 'remote'] }, 'Based in Spain | Open to remote or hybrid'],
    [{ ...noLocation, timezone_label: 'CET', work_preferences: ['hybrid'] }, 'Open to hybrid'],
    [
      {
        ...noLocation,
        work_authorization: 'authorized',
        work_authorization_country: 'ES',
        work_preferences: ['relocation']
      },
      'Open to relocation | Authorized to work in Spain'
    ],
    [{ ...noLocation, timezone_label: 'CET' }, null],
    [{ ...noLocation, work_authorization: 'requires_sponsorship' }, null],
    [{ ...noLocation, work_preferences: undefined }, null]
  ])('%j -> %j', (fields, expected) => {
    const line = availabilityLine({ ...base, ...fields }, countryName);
    expect(line).toBe(expected);
    if (line) {
      expect(line.startsWith(' |')).toBe(false);
      expect(line.endsWith('| ')).toBe(false);
      expect(line).not.toContain('|  |');
    }
  });

  it('loads a CV saved before the new fields existed', () => {
    expect(
      availabilityLine({ based_in: 'ES', work_authorization: 'authorized' }, countryName)
    ).toBe('Based in Spain | Authorized to work');
  });
});

describe('availabilityTags', () => {
  it('lists the phrases after the location, without the sponsorship need', () => {
    expect(
      availabilityTags(
        {
          work_preferences: ['remote', 'relocation'],
          work_authorization: 'authorized',
          work_authorization_country: 'ES'
        },
        countryName
      )
    ).toEqual(['Open to remote or relocation', 'Authorized to work in Spain']);
    expect(availabilityTags({ work_authorization: 'requires_sponsorship' }, countryName)).toEqual(
      []
    );
  });
});

describe('formatLinkDisplay', () => {
  it.each([
    ['https://www.linkedin.com/in/jane-example/', 'linkedin.com/in/jane-example'],
    ['https://www.linkedin.com/in/test/', 'linkedin.com/in/test'],
    ['https://github.com/test', 'github.com/test'],
    ['https://jane.example.dev', 'jane.example.dev'],
    ['https://jane.example.dev/', 'jane.example.dev'],
    ['http://www.example.com/blog/', 'example.com/blog'],
    ['www.example.com/blog', 'example.com/blog'],
    ['example.com', 'example.com'],
    ['https://medium.com/@alex/post?utm=1&x=2', 'medium.com/@alex/post?utm=1&x=2'],
    ['https://example.com/path/?q=1', 'example.com/path?q=1'],
    ['https://example.com/page#top', 'example.com/page#top']
  ])('%s -> %s', (url, display) => {
    expect(formatLinkDisplay(url)).toBe(display);
  });
});

describe('normalizeLinkHref', () => {
  it.each([
    ['https://www.linkedin.com/in/test/', 'https://www.linkedin.com/in/test/'],
    ['http://example.com', 'http://example.com'],
    ['www.example.com/blog', 'https://www.example.com/blog'],
    ['example.com/?q=1', 'https://example.com/?q=1'],
    ['  github.com/test ', 'https://github.com/test']
  ])('%j -> %s', (url, href) => {
    expect(normalizeLinkHref(url)).toBe(href);
  });
});

const link = (kind: CVLink['kind'], url: string, visible = true): CVLink => ({
  kind,
  label: kind,
  url,
  visible
});

describe('headerLinks', () => {
  it('shows links that read the same once, and the first one stays', () => {
    const shown = headerLinks([
      link('other', 'https://linkedin.com/in/alex'),
      link('linkedin', 'https://www.linkedin.com/in/alex/')
    ]);
    expect(shown.map(({ href }) => href)).toEqual(['https://www.linkedin.com/in/alex/']);
  });

  it('orders LinkedIn, GitHub, portfolio, then others in saved order', () => {
    expect(
      headerLinks([
        link('other', 'https://medium.com/@alex'),
        link('portfolio', 'https://alex.dev/'),
        link('github', 'https://github.com/alex'),
        link('other', 'https://dev.to/alex'),
        link('linkedin', 'https://www.linkedin.com/in/alex/'),
        link('other', 'https://hidden.example.com', false)
      ])
    ).toEqual([
      {
        kind: 'linkedin',
        label: 'linkedin.com/in/alex',
        href: 'https://www.linkedin.com/in/alex/'
      },
      { kind: 'github', label: 'github.com/alex', href: 'https://github.com/alex' },
      { kind: 'portfolio', label: 'alex.dev', href: 'https://alex.dev/' },
      { kind: 'other', label: 'medium.com/@alex', href: 'https://medium.com/@alex' },
      { kind: 'other', label: 'dev.to/alex', href: 'https://dev.to/alex' }
    ]);
  });

  it('drops repeated URLs and empty lists', () => {
    expect(
      headerLinks([link('portfolio', 'https://a.dev'), link('other', 'https://a.dev')])
    ).toEqual([{ kind: 'portfolio', label: 'a.dev', href: 'https://a.dev' }]);
    expect(headerLinks(undefined)).toEqual([]);
  });
});
