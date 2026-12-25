import type { ProfileRead } from '@/lib/api/generated/models';
import type { CvDraft } from './cv-draft';

export const READING_MS = 2000;

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(signal.reason);
      },
      { once: true }
    );
  });
}

export async function interpretCvMock(
  _file: File,
  profile: ProfileRead,
  signal: AbortSignal
): Promise<CvDraft> {
  await wait(READING_MS, signal);
  return {
    items: [
      {
        id: 'headline',
        section: 'profile',
        title: 'Headline',
        detail: 'Commercial Analyst',
        replaces: profile.headline || undefined
      },
      {
        id: 'summary',
        section: 'profile',
        title: 'About',
        detail:
          'Commercial analyst with six years of experience in retail. Turns sales data into clear decisions for stores and suppliers.',
        replaces: profile.summary || undefined
      },
      {
        id: 'analyst',
        section: 'experience',
        title: 'Commercial Analyst at Comercial Ejemplo S.A.C.',
        detail: 'Lima, Peru · Since March 2021 · 4 responsibilities'
      },
      {
        id: 'assistant',
        section: 'experience',
        title: 'Sales Assistant at Tiendas Muestra',
        detail: 'Arequipa, Peru · 2018 – 2021 · 3 responsibilities'
      },
      {
        id: 'degree',
        section: 'education',
        title: 'Business Administration',
        detail: 'Universidad de Ejemplo · 2013 – 2017'
      },
      {
        id: 'skills',
        section: 'skills',
        title: '6 skills',
        detail: 'Excel, Power BI, SQL, SAP, Negotiation, Sales forecasting'
      },
      { id: 'spanish', section: 'languages', title: 'Spanish', detail: 'Native' },
      { id: 'english', section: 'languages', title: 'English' }
    ],
    questions: [
      {
        id: 'assistant-end',
        itemId: 'assistant',
        text: 'In which month of 2021 did you leave Tiendas Muestra?',
        reason: 'Your CV only shows the year.'
      },
      {
        id: 'degree-status',
        itemId: 'degree',
        text: 'What did you obtain in Business Administration?',
        reason: 'Your CV names the studies, but not the degree.',
        options: ['Bachelor’s degree', 'Professional title (Licenciatura)', 'Studies not finished']
      },
      {
        id: 'english-level',
        itemId: 'english',
        text: 'What is your level of English?',
        reason: 'Your CV lists English without a level.',
        options: ['Basic', 'Intermediate', 'Advanced', 'Native']
      }
    ]
  };
}
