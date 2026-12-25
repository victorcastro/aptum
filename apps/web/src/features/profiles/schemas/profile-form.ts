import * as z from 'zod';

import {
  CreateMyProfileBody,
  createMyProfileBodyNameMax
} from '@/lib/api/generated/zod/profiles/profiles.zod';
import { requiredText } from '@/lib/schemas';

export const profileFormSchema = CreateMyProfileBody.pick({ name: true }).extend({
  name: requiredText('Enter the profile name').max(
    createMyProfileBodyNameMax,
    `Use ${createMyProfileBodyNameMax} characters or fewer`
  ),
  source: z.string()
});

export type ProfileFormInput = z.input<typeof profileFormSchema>;
export type ProfileFormValues = z.output<typeof profileFormSchema>;
