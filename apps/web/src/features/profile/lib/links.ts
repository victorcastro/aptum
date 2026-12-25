import { LinkKind, type ProfileLink } from '@/lib/api/generated/models';

export const CV_LINK_KINDS = [LinkKind.portfolio, LinkKind.linkedin, LinkKind.github] as const;
export type CvLinkKind = (typeof CV_LINK_KINDS)[number];

export const LINK_LABELS: Record<CvLinkKind, string> = {
  portfolio: 'Portfolio',
  linkedin: 'LinkedIn',
  github: 'GitHub'
};

export interface LinkFormValues {
  portfolio_url?: string | null;
  portfolio_visible?: boolean;
  linkedin_url?: string | null;
  linkedin_visible?: boolean;
  github_url?: string | null;
  github_visible?: boolean;
}

export function findLink(links: ProfileLink[] | undefined, kind: LinkKind) {
  return links?.find((link) => link.kind === kind);
}

export const isVisible = (link: ProfileLink) => link.visible !== false;

export function linkFormDefaults(links: ProfileLink[] | undefined): Required<LinkFormValues> {
  const get = (kind: CvLinkKind) => findLink(links, kind);
  return {
    portfolio_url: get('portfolio')?.url ?? null,
    portfolio_visible: get('portfolio') ? isVisible(get('portfolio')!) : false,
    linkedin_url: get('linkedin')?.url ?? null,
    linkedin_visible: get('linkedin') ? isVisible(get('linkedin')!) : false,
    github_url: get('github')?.url ?? null,
    github_visible: get('github') ? isVisible(get('github')!) : false
  };
}

export function buildLinks(
  values: LinkFormValues,
  existing: ProfileLink[] | undefined
): ProfileLink[] {
  const edited = CV_LINK_KINDS.flatMap((kind): ProfileLink[] => {
    const url = values[`${kind}_url`];
    if (!url) return [];
    return [{ kind, label: LINK_LABELS[kind], url, visible: values[`${kind}_visible`] ?? true }];
  });
  const others = (existing ?? []).filter((link) => link.kind === LinkKind.other);
  return [...edited, ...others];
}

export function toProfileUpdate<T extends LinkFormValues>(
  values: T,
  existing: ProfileLink[] | undefined
) {
  const {
    portfolio_url,
    portfolio_visible,
    linkedin_url,
    linkedin_visible,
    github_url,
    github_visible,
    ...fields
  } = values;
  const links = buildLinks(
    {
      portfolio_url,
      portfolio_visible,
      linkedin_url,
      linkedin_visible,
      github_url,
      github_visible
    },
    existing
  );
  return { ...fields, links };
}
