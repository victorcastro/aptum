import * as z from 'zod';

import { newPasswordSchema } from '@/features/auth/schemas/auth';

export const createUserSchema = z.object({
  email: z.email('Enter a valid email address'),
  role: z.string().min(1, 'Choose a role'),
  password: newPasswordSchema
});

export const resetPasswordSchema = z.object({ password: newPasswordSchema });

export type CreateUserValues = z.infer<typeof createUserSchema>;
export type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;
