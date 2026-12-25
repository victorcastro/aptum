export const PROFILE_HEADER = 'X-Aptum-Profile';
export const PROFILE_NOT_FOUND_DETAIL = 'Profile not found';
export const CURRENT_PROFILE_PATH = '/profile/me';
export const MAX_PROFILES = 5;

const PROFILE_SCOPED = /^\/(profile\/me|cv|matching)(?=[/?]|$)/;

export function isProfileScoped(url: string): boolean {
  return PROFILE_SCOPED.test(url);
}
