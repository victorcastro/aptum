import { HOME_PATH } from '@/lib/auth/constants';

const CV_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function parseCvId(raw: string | null | undefined): string | null {
  return raw && CV_ID.test(raw) ? raw.toLowerCase() : null;
}

export function cvPath(id: string): string {
  return `${HOME_PATH}/${id}`;
}

export function cvExportPath(id: string): string {
  return `${cvPath(id)}/export`;
}

export function cvIdFromPath(pathname: string): string | null {
  if (!pathname.startsWith(`${HOME_PATH}/`)) return null;
  return parseCvId(pathname.slice(HOME_PATH.length + 1).split('/')[0]);
}
