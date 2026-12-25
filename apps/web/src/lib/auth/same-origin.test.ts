import { describe, expect, it } from 'vitest';

import { isCrossSiteWrite, isSameOriginRequest } from './same-origin';

function request(method: string, headers: Record<string, string>) {
  return new Request('http://internal:3000/api/auth/session', { method, headers });
}

describe('same-origin checks', () => {
  it('trusts the browser Sec-Fetch-Site header', () => {
    expect(isSameOriginRequest(request('POST', { 'sec-fetch-site': 'same-origin' }))).toBe(true);
    expect(isSameOriginRequest(request('POST', { 'sec-fetch-site': 'cross-site' }))).toBe(false);
    expect(isSameOriginRequest(request('POST', { 'sec-fetch-site': 'same-site' }))).toBe(false);
  });

  it('falls back to Origin against the public host', () => {
    expect(
      isSameOriginRequest(
        request('POST', { origin: 'https://cv.example.com', 'x-forwarded-host': 'cv.example.com' })
      )
    ).toBe(true);
    expect(
      isSameOriginRequest(
        request('POST', { origin: 'https://evil.example', 'x-forwarded-host': 'cv.example.com' })
      )
    ).toBe(false);
    expect(isSameOriginRequest(request('POST', { origin: 'null', host: 'cv.example.com' }))).toBe(
      false
    );
  });

  it('accepts requests without browser origin headers', () => {
    expect(isSameOriginRequest(request('POST', {}))).toBe(true);
  });

  it('only flags cross-site writes', () => {
    expect(isCrossSiteWrite(request('GET', { 'sec-fetch-site': 'cross-site' }))).toBe(false);
    expect(isCrossSiteWrite(request('DELETE', { 'sec-fetch-site': 'cross-site' }))).toBe(true);
  });
});
