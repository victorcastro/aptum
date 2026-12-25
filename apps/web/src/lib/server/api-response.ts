import { NextResponse } from 'next/server';

export const NO_STORE = { 'Cache-Control': 'no-store' };

export function detailResponse(status: number, detail: string, headers?: HeadersInit) {
  return NextResponse.json({ detail }, { status, headers: { ...NO_STORE, ...headers } });
}

export function retryAfterHeader(response: Response): Record<string, string> {
  const value = response.headers.get('retry-after');
  return value ? { 'Retry-After': value } : {};
}
