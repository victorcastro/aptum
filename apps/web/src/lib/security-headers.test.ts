import { describe, expect, it } from 'vitest';

import { contentSecurityPolicy } from './security-headers';

function directives(options: Partial<Parameters<typeof contentSecurityPolicy>[0]> = {}) {
  const policy = contentSecurityPolicy({ isDev: false, https: true, analytics: false, ...options });
  return new Map(
    policy.split('; ').map((entry) => {
      const [name, ...sources] = entry.split(' ');
      return [name, sources] as const;
    })
  );
}

describe('content security policy', () => {
  it('lets the Export CV preview show a blob: PDF in an <object>', () => {
    expect(directives().get('object-src')).toEqual(["'self'", 'blob:']);
    expect(directives().get('frame-src')).toEqual(["'self'", 'blob:']);
  });

  it('never lets the app be framed and keeps eval out of production', () => {
    expect(directives().get('frame-ancestors')).toEqual(["'none'"]);
    expect(directives().get('script-src')).not.toContain("'unsafe-eval'");
  });

  it('upgrades insecure requests only when the app is served over https', () => {
    expect(directives({ https: true }).has('upgrade-insecure-requests')).toBe(true);
    expect(directives({ https: false }).has('upgrade-insecure-requests')).toBe(false);
  });

  it('only allows Google hosts when analytics is on', () => {
    const off = contentSecurityPolicy({ isDev: false, https: true, analytics: false });
    expect(off).not.toContain('google');
    expect(directives({ analytics: true }).get('script-src')).toContain(
      'https://www.googletagmanager.com'
    );
  });

  it('allows eval and websockets only in development', () => {
    const dev = directives({ isDev: true, https: false });
    expect(dev.get('script-src')).toContain("'unsafe-eval'");
    expect(dev.get('connect-src')).toContain('ws:');
  });
});
