import * as z from 'zod';

export const AI_PROVIDERS = [
  {
    value: 'openai',
    label: 'OpenAI',
    product: 'ChatGPT',
    keysUrl: 'https://platform.openai.com/api-keys'
  },
  {
    value: 'anthropic',
    label: 'Anthropic',
    product: 'Claude',
    keysUrl: 'https://platform.claude.com/settings/keys'
  },
  {
    value: 'google',
    label: 'Google',
    product: 'Gemini',
    keysUrl: 'https://aistudio.google.com/apikey'
  },
  {
    value: 'deepseek',
    label: 'DeepSeek',
    product: 'DeepSeek',
    keysUrl: 'https://platform.deepseek.com/api_keys'
  }
] as const;

export const providerName = (provider: string | null | undefined): string =>
  AI_PROVIDERS.find((option) => option.value === provider)?.label ?? provider ?? '';

export const aiKeySchema = z.object({
  provider: z.enum(['openai', 'anthropic', 'google', 'deepseek'], { error: 'Choose a provider' }),
  api_key: z
    .string()
    .trim()
    .min(1, 'Enter your API key')
    .min(16, 'This key is too short; copy it again')
    .max(512, 'This key is too long; copy it again')
    .regex(/^[!-~]+$/, 'The key has spaces or unusual characters; copy it again'),
  model: z.string()
});

export type AiKeyValues = z.infer<typeof aiKeySchema>;

export const modelOptions = (models: ReadonlyArray<{ id: string; name: string }>) =>
  models.map(({ id, name }) => ({ value: id, label: name, keywords: id }));
