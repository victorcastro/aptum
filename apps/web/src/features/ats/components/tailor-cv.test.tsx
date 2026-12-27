import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { existsSync } from 'node:fs';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { stubDownloads } from '@/test/dom';
import { json, stubFetch } from '@/test/http';
import { renderWithQuery } from '@/test/render';
import { reportFixture } from '../test/report-fixture';
import { TailorCv, jobDescriptionLength } from './tailor-cv';

const REPORT = 'POST /api/proxy/cvs/current/export/ats/report';
const EXPORT = 'POST /api/proxy/cvs/current/export/ats';

function pdfResponse(filename: string) {
  return new Response(new Blob(['%PDF-1.7 synthetic'], { type: 'application/pdf' }), {
    status: 200,
    headers: {
      'content-type': 'application/pdf',
      'content-disposition': `attachment; filename="${filename}"`
    }
  });
}

const typeOffer = (text: string) =>
  fireEvent.change(screen.getByLabelText('Job description'), { target: { value: text } });

describe('TailorCv', () => {
  let downloads: ReturnType<typeof stubDownloads>['downloads'];
  let blobs: Blob[];

  beforeEach(() => {
    ({ downloads, blobs } = stubDownloads());
  });

  it('downloads the PDF with a POST, as a blob, named from Content-Disposition', async () => {
    const fetchMock = stubFetch({ [EXPORT]: () => pdfResponse('Jane_Example_CV.pdf') });
    renderWithQuery(<TailorCv />);

    typeOffer('  Senior Python engineer with Kubernetes.  ');
    await userEvent.click(screen.getByRole('button', { name: /Download ATS PDF/ }));

    await waitFor(() => expect(downloads).toHaveLength(1));
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/proxy/cvs/current/export/ats');
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toEqual({
      job_description: 'Senior Python engineer with Kubernetes.'
    });
    expect(blobs[0].type).toBe('application/pdf');
    expect(downloads[0]).toEqual({ href: 'blob:test/1', download: 'Jane_Example_CV.pdf' });
  });

  it('works without an offer: the body carries null', async () => {
    const fetchMock = stubFetch({ [REPORT]: () => json(reportFixture) });
    renderWithQuery(<TailorCv />);

    await userEvent.click(screen.getByRole('button', { name: /Analyze/ }));

    expect(
      await screen.findByText('Keyword coverage', { selector: '[data-slot=card-title]' })
    ).toBeTruthy();
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ job_description: null });
  });

  it('shows the report and flags it once the text changes', async () => {
    stubFetch({ [REPORT]: () => json(reportFixture) });
    renderWithQuery(<TailorCv />);

    expect(screen.getByText('No analysis yet')).toBeTruthy();
    typeOffer('Python and Go');
    await userEvent.click(screen.getByRole('button', { name: /Analyze/ }));
    expect(await screen.findByText('50%')).toBeTruthy();

    typeOffer('Python, Go and Terraform');
    expect(screen.getByText(/The job description changed/)).toBeTruthy();
  });

  it('shows a 404 from /cvs/current/export/ats/report as a normal error and keeps the screen', async () => {
    stubFetch({ [REPORT]: () => json({ detail: 'CV not available' }, 404) });
    renderWithQuery(<TailorCv />);

    await userEvent.click(screen.getByRole('button', { name: /Analyze/ }));

    expect(await screen.findByText('Could not analyze your CV')).toBeTruthy();
    expect(screen.getByText('CV not available')).toBeTruthy();
    expect(screen.getByLabelText('Job description')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Try again/ })).toBeTruthy();
  });

  it('shows a 404 from /cvs/current/export/ats as a normal error and downloads nothing', async () => {
    const toastError = vi.spyOn(toast, 'error');
    stubFetch({ [EXPORT]: () => json({ detail: 'CV not available' }, 404) });
    renderWithQuery(<TailorCv />);

    await userEvent.click(screen.getByRole('button', { name: /Download ATS PDF/ }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith('CV not available'));
    expect(downloads).toHaveLength(0);
    expect(screen.getByRole('button', { name: /Download ATS PDF/ })).toBeTruthy();
  });

  it('shows FastAPI 422 errors next to the field', async () => {
    stubFetch({
      [REPORT]: () =>
        json(
          {
            detail: [
              {
                loc: ['body', 'job_description'],
                msg: 'String should have at most 30000 characters',
                type: 'string_too_long'
              }
            ]
          },
          422
        )
    });
    renderWithQuery(<TailorCv />);

    typeOffer('Python');
    await userEvent.click(screen.getByRole('button', { name: /Analyze/ }));

    expect(await screen.findByText('String should have at most 30000 characters')).toBeTruthy();
    expect(screen.queryByText('Could not analyze your CV')).toBeNull();
  });

  it('clears a 422 field error once the text is edited, and after another action', async () => {
    stubFetch({
      [REPORT]: () =>
        json(
          {
            detail: [
              { loc: ['body', 'job_description'], msg: 'Invalid offer', type: 'value_error' }
            ]
          },
          422
        ),
      [EXPORT]: () => pdfResponse('CV.pdf')
    });
    renderWithQuery(<TailorCv />);

    typeOffer('Python');
    await userEvent.click(screen.getByRole('button', { name: /Analyze/ }));
    expect(await screen.findByText('Invalid offer')).toBeTruthy();
    typeOffer('Python and Go');
    expect(screen.queryByText('Invalid offer')).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: /Analyze/ }));
    expect(await screen.findByText('Invalid offer')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: /Download ATS PDF/ }));
    await waitFor(() => expect(downloads).toHaveLength(1));
    expect(screen.queryByText('Invalid offer')).toBeNull();
  });

  it('shows only the error of the last action', async () => {
    stubFetch({
      [REPORT]: () => json({ detail: 'CV not available' }, 404),
      [EXPORT]: () =>
        json({ detail: [{ loc: ['body', 'job_description'], msg: 'Too long', type: 'x' }] }, 422)
    });
    renderWithQuery(<TailorCv />);

    await userEvent.click(screen.getByRole('button', { name: /Analyze/ }));
    expect(await screen.findByText('Could not analyze your CV')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: /Download ATS PDF/ }));

    expect(await screen.findByText('Too long')).toBeTruthy();
    expect(screen.queryByText('Could not analyze your CV')).toBeNull();
  });

  it('counts characters like the API: trimmed, one per code point', () => {
    expect(jobDescriptionLength('  Python  ')).toBe(6);
    expect(jobDescriptionLength('🚀🚀')).toBe(2);
  });

  it('accepts 30,000 characters plus surrounding spaces', () => {
    stubFetch({});
    renderWithQuery(<TailorCv />);
    typeOffer(`  ${'a'.repeat(30_000)}\n\n`);
    expect(screen.getByText('30,000 / 30,000 characters')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Analyze/ }).hasAttribute('disabled')).toBe(false);
  });

  it('counts characters and blocks text over 30,000', () => {
    stubFetch({});
    renderWithQuery(<TailorCv />);

    typeOffer('a'.repeat(30_000));
    expect(screen.getByText('30,000 / 30,000 characters')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Analyze/ }).hasAttribute('disabled')).toBe(false);

    typeOffer('a'.repeat(30_001));
    expect(screen.getByText('Use at most 30,000 characters')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Analyze/ }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('button', { name: /Download ATS PDF/ }).hasAttribute('disabled')).toBe(
      true
    );
  });

  it('no NEXT_PUBLIC_ATS_* variable is set', () => {
    expect(Object.keys(process.env).filter((name) => name.startsWith('NEXT_PUBLIC_ATS'))).toEqual(
      []
    );
  });

  it('keeps the Tailor CV page disabled', () => {
    expect(existsSync('src/app/dashboard/tailor/page.tsx')).toBe(false);
  });

  it('renders the Tailor CV screen', () => {
    stubFetch({});
    renderWithQuery(<TailorCv />);
    expect(screen.getByLabelText('Job description')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Analyze/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Download ATS PDF/ })).toBeTruthy();
  });
});
