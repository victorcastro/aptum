import { describe, expect, it } from 'vitest';

import { LinkKind, type CVLink } from '@/lib/api/generated/models';
import { buildLinks, linkFormDefaults } from './links';

const linkedin: CVLink = {
  kind: LinkKind.linkedin,
  label: 'LinkedIn',
  url: 'https://www.linkedin.com/in/jane',
  visible: false
};
const medium: CVLink = {
  kind: LinkKind.other,
  label: 'Medium',
  url: 'https://medium.com/@jane',
  visible: true
};

describe('CV links', () => {
  it('reads the form values from the saved list, off when a link has no URL', () => {
    expect(linkFormDefaults([linkedin])).toEqual({
      portfolio_url: null,
      portfolio_visible: false,
      linkedin_url: linkedin.url,
      linkedin_visible: false,
      github_url: null,
      github_visible: false,
      other_links: []
    });
    expect(linkFormDefaults(undefined).linkedin_url).toBeNull();
  });

  it('builds the list in CV order, skips empty links and keeps the visibility flag', () => {
    const links = buildLinks({
      portfolio_url: 'https://jane.dev',
      linkedin_url: linkedin.url,
      linkedin_visible: false,
      github_url: null
    });
    expect(links.map((link) => [link.kind, link.visible])).toEqual([
      ['portfolio', true],
      ['linkedin', false]
    ]);
  });

  it('keeps links of another kind and clears any link when its URL is emptied', () => {
    const { other_links } = linkFormDefaults([linkedin, medium]);
    const links = buildLinks({ linkedin_url: null, other_links: [...other_links, { url: null }] });
    expect(links).toEqual([medium]);
  });
});
