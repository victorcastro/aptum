import * as z from 'zod';

export const AI_PROVIDERS = [
  { value: 'openai', label: 'OpenAI' },
  { value: 'anthropic', label: 'Anthropic' },
  { value: 'google', label: 'Google' },
  { value: 'deepseek', label: 'DeepSeek' }
] as const;

export const providerName = (provider: string | null | undefined): string =>
  AI_PROVIDERS.find((option) => option.value === provider)?.label ?? provider ?? '';

export const aiSettingsSchema = z.object({
  provider: z.enum(['openai', 'anthropic', 'google', 'deepseek'], { error: 'Choose a provider' }),
  api_key: z.union([
    z.literal(''),
    z
      .string()
      .trim()
      .min(16, 'This key is too short; copy it again')
      .max(512, 'This key is too long; copy it again')
      .regex(/^[!-~]+$/, 'The key has spaces or unusual characters; copy it again')
  ]),
  model: z.string()
});

export type AiSettingsValues = z.infer<typeof aiSettingsSchema>;
