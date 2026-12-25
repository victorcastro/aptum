type PolicyOptions = { isDev: boolean; https: boolean; analytics: boolean };

export const STATIC_SECURITY_HEADERS = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' }
];

export const API_CONTENT_SECURITY_POLICY = "default-src 'none'; frame-ancestors 'none'";

function directive(name: string, sources: (string | false)[]): string {
  return [name, ...sources.filter(Boolean)].join(' ');
}

export function contentSecurityPolicy({ isDev, https, analytics }: PolicyOptions): string {
  return [
    "default-src 'self'",
    directive('script-src', [
      "'self'",
      "'unsafe-inline'",
      isDev && "'unsafe-eval'",
      analytics && 'https://www.googletagmanager.com'
    ]),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data: https:",
    "font-src 'self' data:",
    directive('connect-src', [
      "'self'",
      analytics && 'https://*.google-analytics.com',
      analytics && 'https://*.analytics.google.com',
      analytics && 'https://www.googletagmanager.com',
      isDev && 'ws:'
    ]),
    "frame-src 'self' blob:",
    "worker-src 'self' blob:",
    "object-src 'self' blob:",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    https && 'upgrade-insecure-requests'
  ]
    .filter(Boolean)
    .join('; ');
}
