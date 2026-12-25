'use client';

import type { Control } from 'react-hook-form';

import { CountryField, SelectField, SwitchField, TextField } from '@/components/forms/form-fields';
import { FieldGroup } from '@/components/ui/field';
import { useListIndustries } from '@/lib/api/generated/endpoints/companies/companies';
import type { CompanyFormInput } from '../schemas/company';

export function CompanyFields({ control }: { control: Control<CompanyFormInput> }) {
  const industries = useListIndustries();
  const industryOptions = (industries.data ?? []).map((industry) => ({
    value: industry.id,
    label: industry.name
  }));

  return (
    <FieldGroup>
      <TextField control={control} name='name' label='Name' required />
      <SelectField
        control={control}
        name='industry_id'
        label='Industry'
        options={industryOptions}
        placeholder={industries.isPending ? 'Loading industries…' : 'Select an industry'}
        disabled={industries.isPending || industries.isError}
        description={industries.isError ? 'Industries could not be loaded.' : undefined}
        nullable
      />
      <div className='grid gap-4 sm:grid-cols-2'>
        <TextField control={control} name='city' label='City' emptyAsNull />
        <CountryField control={control} name='country_code' label='Country' />
      </div>
      <TextField
        control={control}
        name='website'
        label='Website'
        type='url'
        placeholder='https://'
        emptyAsNull
      />
      <SwitchField
        control={control}
        name='is_consultancy'
        label='Consultancy'
        description='It hires people to work at its clients.'
      />
    </FieldGroup>
  );
}
