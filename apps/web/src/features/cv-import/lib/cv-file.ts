const MAX_CV_MEGABYTES = 10;
export const MAX_CV_BYTES = MAX_CV_MEGABYTES * 1024 * 1024;
export const CV_FILE_ACCEPT =
  '.pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export const CV_FILE_HINT = `PDF or Word (.docx), up to ${MAX_CV_MEGABYTES} MB`;

export function cvFileError(file: File): string | undefined {
  if (!/\.(pdf|docx)$/i.test(file.name)) {
    return 'This file cannot be read. Save your CV as PDF or Word (.docx) and try again.';
  }
  if (file.size === 0) return 'This file is empty.';
  if (file.size > MAX_CV_BYTES) return `This file is larger than ${MAX_CV_MEGABYTES} MB.`;
  return undefined;
}
