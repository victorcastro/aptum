import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { KNOWN_WARNING_CODES, WARNING_LABELS } from '../lib/warnings';
import { reportFixture } from '../test/report-fixture';
import { AtsReport } from './ats-report';

const section = (title: string) =>
  screen.getByRole('heading', { name: new RegExp(`^${title}`) }).closest('section') as HTMLElement;

describe('AtsReport', () => {
  it('renders the summary cards', () => {
    render(<AtsReport report={reportFixture} />);
    expect(screen.getByText('Pages').parentElement?.textContent).toContain('2');
    expect(screen.getByText('14')).toBeTruthy();
    expect(screen.getByText(/Backend:/)).toBeTruthy();
    expect(screen.getByText(/AI:/)).toBeTruthy();
    expect(screen.getByText(/robotics:/)).toBeTruthy();
    expect(screen.getByText('50%')).toBeTruthy();
    expect(screen.getByText('2 of 4 offer keywords')).toBeTruthy();
  });

  it('renders keyword chips and links to the skills editor instead of adding anything', () => {
    render(<AtsReport report={reportFixture} />);
    expect(within(section('In this CV')).getByText('Python')).toBeTruthy();
    expect(within(section('In this CV')).getByText('Go')).toBeTruthy();
    expect(
      within(section('In your saved CV but not in this one')).getByText('Terraform')
    ).toBeTruthy();
    expect(within(section('Missing')).getByText('Kubernetes')).toBeTruthy();
    expect(within(section('Missing')).queryByText('Terraform')).toBeNull();
    expect(screen.getByText(/move it up so it gets printed/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Edit your skills' }).getAttribute('href')).toBe(
      '/dashboard/cv?edit=skills'
    );
    expect(screen.queryByRole('button', { name: /add/i })).toBeNull();
  });

  it('renders the skill lines', () => {
    render(<AtsReport report={reportFixture} />);
    expect(screen.getByText('RAG, OpenAI API')).toBeTruthy();
    expect(screen.getByText('Python, FastAPI')).toBeTruthy();
  });

  it('groups warnings by code with a readable heading for every known code', () => {
    render(<AtsReport report={reportFixture} />);
    for (const code of KNOWN_WARNING_CODES) {
      expect(screen.getByText(WARNING_LABELS[code].title)).toBeTruthy();
    }
    const metrics = screen
      .getByText(WARNING_LABELS.missing_metric.title)
      .closest('[data-slot=card]') as HTMLElement;
    expect(within(metrics).getByText('Migrated batch jobs to Docker on AWS.')).toBeTruthy();
    expect(within(metrics).getByText('Built ETL pipelines.')).toBeTruthy();
    expect(within(metrics).getByText(/Add a metric/)).toBeTruthy();
    const links = within(metrics).getAllByRole('link', { name: 'Edit in your CV' });
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/dashboard/cv',
      '/dashboard/cv'
    ]);
    expect(screen.getByRole('link', { name: 'Edit your summary' }).getAttribute('href')).toBe(
      '/dashboard/cv'
    );
  });

  it('still renders warnings with an unknown code, message as-is', () => {
    render(<AtsReport report={reportFixture} />);
    expect(screen.getByText('Other notes')).toBeTruthy();
    expect(screen.getByText('A rule this client has never heard of.')).toBeTruthy();
  });

  it('shows fidelity issues as needs review', () => {
    render(<AtsReport report={reportFixture} />);
    expect(screen.getByText('Needs review (1)')).toBeTruthy();
    expect(screen.getByText('The number 300 is not in your saved CV.')).toBeTruthy();
  });

  it('handles a report without an offer, warnings or fidelity issues', () => {
    render(
      <AtsReport
        report={{
          ...reportFixture,
          warnings: [],
          fidelity_issues: [],
          keyword_coverage: null,
          years_of_experience: { total: 0, by_area: {} }
        }}
      />
    );
    expect(screen.getByText('Paste a job description to measure it.')).toBeTruthy();
    expect(screen.getByText('No warnings')).toBeTruthy();
    expect(screen.queryByText(/Needs review/)).toBeNull();
    expect(screen.queryByRole('heading', { name: /^In this CV/ })).toBeNull();
  });
});
