import { appUrlSource } from '@/lib/server/runtime-config';

export function register() {
  if (process.env.NODE_ENV !== 'production' || appUrlSource() !== 'invalid') return;
  console.warn(
    '[config] APP_URL is not a valid address and is ignored. HTTP or HTTPS is taken from each ' +
      'request. Use a full address, for example https://cv.example.com, or leave it empty.'
  );
}
