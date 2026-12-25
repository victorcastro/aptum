import * as z from 'zod';

import { newPasswordSchema } from '@/features/auth/schemas/auth';
import {
  SetupStatusResponse,
  TestDatabaseResponse,
  installBodyAdminFirstNameMax,
  installBodyAdminLastNameMax,
  installBodyInstallationNameMax,
  testDatabaseBodyUrlOneMax
} from '@/lib/api/generated/zod/setup/setup.zod';

export const setupStatusSchema = SetupStatusResponse;
export const databaseTestSchema = TestDatabaseResponse;

export const codeFormSchema = z.object({
  code: z.string().trim().min(1, 'Enter the setup code')
});

export const databaseFormSchema = z
  .object({
    mode: z.enum(['bundled', 'external']),
    url: z.string().trim().max(testDatabaseBodyUrlOneMax, 'This URL is too long')
  })
  .refine(
    (values) => values.mode === 'bundled' || /^postgres(ql)?(\+\w+)?:\/\/./.test(values.url),
    {
      path: ['url'],
      message: 'Enter a URL that starts with postgresql://'
    }
  );

export const adminFormSchema = z
  .object({
    first_name: z
      .string()
      .trim()
      .min(1, 'Enter your first name')
      .max(installBodyAdminFirstNameMax, `Use at most ${installBodyAdminFirstNameMax} characters`),
    last_name: z
      .string()
      .trim()
      .min(1, 'Enter your last name')
      .max(installBodyAdminLastNameMax, `Use at most ${installBodyAdminLastNameMax} characters`),
    email: z.email('Enter a valid email address'),
    password: newPasswordSchema,
    confirm_password: z.string()
  })
  .refine((values) => values.password === values.confirm_password, {
    path: ['confirm_password'],
    message: 'Passwords do not match'
  });

export const optionsFormSchema = z.object({
  installation_name: z
    .string()
    .trim()
    .min(1, 'Enter a name')
    .max(
      installBodyInstallationNameMax,
      `Use at most ${installBodyInstallationNameMax} characters`
    ),
  install_demo: z.boolean()
});

export type SetupStatus = z.infer<typeof setupStatusSchema>;
export type DatabaseTest = z.infer<typeof databaseTestSchema>;
export type CodeValues = z.infer<typeof codeFormSchema>;
export type DatabaseValues = z.infer<typeof databaseFormSchema>;
export type AdminValues = z.infer<typeof adminFormSchema>;
export type OptionsValues = z.infer<typeof optionsFormSchema>;
