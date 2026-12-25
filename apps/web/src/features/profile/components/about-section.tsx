'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import type * as z from 'zod';

import { RichTextField, TextField } from '@/components/forms/form-fields';
import { FormSection } from '@/components/section/form-sections';
import { FormSheet } from '@/components/section/form-sheet';
import { FieldGroup } from '@/components/ui/field';
import type { ProfileRead } from '@/lib/api/generated/models';
import { useSaveProfile } from '../hooks/use-profile';
import { linkFormDefaults, toProfileUpdate } from '../lib/links';
import { aboutFormSchema, identityFormSchema } from '../schemas/profile';
import { AvailabilityFields, availabilityDefaults } from './availability-fields';
import { LINK_FIELDS, LinkRow } from './link-fields';

type AboutInput = z.input<typeof aboutFormSchema>;
type AboutValues = z.output<typeof aboutFormSchema>;
type IdentityInput = z.input<typeof identityFormSchema>;
type IdentityValues = z.output<typeof identityFormSchema>;

export type IdentitySection = 'identity' | 'contact' | 'links' | 'availability';

const IDENTITY_SECTIONS: ReadonlyArray<{
  id: IdentitySection;
  title: string;
  fields: ReadonlyArray<keyof IdentityInput>;
}> = [
  {
    id: 'identity',
    title: 'Name and headline',
    fields: ['first_name', 'last_name', 'headline']
  },
  { id: 'contact', title: 'Contact', fields: ['contact_email', 'phone'] },
  { id: 'links', title: 'Links', fields: LINK_FIELDS.map((link) => link.url) },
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
  profile,
  onOpenChange
}: {
  profile: ProfileRead;
  onOpenChange: (open: boolean) => void;
}) {
  const save = useSaveProfile('About', () => onOpenChange(false));
  const form = useForm<AboutInput, unknown, AboutValues>({
    resolver: zodResolver(aboutFormSchema),
    defaultValues: { summary: profile.summary }
  });

  return (
    <FormSheet
      open
      onOpenChange={onOpenChange}
      title='Edit about'
      description='A short summary that sits below your name on your CV.'
      submitLabel='Save changes'
      isSubmitting={form.formState.isSubmitting}
      dirty={form.formState.isDirty}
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
        />
      </FieldGroup>
    </FormSheet>
  );
}

export function IdentitySheet({
  profile,
  section,
  onOpenChange
}: {
  profile: ProfileRead;
  section?: IdentitySection;
  onOpenChange: (open: boolean) => void;
}) {
  const save = useSaveProfile('Profile', () => onOpenChange(false));
  const form = useForm<IdentityInput, unknown, IdentityValues>({
    resolver: zodResolver(identityFormSchema),
    defaultValues: {
      first_name: profile.first_name,
      last_name: profile.last_name,
      headline: profile.headline,
      contact_email: profile.contact_email,
      phone: profile.phone,
      ...linkFormDefaults(profile.links),
      ...availabilityDefaults(profile)
    }
  });

  const { errors } = form.formState;
  const sections = IDENTITY_SECTIONS.map(({ id, title, fields }) => ({
    id,
    title,
    invalid: fields.some((field) => errors[field])
  }));

  return (
    <FormSheet
      open
      sections={sections}
      defaultSection={section}
      onOpenChange={onOpenChange}
      title='Edit profile'
      description='Your name, headline, contact details, links and availability open your CV.'
      submitLabel='Save changes'
      isSubmitting={form.formState.isSubmitting}
      dirty={form.formState.isDirty}
      onSubmit={form.handleSubmit((values) => save(toProfileUpdate(values, profile.links)))}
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
        </FormSection>

        <FormSection id='availability'>
          <AvailabilityFields form={form} />
        </FormSection>
      </FieldGroup>
    </FormSheet>
  );
}
