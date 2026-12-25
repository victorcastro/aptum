import * as z from 'zod';

import { MONTH_PATTERN } from '@/lib/month';

export const countryCodeSchema = z
  .string()
  .regex(/^[A-Z]{2}$/, 'Use a 2-letter country code, e.g. PE');

export const emailSchema = z.string().trim().pipe(z.email('Enter a valid email address'));

export const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[0-9 ]*$/, 'Use only numbers, spaces and an optional + at the start')
  .refine((value) => value === '' || /[0-9]/.test(value), 'Enter a valid phone number');

export const monthSchema = z.string().regex(MONTH_PATTERN, 'Pick a month');

export const requiredText = (message: string) => z.string().trim().min(1, message);

export function isChronological(start: string | null | undefined, end: string | null | undefined) {
  return !start || !end || end >= start;
}

export const httpUrlSchema = z
  .string()
  .trim()
  .max(500, 'Use at most 500 characters')
  .refine((value) => {
    try {
      return ['http:', 'https:'].includes(new URL(value).protocol);
    } catch {
      return false;
    }
  }, 'Enter a URL starting with http:// or https://');

export function isUrlOnHost(url: string, domain: string): boolean {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase().replace(/\.$/, '');
  } catch {
    return false;
  }
  return host === domain || host.endsWith(`.${domain}`);
}

export function hostUrlSchema(domain: string, message: string) {
  return httpUrlSchema.refine(
    (value) => !URL.canParse(value) || isUrlOnHost(value, domain),
    message
  );
}

export function changedFields<TValues extends object>(
  values: TValues,
  initial: { [TKey in keyof TValues]?: unknown }
): Partial<TValues> {
  const changed: Partial<TValues> = {};
  for (const key of Object.keys(values) as Array<keyof TValues>) {
    if (JSON.stringify(values[key] ?? null) !== JSON.stringify(initial[key] ?? null)) {
      changed[key] = values[key];
    }
  }
  return changed;
}
