import { screen, within } from '@testing-library/react';
import { vi } from 'vitest';

export const isDisabled = (element: HTMLElement) =>
  element.hasAttribute('disabled') ||
  element.getAttribute('aria-disabled') === 'true' ||
  element.hasAttribute('data-disabled');

export async function rowOf(text: string, selector?: string) {
  const cell = await screen.findByText(text, selector ? { selector } : undefined);
  const row = cell.closest('tr');
  if (!row) throw new Error(`No row for ${text}`);
  return within(row);
}

export function stubDownloads() {
  const downloads: Array<{ href: string; download: string }> = [];
  const filenames: string[] = [];
  const blobs: Blob[] = [];
  URL.createObjectURL = vi.fn((blob: Blob) => {
    blobs.push(blob);
    return `blob:test/${blobs.length}`;
  });
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(
    function (this: HTMLAnchorElement) {
      downloads.push({ href: this.href, download: this.download });
      filenames.push(this.download);
    }
  );
  return { downloads, filenames, blobs };
}
