import { vi } from 'vitest';

export const TEST_API_URL = 'http://api.test:8000';

export function stubServerEnv({ appUrl = 'https://cv.example.com' }: { appUrl?: string } = {}) {
  vi.stubEnv('API_URL', TEST_API_URL);
  vi.stubEnv('APP_URL', appUrl);
}
