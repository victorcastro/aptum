import * as z from 'zod';

import {
  createDegreeBodyLevelMax,
  createDegreeBodyNameMax
} from '@/lib/api/generated/zod/commons/commons.zod';
import {
  CreateIndustryBody,
  createIndustryBodyNameMax
} from '@/lib/api/generated/zod/companies/companies.zod';
import {
  UpdateCatalogSkillBody,
  updateCatalogSkillBodyNameMax
} from '@/lib/api/generated/zod/skills/skills.zod';
import { requiredText } from '@/lib/schemas';

export const skillEditSchema = UpdateCatalogSkillBody.extend({
  name: requiredText('Enter the skill name').max(updateCatalogSkillBodyNameMax)
});

export type SkillEditInput = z.input<typeof skillEditSchema>;
export type SkillEditValues = z.output<typeof skillEditSchema>;

export const industrySchema = CreateIndustryBody.extend({
  name: requiredText('Enter the industry name').max(createIndustryBodyNameMax)
});

export type IndustryInput = z.input<typeof industrySchema>;
export type IndustryValues = z.output<typeof industrySchema>;

export const NEW_LEVEL = '__new_level__';

const hasLetterOrNumber = (value: string) => /[\p{L}\p{N}]/u.test(value);
const LETTER_OR_NUMBER = 'Use at least one letter or number';

export const degreeSchema = z
  .object({
    name: requiredText('Enter the degree name')
      .max(createDegreeBodyNameMax)
      .refine(hasLetterOrNumber, LETTER_OR_NUMBER),
    level: z.string().min(1, 'Pick a level'),
    newLevel: z.string().trim().max(createDegreeBodyLevelMax)
  })
  .superRefine((value, ctx) => {
    if (value.level !== NEW_LEVEL) return;
    if (!value.newLevel) {
      ctx.addIssue({ code: 'custom', path: ['newLevel'], message: 'Enter the level name' });
    } else if (!hasLetterOrNumber(value.newLevel)) {
      ctx.addIssue({ code: 'custom', path: ['newLevel'], message: LETTER_OR_NUMBER });
    }
  })
  .transform((value) => ({
    ...value,
    level: value.level === NEW_LEVEL ? value.newLevel : value.level
  }));

export type DegreeInput = z.input<typeof degreeSchema>;
export type DegreeValues = z.output<typeof degreeSchema>;
