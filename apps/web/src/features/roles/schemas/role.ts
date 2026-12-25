import * as z from 'zod';

import {
  createRoleBodyDescriptionMax,
  createRoleBodyNameRegExp
} from '@/lib/api/generated/zod/admin/admin.zod';

export const roleSchema = z.object({
  name: z
    .string()
    .trim()
    .regex(
      createRoleBodyNameRegExp,
      'Use 2 to 32 lowercase letters, digits or _, starting with a letter'
    ),
  description: z.string().trim().max(createRoleBodyDescriptionMax),
  permissions: z.array(z.string())
});

export type RoleInput = z.input<typeof roleSchema>;
export type RoleValues = z.output<typeof roleSchema>;
