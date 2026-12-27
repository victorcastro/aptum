import { useId } from 'react';
import { useController, type Control } from 'react-hook-form';

import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import type { linksFormSchema } from '../schemas/cv-details';
import type * as z from 'zod';

type LinksInput = z.input<typeof linksFormSchema>;

export const LINK_FIELDS = [
  {
    url: 'portfolio_url',
    visible: 'portfolio_visible',
    label: 'Portfolio',
    placeholder: 'https://your-site.dev'
  },
  {
    url: 'linkedin_url',
    visible: 'linkedin_visible',
    label: 'LinkedIn',
    placeholder: 'https://www.linkedin.com/in/your-name'
  },
  {
    url: 'github_url',
    visible: 'github_visible',
    label: 'GitHub',
    placeholder: 'https://github.com/your-name'
  }
] as const;

export function LinkRow({
  control,
  link
}: {
  control: Control<LinksInput>;
  link: (typeof LINK_FIELDS)[number];
}) {
  const id = useId();
  const visible = useController({ control, name: link.visible });
  const url = useController({ control, name: link.url });
  const shown = visible.field.value !== false;

  return (
    <Field data-field={link.url} data-invalid={url.fieldState.invalid}>
      <FieldLabel htmlFor={id}>{link.label}</FieldLabel>
      <div className='flex items-center gap-3'>
        <Switch
          checked={shown}
          onCheckedChange={(checked) => visible.field.onChange(checked)}
          aria-label={`Show ${link.label} on CV`}
        />
        <Input
          id={id}
          type='url'
          placeholder={link.placeholder}
          {...url.field}
          value={typeof url.field.value === 'string' ? url.field.value : ''}
          onChange={(event) =>
            url.field.onChange(event.target.value === '' ? null : event.target.value)
          }
          disabled={!shown}
          aria-invalid={url.fieldState.invalid}
        />
      </div>
      <FieldError errors={[url.fieldState.error]} />
    </Field>
  );
}
