export function waitTime(seconds: number | null | undefined): string {
  if (!seconds || seconds <= 0) return 'a moment';
  if (seconds < 60) return seconds === 1 ? '1 second' : `${Math.ceil(seconds)} seconds`;
  const minutes = Math.ceil(seconds / 60);
  return minutes === 1 ? '1 minute' : `${minutes} minutes`;
}

export function parseRetryAfter(value: string | null): number | null {
  const seconds = Number(value);
  return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}

export function tooManyAttempts(seconds: number | null): string {
  return `Too many attempts. Wait ${waitTime(seconds)} and try again.`;
}
