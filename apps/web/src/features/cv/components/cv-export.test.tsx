import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { CVTemplateOut } from '@/lib/api/generated/models';
import { json, renderWithQuery, stubFetch } from '@/test/utils';
import { CvExport } from './cv-export';

const formatStore = vi.hoisted(() => ({
  value: null as string | null,
  listeners: new Set<() => void>()
}));

vi.mock('next/navigation', async () => {
  const React = await import('react');
  return {
    useSearchParams: () => {
      const value = React.useSyncExternalStore(
        (listener) => {
          formatStore.listeners.add(listener);
          return () => formatStore.listeners.delete(listener);
        },
        () => formatStore.value,
        () => formatStore.value
      );
      return new URLSearchParams(value ? `format=${value}` : '');
    }
  };
});

const templates: CVTemplateOut[] = [
  { id: 'basic', name: 'Basic', description: 'One column.', selected: true },
  { id: 'software-engineer', name: 'Software engineer', description: 'Tech.', selected: false }
];

const withDefault = (id: string) =>
  templates.map((template) => ({ ...template, selected: template.id === id }));

const pdf = (filename: string) =>
  new Response(new Blob(['%PDF-1.7 synthetic'], { type: 'application/pdf' }), {
    headers: {
      'content-type': 'application/pdf',
      'content-disposition': `attachment; filename="${filename}"`
    }
  });

const openTab = async (name: string) => {
  await act(async () => {
    formatStore.value = name.toLowerCase();
    formatStore.listeners.forEach((listener) => listener());
  });
};
const radio = (name: RegExp) => screen.getByRole('radio', { name });
const requested = (fetchMock: ReturnType<typeof stubFetch>) =>
  fetchMock.mock.calls.map(([url, init]) => `${init?.method ?? 'GET'} ${String(url)}`);

describe('CvExport', () => {
  let downloads: string[];

  beforeEach(() => {
    formatStore.value = null;
    downloads = [];
    URL.createObjectURL = vi.fn(() => 'blob:test/1');
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(
      function (this: HTMLAnchorElement) {
        downloads.push(this.download);
      }
    );
  });

  it('lists Basic first and marks the default one', async () => {
    stubFetch({ 'GET /api/proxy/cv/templates': () => json(templates) });
    renderWithQuery(<CvExport />);

    const options = await screen.findAllByRole('radio');
    expect(options[0].getAttribute('aria-labelledby')).toBe(
      radio(/^Basic/).getAttribute('aria-labelledby')
    );
    expect(radio(/^Basic/).getAttribute('aria-checked')).toBe('true');
    expect(radio(/Software engineer/).getAttribute('aria-checked')).toBe('false');
    expect(screen.getAllByText('Default')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /as default/ })).toBeNull();
  });

  it('selects the template the API marks as default', async () => {
    stubFetch({ 'GET /api/proxy/cv/templates': () => json(withDefault('software-engineer')) });
    renderWithQuery(<CvExport />);

    await screen.findAllByRole('radio');
    expect(radio(/Software engineer/).getAttribute('aria-checked')).toBe('true');
    expect(radio(/^Basic/).getAttribute('aria-checked')).toBe('false');
  });

  it('downloads the selected template with an explicit ?template=', async () => {
    const fetchMock = stubFetch({
      'GET /api/proxy/cv/templates': () => json(templates),
      'GET /api/proxy/cv/export?template=basic': () => pdf('Jane_Example_CV.pdf')
    });
    renderWithQuery(<CvExport />);

    await userEvent.click(await screen.findByRole('button', { name: /Download PDF/ }));

    await waitFor(() => expect(downloads).toEqual(['Jane_Example_CV.pdf']));
    expect(requested(fetchMock)).toContain('GET /api/proxy/cv/export?template=basic');
  });

  it('downloads an editable Word file with ?format=docx, whatever template is picked', async () => {
    const fetchMock = stubFetch({
      'GET /api/proxy/cv/templates': () => json(templates),
      'GET /api/proxy/cv/export?format=docx': () =>
        new Response(new Blob(['PK synthetic']), {
          headers: {
            'content-type':
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'content-disposition': 'attachment; filename="Jane_Example_CV.docx"'
          }
        })
    });
    renderWithQuery(<CvExport />);

    await userEvent.click(await screen.findByText('Software engineer'));
    await openTab('Word');
    await userEvent.click(screen.getByRole('button', { name: /Download Word/ }));

    await waitFor(() => expect(downloads).toEqual(['Jane_Example_CV.docx']));
    expect(requested(fetchMock)).toContain('GET /api/proxy/cv/export?format=docx');
  });

  it('shows an error toast when the Word file cannot be generated', async () => {
    const toastError = vi.spyOn(toast, 'error');
    stubFetch({
      'GET /api/proxy/cv/templates': () => json(templates),
      'GET /api/proxy/cv/export?format=docx': () => json({ detail: 'boom' }, 500)
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    renderWithQuery(<CvExport />);

    await screen.findAllByRole('radio');
    await openTab('Word');
    await userEvent.click(screen.getByRole('button', { name: /Download Word/ }));

    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith('Could not generate the Word file')
    );
  });

  describe('Markdown', () => {
    const markdown = { filename: 'CV-2026.10-Ana.md', content: '# Ana\n\n- one' };

    it('shows the API content without sending a template', async () => {
      const fetchMock = stubFetch({
        'GET /api/proxy/cv/templates': () => json(templates),
        'GET /api/proxy/cv/export?template=basic': () => pdf('CV.pdf'),
        'GET /api/proxy/cv/export/markdown': () => json(markdown)
      });
      renderWithQuery(<CvExport />);

      await screen.findAllByRole('radio');
      await openTab('Markdown');

      const editor = (await screen.findByLabelText('Markdown editor')) as HTMLTextAreaElement;
      expect(editor.value).toBe(markdown.content);
      expect(
        (await screen.findByLabelText('Markdown preview')).querySelector('h1')?.textContent
      ).toBe('Ana');
      expect(requested(fetchMock)).toContain('GET /api/proxy/cv/export/markdown');
    });

    it('copies the content and confirms it', async () => {
      const writeText = vi.fn(async () => {});
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
      stubFetch({
        'GET /api/proxy/cv/templates': () => json(templates),
        'GET /api/proxy/cv/export?template=basic': () => pdf('CV.pdf'),
        'GET /api/proxy/cv/export/markdown': () => json(markdown)
      });
      renderWithQuery(<CvExport />);

      await screen.findAllByRole('radio');
      await openTab('Markdown');
      await userEvent.click(await screen.findByRole('button', { name: 'Copy' }));

      expect(writeText).toHaveBeenCalledWith(markdown.content);
      expect(await screen.findByRole('button', { name: 'Copied' })).toBeTruthy();
    });

    it('downloads the content with the API filename', async () => {
      stubFetch({
        'GET /api/proxy/cv/templates': () => json(templates),
        'GET /api/proxy/cv/export?template=basic': () => pdf('CV.pdf'),
        'GET /api/proxy/cv/export/markdown': () => json(markdown)
      });
      renderWithQuery(<CvExport />);

      await screen.findAllByRole('radio');
      await openTab('Markdown');
      await userEvent.click(await screen.findByRole('button', { name: /Download \.md/ }));

      expect(downloads).toContain(markdown.filename);
    });

    it('edits locally, downloads the edit and restores the original', async () => {
      const writeText = vi.fn(async () => {});
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
      stubFetch({
        'GET /api/proxy/cv/templates': () => json(templates),
        'GET /api/proxy/cv/export?template=basic': () => pdf('CV.pdf'),
        'GET /api/proxy/cv/export/markdown': () => json(markdown)
      });
      renderWithQuery(<CvExport />);

      await screen.findAllByRole('radio');
      await openTab('Markdown');
      const editor = (await screen.findByLabelText('Markdown editor')) as HTMLTextAreaElement;
      expect(screen.queryByRole('button', { name: 'Restore' })).toBeNull();

      await userEvent.type(editor, '!');
      expect(editor.value).toBe(`${markdown.content}!`);
      const restore = screen.getByRole('button', { name: 'Restore' });
      await userEvent.click(screen.getByRole('button', { name: 'Copy' }));
      expect(writeText).toHaveBeenCalledWith(`${markdown.content}!`);

      await userEvent.click(restore);
      expect(editor.value).toBe(markdown.content);
      expect(screen.queryByRole('button', { name: 'Restore' })).toBeNull();
    });

    it('shows an error toast when the Markdown cannot be generated', async () => {
      const toastError = vi.spyOn(toast, 'error');
      stubFetch({
        'GET /api/proxy/cv/templates': () => json(templates),
        'GET /api/proxy/cv/export?template=basic': () => pdf('CV.pdf'),
        'GET /api/proxy/cv/export/markdown': () => json({ detail: 'boom' }, 500)
      });
      vi.spyOn(console, 'error').mockImplementation(() => {});
      renderWithQuery(<CvExport />);

      await screen.findAllByRole('radio');
      await openTab('Markdown');

      await waitFor(() =>
        expect(toastError).toHaveBeenCalledWith('Could not generate the Markdown')
      );
    });
  });

  it('shows the templates only in the PDF tab', async () => {
    stubFetch({
      'GET /api/proxy/cv/templates': () => json(templates),
      'GET /api/proxy/cv/export?template=basic': () => pdf('CV.pdf'),
      'GET /api/proxy/cv/export?format=docx': () => pdf('CV.docx'),
      'GET /api/proxy/cv/export/markdown': () => json({ filename: 'CV.md', content: '# Ana' })
    });
    renderWithQuery(<CvExport />);

    expect((await screen.findAllByRole('radio')).length).toBe(2);
    expect(screen.getByRole('button', { name: /Download PDF/ })).toBeTruthy();

    await openTab('Word');
    await waitFor(() => expect(screen.queryAllByRole('radio')).toHaveLength(0));
    expect(screen.queryByRole('button', { name: /Download PDF/ })).toBeNull();
    expect(screen.getByRole('button', { name: /Download Word/ })).toBeTruthy();

    await openTab('Markdown');
    await screen.findByLabelText('Markdown preview');

    await openTab('PDF');
    expect((await screen.findAllByRole('radio')).length).toBe(2);
  });

  it('sets the picked template as the default with PATCH /cv/settings', async () => {
    let defaultId = 'basic';
    const fetchMock = stubFetch({
      'GET /api/proxy/cv/templates': () => json(withDefault(defaultId)),
      'PATCH /api/proxy/cv/settings': (init) => {
        defaultId = JSON.parse(String(init?.body)).template_id;
        return json({ template_id: defaultId });
      }
    });
    const toastSuccess = vi.spyOn(toast, 'success');
    renderWithQuery(<CvExport />);

    await userEvent.click(await screen.findByText('Software engineer'));
    await userEvent.click(screen.getByRole('button', { name: 'Set Software engineer as default' }));

    await waitFor(() =>
      expect(toastSuccess).toHaveBeenCalledWith('Software engineer is now your default template')
    );
    const patch = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH');
    expect(JSON.parse(String(patch?.[1]?.body))).toEqual({ template_id: 'software-engineer' });
    await waitFor(() => expect(screen.queryByRole('button', { name: /as default/ })).toBeNull());
    expect(screen.getAllByText('Default')).toHaveLength(1);
    expect(radio(/Software engineer/).getAttribute('aria-checked')).toBe('true');
  });

  it('can set Basic as the default again', async () => {
    let defaultId = 'software-engineer';
    const fetchMock = stubFetch({
      'GET /api/proxy/cv/templates': () => json(withDefault(defaultId)),
      'PATCH /api/proxy/cv/settings': (init) => {
        defaultId = JSON.parse(String(init?.body)).template_id;
        return json({ template_id: defaultId });
      }
    });
    renderWithQuery(<CvExport />);

    await userEvent.click(await screen.findByText(/^Basic/));
    await userEvent.click(screen.getByRole('button', { name: 'Set Basic as default' }));

    await waitFor(() => {
      const patch = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH');
      expect(JSON.parse(String(patch?.[1]?.body))).toEqual({ template_id: 'basic' });
    });
  });

  it('generates the preview with the default template when the page opens', async () => {
    const fetchMock = stubFetch({
      'GET /api/proxy/cv/templates': () => json(withDefault('software-engineer')),
      'GET /api/proxy/cv/export?template=software-engineer': () => pdf('se.pdf')
    });
    renderWithQuery(<CvExport />);

    await waitFor(() => expect(screen.getByLabelText('CV preview')).toBeTruthy());
    expect(screen.queryByRole('button', { name: /Generate preview/ })).toBeNull();
    expect(requested(fetchMock).filter((request) => request.includes('/cv/export'))).toEqual([
      'GET /api/proxy/cv/export?template=software-engineer'
    ]);
  });

  it('regenerates the preview when another template is picked', async () => {
    const fetchMock = stubFetch({
      'GET /api/proxy/cv/templates': () => json(templates),
      'GET /api/proxy/cv/export?template=basic': () => pdf('basic.pdf'),
      'GET /api/proxy/cv/export?template=software-engineer': () => pdf('se.pdf')
    });
    renderWithQuery(<CvExport />);

    await waitFor(() => expect(screen.getByLabelText('CV preview')).toBeTruthy());
    await userEvent.click(screen.getByText('Software engineer'));

    await waitFor(() =>
      expect(requested(fetchMock)).toContain('GET /api/proxy/cv/export?template=software-engineer')
    );
  });

  it('still downloads the Basic CV when the template list fails to load', async () => {
    const fetchMock = stubFetch({
      'GET /api/proxy/cv/templates': () => json({ detail: 'boom' }, 500),
      'GET /api/proxy/cv/export?template=basic': () => pdf('Jane_Example_CV.pdf')
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    renderWithQuery(<CvExport />);

    expect(await screen.findByText('Could not load the other templates')).toBeTruthy();
    expect(radio(/^Basic/).getAttribute('aria-checked')).toBe('true');
    expect(screen.queryByRole('button', { name: /as default/ })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /Download PDF/ }));

    await waitFor(() => expect(downloads).toEqual(['Jane_Example_CV.pdf']));
    expect(requested(fetchMock)).toContain('GET /api/proxy/cv/export?template=basic');
  });

  it('shows a 404 as a normal error, keeps the Basic option and offers a retry', async () => {
    const toastError = vi.spyOn(toast, 'error');
    stubFetch({
      'GET /api/proxy/cv/templates': () => json(withDefault('software-engineer')),
      'GET /api/proxy/cv/export?template=software-engineer': () =>
        json({ detail: "Template 'software-engineer' not found" }, 404)
    });
    renderWithQuery(<CvExport />);

    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith("Template 'software-engineer' not found")
    );
    expect(screen.getByText('Basic')).toBeTruthy();
    expect(await screen.findByRole('button', { name: /Generate preview/ })).toBeTruthy();
  });
});
