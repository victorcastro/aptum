'use client';

import { useState } from 'react';

import { ActiveField, CountryField, NumberField, TextField } from '@/components/forms/form-fields';
import { Icons } from '@/components/icons';
import type { FormFocus } from '@/components/section/form-focus';
import { FormSheet } from '@/components/section/form-sheet';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import type { EducationRead } from '@/lib/api/generated/models';
import { useEducationForm } from '../hooks/use-education-form';
import { MAX_YEAR, MIN_YEAR } from '../schemas/education';
import { DegreeField } from './degree-field';

interface EducationFormSheetProps {
  education?: EducationRead;
  focus?: FormFocus;
  onOpenChange: (open: boolean) => void;
}

export function EducationFormSheet({ education, focus, onOpenChange }: EducationFormSheetProps) {
  const { form, onSubmit } = useEducationForm({
    education,
    onDone: () => onOpenChange(false)
  });

  return (
    <FormSheet
      open
      focus={focus}
      onOpenChange={onOpenChange}
      title={education ? 'Edit education' : 'Add education'}
      description='A degree or course of study.'
      submitLabel={education ? 'Save changes' : 'Add education'}
      isSubmitting={form.formState.isSubmitting}
      dirty={form.formState.isDirty}
      onSubmit={onSubmit}
      footerStart={<ActiveField control={form.control} name='is_active' />}
    >
      <FieldGroup>
        <TextField control={form.control} name='institution' label='Institution' required />
        <DegreeField
          control={form.control}
          name='degree_id'
          label='Degree'
          description='Not in the list? It will be added in a future update.'
          required
        />
        <TextField
          control={form.control}
          name='field_of_study'
          label='Field of study'
          placeholder='Computer Science'
          emptyAsNull
        />
        <div className='grid gap-4 sm:grid-cols-2'>
          <TextField control={form.control} name='location_city' label='City' emptyAsNull />
          <CountryField control={form.control} name='location_country_code' label='Country' />
        </div>
        <div className='grid gap-4 sm:grid-cols-2'>
          <NumberField
            control={form.control}
            name='start_year'
            label='Start year'
            min={MIN_YEAR}
            max={MAX_YEAR}
            placeholder='2016'
          />
          <NumberField
            control={form.control}
            name='end_year'
            label='End year'
            min={MIN_YEAR}
            max={MAX_YEAR}
            placeholder='2020'
          />
        </div>
      </FieldGroup>
    </FormSheet>
  );
}

export function AddEducationButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Icons.add />
        Add education
      </Button>
      {open && <EducationFormSheet onOpenChange={setOpen} />}
    </>
  );
}
