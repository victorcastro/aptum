export const SETUP_REQUIRED_DETAIL = 'Setup required';
export const DATABASE_UNAVAILABLE_DETAIL = 'Database unavailable';

export function detailOf(body: unknown): string | null {
  return typeof body === 'object' &&
    body !== null &&
    'detail' in body &&
    typeof body.detail === 'string'
    ? body.detail
    : null;
}
