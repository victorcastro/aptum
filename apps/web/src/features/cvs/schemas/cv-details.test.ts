import { describe, expect, it } from 'vitest';

import { githubUrlSchema, linkedinUrlSchema, cvDetailsSchema } from './cv-details';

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

describe('CV details form', () => {
  it('accepts any http(s) portfolio URL up to 500 characters', () => {
    expect(cvDetailsSchema.safeParse({ portfolio_url: 'https://jane.example.dev' }).success).toBe(
      true
    );
    const long = `https://example.dev/${'a'.repeat(481)}`;
    expect(long.length).toBe(501);
    expect(cvDetailsSchema.safeParse({ portfolio_url: long }).success).toBe(false);
  });

  it('sends null to clear the optional fields', () => {
    const result = cvDetailsSchema.parse({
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
      cvDetailsSchema.parse({ work_preferences: ['remote', 'relocation'] }).work_preferences
    ).toEqual(['remote', 'relocation']);
    expect(cvDetailsSchema.safeParse({ work_preferences: ['moon'] }).success).toBe(false);
  });

  it('validates the enums and the authorization country', () => {
    expect(cvDetailsSchema.safeParse({ work_authorization: 'requires_sponsorship' }).success).toBe(
      true
    );
    expect(cvDetailsSchema.safeParse({ work_authorization: 'citizen' }).success).toBe(false);
    expect(cvDetailsSchema.safeParse({ work_authorization_country: 'Canada' }).success).toBe(false);
  });

  it('accepts the availability fields and never sends work_preferences null', () => {
    expect(
      cvDetailsSchema.parse({ work_preferences: ['remote', 'hybrid'], timezone_label: 'CET' })
    ).toEqual({ work_preferences: ['remote', 'hybrid'], timezone_label: 'CET' });
    expect(cvDetailsSchema.parse({ timezone_label: null })).toEqual({ timezone_label: null });
    expect(cvDetailsSchema.safeParse({ work_preferences: null }).success).toBe(false);
    expect(cvDetailsSchema.safeParse({ work_preferences: ['anywhere'] }).success).toBe(false);
    expect(cvDetailsSchema.safeParse({ timezone_label: 'X'.repeat(17) }).success).toBe(false);
  });
});
