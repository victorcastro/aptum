import { useId, useRef } from 'react';
import { useController, useFieldArray, useWatch, type Control } from 'react-hook-form';

import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { buildLinks } from '../lib/links';
import { MAX_LINKS, type linksFormSchema } from '../schemas/cv-details';
import type * as z from 'zod';

type LinksInput = z.input<typeof linksFormSchema>;

interface LinkRowFields {
  url: `${'portfolio' | 'linkedin' | 'github'}_url` | `other_links.${number}.url`;
  visible: `${'portfolio' | 'linkedin' | 'github'}_visible` | `other_links.${number}.visible`;
  label: string;
  placeholder: string;
}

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
] as const satisfies readonly LinkRowFields[];

export function LinkRow({
  control,
  link,
  onRemove
}: {
  control: Control<LinksInput>;
  link: LinkRowFields;
  onRemove?: () => void;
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
        {onRemove && (
          <Button
            type='button'
            variant='ghost'
            size='icon'
            aria-label={`Remove ${link.label}`}
            onClick={onRemove}
          >
            <Icons.trash />
          </Button>
        )}
      </div>
      <FieldError errors={[url.fieldState.error]} />
    </Field>
  );
}

export function OtherLinks({ control }: { control: Control<LinksInput> }) {
  const addRef = useRef<HTMLButtonElement>(null);
  const { fields, append, remove } = useFieldArray({ control, name: 'other_links' });
  const { fieldState } = useController({ control, name: 'other_links' });
  const values = useWatch({ control });
  const mainLinks = buildLinks({ ...values, other_links: [] }).length;
  const isFull = mainLinks + fields.length >= MAX_LINKS;

  return (
    <div data-field='other_links' className='flex flex-col gap-5'>
      {fields.map((row, index) => (
        <LinkRow
          key={row.id}
          control={control}
          link={{
            url: `other_links.${index}.url`,
            visible: `other_links.${index}.visible`,
            label: `Other link ${index + 1}`,
            placeholder: 'https://example.com'
          }}
          onRemove={() => {
            remove(index);
            addRef.current?.focus();
          }}
        />
      ))}
      <FieldError errors={[fieldState.error?.root ?? fieldState.error]} />
      <div className='flex flex-wrap items-center gap-3'>
        <Button
          ref={addRef}
          type='button'
          variant='outline'
          size='sm'
          disabled={isFull}
          focusableWhenDisabled
          onClick={() => append({ url: null, label: null, visible: true })}
        >
          <Icons.add />
          Add link
        </Button>
        {isFull && (
          <p className='text-muted-foreground text-sm'>A CV can have up to {MAX_LINKS} links.</p>
        )}
      </div>
    </div>
  );
}
