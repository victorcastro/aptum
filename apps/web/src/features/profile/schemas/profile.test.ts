import { describe, expect, it } from 'vitest';

import { githubUrlSchema, linkedinUrlSchema, profileFormSchema } from './profile';

describe('LinkedIn URL', () => {
  it.each([
    'https://linkedin.com/in/jane-example',
    'https://www.linkedin.com/in/jane-example',
    'https://uk.linkedin.com/in/jane-example',
    'http://www.LinkedIn.com/in/jane-example',
    '  https://www.linkedin.com/in/jane-example  '
  ])('accepts %s', (url) => {
    expect(linkedinUrlSchema.safeParse(url).success).toBe(true);
  });

  it.each([
    'https://example.com/in/jane-example',
    'https://notlinkedin.com/in/jane-example',
    'https://linkedin.com.example.org/in/jane-example',
    'https://github.com/jane-example',
    'ftp://linkedin.com/in/jane-example',
    'linkedin.com/in/jane-example'
  ])('rejects %s', (url) => {
    expect(linkedinUrlSchema.safeParse(url).success).toBe(false);
  });

  it('gives one message for a value that is not a URL', () => {
    const result = linkedinUrlSchema.safeParse('not a url');
    expect(result.error?.issues).toHaveLength(1);
  });
});

describe('GitHub URL', () => {
  it.each(['https://github.com/jane-example', 'https://gist.github.com/jane-example'])(
    'accepts %s',
    (url) => {
      expect(githubUrlSchema.safeParse(url).success).toBe(true);
    }
  );

  it.each([
    'https://gitlab.com/jane-example',
    'https://github.com.example.org/jane-example',
    'https://mygithub.com/jane-example',
    'mailto:jane@github.com'
  ])('rejects %s', (url) => {
    expect(githubUrlSchema.safeParse(url).success).toBe(false);
  });
});

describe('profile form', () => {
  it('accepts any http(s) portfolio URL up to 500 characters', () => {
    expect(profileFormSchema.safeParse({ portfolio_url: 'https://jane.example.dev' }).success).toBe(
      true
    );
    const long = `https://example.dev/${'a'.repeat(481)}`;
    expect(long.length).toBe(501);
    expect(profileFormSchema.safeParse({ portfolio_url: long }).success).toBe(false);
  });

  it('sends null to clear the optional fields', () => {
    const result = profileFormSchema.parse({
      linkedin_url: null,
      github_url: null,
      portfolio_url: null,
      work_authorization: null,
      work_authorization_country: null
    });
    expect(result).toMatchObject({ linkedin_url: null, work_authorization: null });
  });

  it('accepts relocation among the work preferences', () => {
    expect(
      profileFormSchema.parse({ work_preferences: ['remote', 'relocation'] }).work_preferences
    ).toEqual(['remote', 'relocation']);
    expect(profileFormSchema.safeParse({ work_preferences: ['moon'] }).success).toBe(false);
  });

  it('validates the enums and the authorization country', () => {
    expect(
      profileFormSchema.safeParse({ work_authorization: 'requires_sponsorship' }).success
    ).toBe(true);
    expect(profileFormSchema.safeParse({ work_authorization: 'citizen' }).success).toBe(false);
    expect(profileFormSchema.safeParse({ work_authorization_country: 'Canada' }).success).toBe(
      false
    );
  });

  it('accepts the availability fields and never sends work_preferences null', () => {
    expect(
      profileFormSchema.parse({ work_preferences: ['remote', 'hybrid'], timezone_label: 'CET' })
    ).toEqual({ work_preferences: ['remote', 'hybrid'], timezone_label: 'CET' });
    expect(profileFormSchema.parse({ timezone_label: null })).toEqual({ timezone_label: null });
    expect(profileFormSchema.safeParse({ work_preferences: null }).success).toBe(false);
    expect(profileFormSchema.safeParse({ work_preferences: ['anywhere'] }).success).toBe(false);
    expect(profileFormSchema.safeParse({ timezone_label: 'X'.repeat(17) }).success).toBe(false);
  });
});
