export const CV_HEADER = 'X-Aptum-CV';
export const CV_NOT_FOUND_DETAIL = 'CV not found';
export const CURRENT_CV_PATH = '/cvs/current';
export const MAX_CVS = 5;

const CV_SCOPED = /^\/cvs\/current(?=[/?]|$)/;

export function isCvScoped(url: string): boolean {
  return CV_SCOPED.test(url);
}
