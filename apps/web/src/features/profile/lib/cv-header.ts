import { LinkKind, type ProfileLink, type ProfileRead } from '@/lib/api/generated/models';

export const SEPARATOR = ' | ';

type AvailabilityFields = Pick<
  ProfileRead,
  | 'based_in'
  | 'timezone_label'
  | 'work_preferences'
  | 'work_authorization'
  | 'work_authorization_country'
  | 'available_immediately'
>;

type CountryName = (code: string | null | undefined) => string;

export interface HeaderLink {
  kind: ProfileLink['kind'];
  label: string;
  href: string;
}

const LINK_KIND_ORDER: readonly string[] = [
  LinkKind.linkedin,
  LinkKind.github,
  LinkKind.portfolio,
  LinkKind.other
];

export function joinParts(parts: ReadonlyArray<string | null | undefined>): string | null {
  return parts.filter(Boolean).join(SEPARATOR) || null;
}

export function basedInLabel(country: string | null | undefined): string | null {
  return country ? `Based in ${country}` : null;
}

export function locationWithTimezone(
  location: string | null | undefined,
  timezoneLabel: string | null | undefined
): string | null {
  if (!location) return null;
  return timezoneLabel ? `${location} (${timezoneLabel})` : location;
}

export function workPreferencePhrase(
  preferences: ReadonlyArray<string> | null | undefined
): string | null {
  const modes = new Set(preferences ?? []);
  const options = ['remote', 'hybrid', 'relocation'].filter((option) => modes.has(option));
  if (options.length === 0) return null;
  if (options.length === 1) return `Open to ${options[0]}`;
  return `Open to ${options.slice(0, -1).join(', ')} or ${options.at(-1)}`;
}

export function authorizationPhrase(
  status: string | null | undefined,
  country: string | null | undefined
): string | null {
  if (status !== 'authorized') return null;
  return country ? `Authorized to work in ${country}` : 'Authorized to work';
}

export function availabilityTags(
  fields: Partial<AvailabilityFields>,
  countryName: CountryName
): string[] {
  return [
    fields.available_immediately ? 'Available immediately' : null,
    workPreferencePhrase(fields.work_preferences),
    authorizationPhrase(fields.work_authorization, countryName(fields.work_authorization_country))
  ].filter((tag): tag is string => Boolean(tag));
}

export function locationWithTimezoneLabel(
  fields: Partial<AvailabilityFields>,
  countryName: CountryName
): string | null {
  return locationWithTimezone(basedInLabel(countryName(fields.based_in)), fields.timezone_label);
}

export function availabilityLine(
  fields: Partial<AvailabilityFields>,
  countryName: CountryName
): string | null {
  return joinParts([
    locationWithTimezoneLabel(fields, countryName),
    ...availabilityTags(fields, countryName)
  ]);
}

const URL_PARTS = /^(?:([a-z][a-z0-9+.-]*):)?(?:\/\/([^/?#]*))?([^?#]*)(?:\?([^#]*))?(?:#(.*))?$/i;

export function normalizeLinkHref(url: string): string {
  const trimmed = url.trim();
  if (URL_PARTS.exec(trimmed)?.[1]) return trimmed;
  return `https://${trimmed.replace(/^\/+/, '')}`;
}

export function formatLinkDisplay(url: string): string {
  const [, , netloc = '', path = '', query, fragment] =
    URL_PARTS.exec(normalizeLinkHref(url)) ?? [];
  let text = netloc.replace(/^www\./, '') + path.replace(/\/+$/, '');
  if (query) text += `?${query}`;
  if (fragment) text += `#${fragment}`;
  return text;
}

function kindRank(kind: string | null | undefined): number {
  const index = LINK_KIND_ORDER.indexOf(kind ?? '');
  return index === -1 ? LINK_KIND_ORDER.length : index;
}

export function headerLinks(links: ReadonlyArray<ProfileLink> | null | undefined): HeaderLink[] {
  const seen = new Set<string>();
  return (links ?? [])
    .filter((link) => link.visible !== false && link.url)
    .map((link, index) => ({ link, index }))
    .toSorted((a, b) => kindRank(a.link.kind) - kindRank(b.link.kind) || a.index - b.index)
    .flatMap(({ link }) => {
      const href = normalizeLinkHref(link.url);
      if (seen.has(href)) return [];
      seen.add(href);
      return [{ kind: link.kind, label: formatLinkDisplay(href), href }];
    });
}
