'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type * as z from 'zod';

import { RichTextField, TextField } from '@/components/forms/form-fields';
import type { FormFocus } from '@/components/section/form-focus';
import { FormSection } from '@/components/section/form-sections';
import { FormSheet } from '@/components/section/form-sheet';
import { FieldGroup } from '@/components/ui/field';
import { ImproveTextButton } from '@/features/ai-writing/components/improve-text-button';
import type { CVRead } from '@/lib/api/generated/models';
import { useSaveCurrentCv } from '../hooks/use-current-cv';
import { linkFormDefaults, toCvUpdate } from '../lib/links';
import { aboutFormSchema, identityFormSchema } from '../schemas/cv-details';
import { AvailabilityFields, availabilityDefaults } from './availability-fields';
import { LINK_FIELDS, LinkRow, OtherLinks } from './link-fields';

type AboutInput = z.input<typeof aboutFormSchema>;
type AboutValues = z.output<typeof aboutFormSchema>;
type IdentityInput = z.input<typeof identityFormSchema>;
type IdentityValues = z.output<typeof identityFormSchema>;

const IDENTITY_SECTIONS: ReadonlyArray<{
  id: string;
  title: string;
  fields: ReadonlyArray<keyof IdentityInput>;
}> = [
  {
    id: 'identity',
    title: 'Name and headline',
    fields: ['first_name', 'last_name', 'headline']
  },
  { id: 'contact', title: 'Contact', fields: ['contact_email', 'phone'] },
  { id: 'links', title: 'Links', fields: [...LINK_FIELDS.map((link) => link.url), 'other_links'] },
  {
    id: 'availability',
    title: 'Availability',
    fields: [
      'based_in',
      'timezone_label',
      'work_authorization',
      'work_authorization_country',
      'work_preferences',
      'available_immediately'
    ]
  }
];

export function AboutSheet({
  cv,
  focus,
  onOpenChange
}: {
  cv: CVRead;
  focus?: FormFocus;
  onOpenChange: (open: boolean) => void;
}) {
  const save = useSaveCurrentCv('About', () => onOpenChange(false));
  const [hasNewText, setHasNewText] = useState(false);
  const form = useForm<AboutInput, unknown, AboutValues>({
    resolver: zodResolver(aboutFormSchema),
    defaultValues: { summary: cv.summary, target_role: cv.target_role }
  });

  return (
    <FormSheet
      open
      focus={focus}
      onOpenChange={onOpenChange}
      title='Edit about'
      description='A short summary that sits below your name on your CV.'
      submitLabel='Save changes'
      isSubmitting={form.formState.isSubmitting}
      dirty={form.formState.isDirty}
      hasNewText={hasNewText}
      onSubmit={form.handleSubmit(save)}
    >
      <FieldGroup>
        <RichTextField
          control={form.control}
          name='summary'
          label='About'
          className='min-h-40'
          placeholder='A short paragraph about your experience and what you are looking for.'
          emptyAsNull
          action={
            <ImproveTextButton
              kind='summary'
              label='About'
              highlighted={focus?.textKind === 'summary'}
              getSource={() => ({ current: [form.getValues('summary') ?? ''] })}
              onUse={([text]) => {
                form.setValue('summary', text, { shouldDirty: true });
                setHasNewText(true);
              }}
            />
          }
        />
        <TextField
          control={form.control}
          name='target_role'
          label='Target role'
          placeholder='Store manager'
          maxLength={255}
          description='The job you want. It is private and never printed on your CV. Once saved, AI uses it to choose what to highlight.'
          emptyAsNull
        />
      </FieldGroup>
    </FormSheet>
  );
}

export function IdentitySheet({
  cv,
  focus,
  onOpenChange
}: {
  cv: CVRead;
  focus?: FormFocus;
  onOpenChange: (open: boolean) => void;
}) {
  const save = useSaveCurrentCv('Header', () => onOpenChange(false));
  const form = useForm<IdentityInput, unknown, IdentityValues>({
    resolver: zodResolver(identityFormSchema),
    defaultValues: {
      first_name: cv.first_name,
      last_name: cv.last_name,
      headline: cv.headline,
      contact_email: cv.contact_email,
      phone: cv.phone,
      ...linkFormDefaults(cv.links),
      ...availabilityDefaults(cv)
    }
  });

  const { errors } = form.formState;
  const sections = IDENTITY_SECTIONS.map(({ id, title, fields }) => ({
    id,
    title,
    fields,
    invalid: fields.some((field) => errors[field])
  }));

  return (
    <FormSheet
      open
      sections={sections}
      focus={focus}
      onOpenChange={onOpenChange}
      title='Edit header'
      description='Your name, headline, contact details, links and availability open your CV.'
      submitLabel='Save changes'
      isSubmitting={form.formState.isSubmitting}
      dirty={form.formState.isDirty}
      onSubmit={form.handleSubmit((values) => save(toCvUpdate(values)))}
    >
      <FieldGroup className='gap-4'>
        <FormSection id='identity'>
          <div className='grid gap-4 sm:grid-cols-2'>
            <TextField
              control={form.control}
              name='first_name'
              label='First name'
              autoComplete='given-name'
              emptyAsNull
            />
            <TextField
              control={form.control}
              name='last_name'
              label='Last name'
              autoComplete='family-name'
              emptyAsNull
            />
          </div>
          <TextField
            control={form.control}
            name='headline'
            label='Headline'
            placeholder='Senior Backend Engineer'
            emptyAsNull
          />
        </FormSection>

        <FormSection id='contact'>
          <div className='grid gap-4 sm:grid-cols-2'>
            <TextField
              control={form.control}
              name='contact_email'
              label='Contact email'
              type='email'
              autoComplete='email'
              description='Shown on your CV. It can differ from your login email.'
              emptyAsNull
            />
            <TextField
              control={form.control}
              name='phone'
              label='Phone'
              type='tel'
              autoComplete='tel'
              emptyAsNull
            />
          </div>
        </FormSection>

        <FormSection id='links'>
          {LINK_FIELDS.map((link) => (
            <LinkRow key={link.url} control={form.control} link={link} />
          ))}
          <OtherLinks control={form.control} />
        </FormSection>

        <FormSection id='availability'>
          <AvailabilityFields form={form} />
        </FormSection>
      </FieldGroup>
    </FormSheet>
  );
}
