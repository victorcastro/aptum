'use client';

import { useEffect, useId, useRef } from 'react';
import { useController, useWatch, type UseFormReturn } from 'react-hook-form';
import type * as z from 'zod';

import { CheckboxField, CountryField, SelectField } from '@/components/forms/form-fields';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { WorkPreference, type ProfileRead } from '@/lib/api/generated/models';
import { WORK_AUTHORIZATION_LABELS, WORK_PREFERENCE_LABELS, toOptions } from '@/lib/labels';
import { suggestedTimezone, timezoneOptions } from '../lib/timezones';
import { identityFormSchema } from '../schemas/profile';

type AvailabilityInput = z.input<typeof identityFormSchema>;
type AvailabilityValues = z.output<typeof identityFormSchema>;
type AvailabilityForm = UseFormReturn<AvailabilityInput, unknown, AvailabilityValues>;

export function availabilityDefaults(profile: ProfileRead) {
  return {
    based_in: profile.based_in,
    timezone_label: profile.timezone_label ?? null,
    work_authorization: profile.work_authorization ?? null,
    work_authorization_country: profile.work_authorization_country ?? null,
    work_preferences: profile.work_preferences ?? [],
    available_immediately: profile.available_immediately ?? false
  };
}

const WORK_PREFERENCES = [
  WorkPreference.remote,
  WorkPreference.hybrid,
  WorkPreference.onsite,
  WorkPreference.relocation
] as const;

const TOGGLE_ON =
  'aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary/90 data-[pressed]:border-primary data-[pressed]:bg-primary data-[pressed]:text-primary-foreground';

const workAuthorizationOptions = toOptions(WORK_AUTHORIZATION_LABELS);

function WorkPreferenceField({ form }: { form: AvailabilityForm }) {
  const id = useId();
  const { field } = useController({ control: form.control, name: 'work_preferences' });

  return (
    <Field>
      <FieldLabel id={id}>Work preference</FieldLabel>
      <ToggleGroup
        multiple
        variant='outline'
        aria-labelledby={id}
        value={field.value ?? []}
        onValueChange={(selected) =>
          field.onChange(WORK_PREFERENCES.filter((preference) => selected.includes(preference)))
        }
      >
        {WORK_PREFERENCES.map((preference) => (
          <ToggleGroupItem key={preference} value={preference} className={TOGGLE_ON}>
            {WORK_PREFERENCE_LABELS[preference]}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </Field>
  );
}

function SponsorshipNote({ form }: { form: AvailabilityForm }) {
  const status = useWatch({
    control: form.control,
    name: 'work_authorization'
  });
  if (status !== 'requires_sponsorship') return null;
  return (
    <FieldDescription>
      This won&rsquo;t appear on your CV. Recruiters will ask about sponsorship in application
      forms.
    </FieldDescription>
  );
}

function TimezoneField({ form }: { form: AvailabilityForm }) {
  const chosen = useRef(false);
  const [countryCode, timezone] = useWatch({
    control: form.control,
    name: ['based_in', 'timezone_label']
  });

  useEffect(() => {
    const subscription = form.watch((values, { name, type }) => {
      if (name === 'timezone_label' && type === 'change') chosen.current = true;
      if (name !== 'based_in' || chosen.current || values.timezone_label) return;
      const suggestion = suggestedTimezone(values.based_in);
      if (suggestion) form.setValue('timezone_label', suggestion, { shouldDirty: true });
    });
    return () => subscription.unsubscribe();
  }, [form]);

  return (
    <SelectField
      control={form.control}
      name='timezone_label'
      label='Time zone'
      options={timezoneOptions(timezone, suggestedTimezone(countryCode))}
      nullable
      nullLabel="Don't show"
      searchable
      searchPlaceholder='Search by zone, city or country…'
      placeholder="Don't show"
    />
  );
}

export function AvailabilityFields({ form }: { form: AvailabilityForm }) {
  return (
    <>
      <div className='grid grid-cols-2 items-start gap-4'>
        <CountryField control={form.control} name='based_in' label='Based in' />
        <TimezoneField form={form} />
      </div>
      <div className='flex flex-col gap-2'>
        <div className='grid grid-cols-2 gap-4'>
          <SelectField
            control={form.control}
            name='work_authorization'
            label='Status'
            options={workAuthorizationOptions}
            nullable
          />
          <CountryField
            control={form.control}
            name='work_authorization_country'
            label='Authorized in'
            emptyLabel="Don't specify"
          />
        </div>
        <SponsorshipNote form={form} />
      </div>
      <CheckboxField
        control={form.control}
        name='available_immediately'
        label='Available immediately'
      />
      <WorkPreferenceField form={form} />
    </>
  );
}
