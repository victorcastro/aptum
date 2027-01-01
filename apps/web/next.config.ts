import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { NextConfig } from 'next';

import { API_CONTENT_SECURITY_POLICY, STATIC_SECURITY_HEADERS } from './src/lib/security-headers';

const publicVersion = readFileSync(join(process.cwd(), '../../VERSION'), 'utf8').trim();
const { version: webVersion } = JSON.parse(
  readFileSync(join(process.cwd(), 'package.json'), 'utf8')
) as { version: string };

const nextConfig: NextConfig = {
  agentRules: false,
  images: { unoptimized: true },
  env: {
    NEXT_PUBLIC_APP_VERSION: publicVersion,
    NEXT_PUBLIC_WEB_VERSION: webVersion
  },
  output: process.env.BUILD_STANDALONE === 'true' ? 'standalone' : undefined,
  compiler: {
    removeConsole:
      process.env.NODE_ENV === 'production' ? { exclude: ['error', 'warn'] } : undefined
  },
  async redirects() {
    return [
      { source: '/dashboard/profiles', destination: '/dashboard/cvs', permanent: true },
      { source: '/dashboard/settings', destination: '/dashboard/ai-assistant', permanent: true }
    ];
  },
  async headers() {
    return [
      { source: '/(.*)', headers: STATIC_SECURITY_HEADERS },
      {
        source: '/api/(.*)',
        headers: [{ key: 'Content-Security-Policy', value: API_CONTENT_SECURITY_POLICY }]
      }
    ];
  }
};

export default nextConfig;
