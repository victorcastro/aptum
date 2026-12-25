import { describe, expect, it } from 'vitest';

import { educationFormSchema } from './education';

const base = { institution: 'Example University', degree_id: 1 };
const errorPaths = (values: object) =>
  educationFormSchema.safeParse({ ...base, ...values }).error?.issues.map((issue) => issue.path[0]);

describe('education degree', () => {
  it('must be chosen from the catalog', () => {
    expect(errorPaths({ degree_id: null })).toEqual(['degree_id']);
    expect(errorPaths({ degree_id: undefined })).toEqual(['degree_id']);
    expect(errorPaths({ degree_id: 3 })).toBeUndefined();
  });
});

describe('education years', () => {
  it('are optional', () => {
    expect(educationFormSchema.safeParse(base).success).toBe(true);
    expect(
      educationFormSchema.safeParse({ ...base, start_year: null, end_year: null }).success
    ).toBe(true);
  });

  it('accept 1900 to 2100', () => {
    expect(errorPaths({ start_year: 1900, end_year: 2100 })).toBeUndefined();
  });

  it('reject years outside 1900-2100 and non-integers', () => {
    expect(errorPaths({ start_year: 1899 })).toEqual(['start_year']);
    expect(errorPaths({ end_year: 2101 })).toEqual(['end_year']);
    expect(errorPaths({ start_year: 2020.5 })).toEqual(['start_year']);
  });

  it('reject an end year before the start year', () => {
    expect(errorPaths({ start_year: 2020, end_year: 2016 })).toEqual(['end_year']);
    expect(errorPaths({ start_year: 2016, end_year: 2016 })).toBeUndefined();
  });
});
