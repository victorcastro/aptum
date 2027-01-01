import { LinkKind, type CVLink } from '@/lib/api/generated/models';

export const CV_LINK_KINDS = [LinkKind.portfolio, LinkKind.linkedin, LinkKind.github] as const;
export type CvLinkKind = (typeof CV_LINK_KINDS)[number];

export const LINK_LABELS: Record<CvLinkKind, string> = {
  portfolio: 'Portfolio',
  linkedin: 'LinkedIn',
  github: 'GitHub'
};

export interface OtherLinkValues {
  url?: string | null;
  label?: string | null;
  visible?: boolean;
}

export interface LinkFormValues {
  portfolio_url?: string | null;
  portfolio_visible?: boolean;
  linkedin_url?: string | null;
  linkedin_visible?: boolean;
  github_url?: string | null;
  github_visible?: boolean;
  other_links?: OtherLinkValues[];
}

export function findLink(links: CVLink[] | undefined, kind: LinkKind) {
  return links?.find((link) => link.kind === kind);
}

export const isVisible = (link: CVLink) => link.visible !== false;

export function linkFormDefaults(links: CVLink[] | undefined): Required<LinkFormValues> {
  const get = (kind: CvLinkKind) => findLink(links, kind);
  return {
    portfolio_url: get('portfolio')?.url ?? null,
    portfolio_visible: get('portfolio') ? isVisible(get('portfolio')!) : false,
    linkedin_url: get('linkedin')?.url ?? null,
    linkedin_visible: get('linkedin') ? isVisible(get('linkedin')!) : false,
    github_url: get('github')?.url ?? null,
    github_visible: get('github') ? isVisible(get('github')!) : false,
    other_links: (links ?? [])
      .filter((link) => link.kind === LinkKind.other)
      .map((link) => ({ url: link.url, label: link.label ?? null, visible: isVisible(link) }))
  };
}

export function buildLinks(values: LinkFormValues): CVLink[] {
  const main = CV_LINK_KINDS.flatMap((kind): CVLink[] => {
    const url = values[`${kind}_url`];
    if (!url) return [];
    return [{ kind, label: LINK_LABELS[kind], url, visible: values[`${kind}_visible`] ?? true }];
  });
  const others = (values.other_links ?? []).flatMap(({ url, label, visible }): CVLink[] =>
    url ? [{ kind: LinkKind.other, label: label ?? null, url, visible: visible ?? true }] : []
  );
  return [...main, ...others];
}

export function toCvUpdate<T extends LinkFormValues>(values: T) {
  const {
    portfolio_url,
    portfolio_visible,
    linkedin_url,
    linkedin_visible,
    github_url,
    github_visible,
    other_links,
    ...fields
  } = values;
  const links = buildLinks({
    portfolio_url,
    portfolio_visible,
    linkedin_url,
    linkedin_visible,
    github_url,
    github_visible,
    other_links
  });
  return { ...fields, links };
}
