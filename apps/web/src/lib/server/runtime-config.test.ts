import { describe, expect, it, vi } from 'vitest';

import { analyticsId, apiUrl, appUrlSource, isHttpsRequest } from './runtime-config';

const forwarded = (proto?: string) => ({
  headers: new Headers(proto === undefined ? {} : { 'x-forwarded-proto': proto })
});

describe('runtime configuration', () => {
  it('reads API_URL on every call and drops trailing slashes', () => {
    vi.stubEnv('API_URL', 'http://api:8000/');
    expect(apiUrl()).toBe('http://api:8000');
    vi.stubEnv('API_URL', 'http://other:9000');
    expect(apiUrl()).toBe('http://other:9000');
    vi.stubEnv('API_URL', '');
    expect(apiUrl()).toBe('http://127.0.0.1:3001');
  });

  it.each([
    ['https://cv.example.com', 'http', true],
    ['http://192.168.1.10:3000', 'https', false]
  ])('APP_URL %s wins over a request forwarded as %s', (value, proto, https) => {
    vi.stubEnv('APP_URL', value);
    expect(appUrlSource()).toBe('configured');
    expect(isHttpsRequest(forwarded(proto))).toBe(https);
  });

  it.each([
    ['', 'missing'],
    ['cv.example.com', 'invalid'],
    ['cv:3000', 'invalid']
  ])('follows each request when APP_URL is "%s" (%s)', (value, source) => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('APP_URL', value);
    expect(appUrlSource()).toBe(source);
    expect(isHttpsRequest(forwarded('https'))).toBe(true);
    expect(isHttpsRequest(forwarded('HTTPS, http'))).toBe(true);
    expect(isHttpsRequest(forwarded('http, https'))).toBe(false);
    expect(isHttpsRequest(forwarded('http'))).toBe(false);
    expect(isHttpsRequest(forwarded())).toBe(false);
  });

  it('turns analytics off without a valid measurement ID', () => {
    vi.stubEnv('GA_ID', '');
    expect(analyticsId()).toBe('');
    vi.stubEnv('GA_ID', "G-1');alert(1)//");
    expect(analyticsId()).toBe('');
    vi.stubEnv('GA_ID', 'G-TEST');
    expect(analyticsId()).toBe('G-TEST');
  });
});
