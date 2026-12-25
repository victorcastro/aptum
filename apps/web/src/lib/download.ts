export const FALLBACK_PDF_FILENAME = 'CV.pdf';

export const FALLBACK_DOCX_FILENAME = 'CV.docx';

export function pdfFilename(blob: Blob): string {
  return blob instanceof File && blob.name ? blob.name : FALLBACK_PDF_FILENAME;
}

export function docxFilename(blob: Blob): string {
  return blob instanceof File && blob.name ? blob.name : FALLBACK_DOCX_FILENAME;
}

export function downloadUrl(url: string, filename: string) {
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
}

export function downloadBlob(blob: Blob, filename = pdfFilename(blob)): string {
  const url = URL.createObjectURL(blob);
  downloadUrl(url, filename);
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return filename;
}
