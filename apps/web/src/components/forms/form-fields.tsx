'use client';

import { useId } from 'react';
import { useController, type Control, type FieldPath, type FieldValues } from 'react-hook-form';

import { MonthPicker } from '@/components/month-picker';
import { RichTextEditor } from '@/components/rich-text-editor/rich-text-editor';
import { OptionCombobox } from './option-combobox';
import { CountryCombobox } from '@/features/countries/components/country-combobox';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';

interface BaseFieldProps<TValues extends FieldValues> {
  control: Control<TValues>;
  name: FieldPath<TValues>;
  label: string;
  description?: string;
  required?: boolean;
  disabled?: boolean;
}

function RequiredMark({ required }: { required?: boolean }) {
  if (!required) return null;
  return (
    <span aria-hidden className='text-destructive'>
      *
    </span>
  );
}

const asString = (value: unknown) => (typeof value === 'string' ? value : '');

interface TextFieldProps<TValues extends FieldValues> extends BaseFieldProps<TValues> {
  type?: 'text' | 'email' | 'password' | 'url' | 'tel';
  placeholder?: string;
  autoComplete?: string;
  maxLength?: number;
  spellCheck?: boolean;
  autoCapitalize?: string;
  autoFocus?: boolean;
  emptyAsNull?: boolean;
  transform?: (value: string) => string;
  endAddon?: React.ReactNode;
}

export function TextField<TValues extends FieldValues>({
  control,
  name,
  label,
  description,
  required,
  disabled,
  type = 'text',
  emptyAsNull = false,
  transform,
  endAddon,
  ...inputProps
}: TextFieldProps<TValues>) {
  const id = useId();
  const { field, fieldState } = useController({ control, name });
  const controlProps = {
    id,
    type,
    ...field,
    value: asString(field.value),
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
      const next = transform ? transform(event.target.value) : event.target.value;
      field.onChange(emptyAsNull && next === '' ? null : next);
    },
    disabled,
    'aria-invalid': fieldState.invalid,
    'aria-required': required,
    ...inputProps
  };

  return (
    <Field data-field={name} data-invalid={fieldState.invalid}>
      <FieldLabel htmlFor={id}>
        {label}
        <RequiredMark required={required} />
      </FieldLabel>
      {endAddon ? (
        <InputGroup>
          <InputGroupInput {...controlProps} />
          <InputGroupAddon align='inline-end'>{endAddon}</InputGroupAddon>
        </InputGroup>
      ) : (
        <Input {...controlProps} />
      )}
      {description && <FieldDescription>{description}</FieldDescription>}
      <FieldError errors={[fieldState.error]} />
    </Field>
  );
}

interface NumberFieldProps<TValues extends FieldValues> extends BaseFieldProps<TValues> {
  min?: number;
  max?: number;
  placeholder?: string;
}

export function NumberField<TValues extends FieldValues>({
  control,
  name,
  label,
  description,
  required,
  disabled,
  ...inputProps
}: NumberFieldProps<TValues>) {
  const id = useId();
  const { field, fieldState } = useController({ control, name });

  return (
    <Field data-field={name} data-invalid={fieldState.invalid}>
      <FieldLabel htmlFor={id}>
        {label}
        <RequiredMark required={required} />
      </FieldLabel>
      <Input
        id={id}
        type='number'
        inputMode='numeric'
        step={1}
        {...field}
        value={typeof field.value === 'number' ? field.value : ''}
        onChange={(event) =>
          field.onChange(event.target.value === '' ? null : event.target.valueAsNumber)
        }
        disabled={disabled}
        aria-invalid={fieldState.invalid}
        aria-required={required}
        {...inputProps}
      />
      {description && <FieldDescription>{description}</FieldDescription>}
      <FieldError errors={[fieldState.error]} />
    </Field>
  );
}

interface TextareaFieldProps<TValues extends FieldValues> extends BaseFieldProps<TValues> {
  placeholder?: string;
  rows?: number;
  className?: string;
  emptyAsNull?: boolean;
}

export function TextareaField<TValues extends FieldValues>({
  control,
  name,
  label,
  description,
  required,
  disabled,
  emptyAsNull = false,
  rows = 4,
  className,
  placeholder
}: TextareaFieldProps<TValues>) {
  const id = useId();
  const { field, fieldState } = useController({ control, name });

  return (
    <Field data-field={name} data-invalid={fieldState.invalid}>
      <FieldLabel htmlFor={id}>
        {label}
        <RequiredMark required={required} />
      </FieldLabel>
      <Textarea
        id={id}
        {...field}
        rows={rows}
        className={className}
        placeholder={placeholder}
        value={asString(field.value)}
        onChange={(event) =>
          field.onChange(emptyAsNull && event.target.value === '' ? null : event.target.value)
        }
        disabled={disabled}
        aria-invalid={fieldState.invalid}
      />
      {description && <FieldDescription>{description}</FieldDescription>}
      <FieldError errors={[fieldState.error]} />
    </Field>
  );
}

interface RichTextFieldProps<TValues extends FieldValues> extends BaseFieldProps<TValues> {
  action?: React.ReactNode;
  placeholder?: string;
  className?: string;
  emptyAsNull?: boolean;
}

export function RichTextField<TValues extends FieldValues>({
  control,
  name,
  label,
  description,
  required,
  disabled,
  emptyAsNull = false,
  className,
  placeholder,
  action
}: RichTextFieldProps<TValues>) {
  const labelId = useId();
  const { field, fieldState } = useController({ control, name });

  return (
    <Field data-field={name} data-invalid={fieldState.invalid}>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <FieldLabel id={labelId}>
          {label}
          <RequiredMark required={required} />
        </FieldLabel>
        {action}
      </div>
      <RichTextEditor
        multiline
        aria-labelledby={labelId}
        value={asString(field.value)}
        onChange={(value) => field.onChange(emptyAsNull && value === '' ? null : value)}
        onBlur={field.onBlur}
        className={className}
        placeholder={placeholder}
        disabled={disabled}
        invalid={fieldState.invalid}
      />
      {description && <FieldDescription>{description}</FieldDescription>}
      <FieldError errors={[fieldState.error]} />
    </Field>
  );
}

export interface SelectOption<TValue extends string | number = string> {
  value: TValue;
  label: string;
  keywords?: string;
}

interface SelectFieldProps<
  TValues extends FieldValues,
  TValue extends string | number
> extends BaseFieldProps<TValues> {
  options: ReadonlyArray<SelectOption<TValue>>;
  placeholder?: string;
  nullable?: boolean;
  nullLabel?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
}

export function SelectField<TValues extends FieldValues, TValue extends string | number = string>({
  control,
  name,
  label,
  description,
  required,
  disabled,
  options,
  placeholder = 'Select…',
  nullable = false,
  nullLabel = 'Not specified',
  searchable = false,
  searchPlaceholder
}: SelectFieldProps<TValues, TValue>) {
  const id = useId();
  const { field, fieldState } = useController({ control, name });
  const items: Array<{ value: TValue | null; label: string }> = nullable
    ? [{ value: null, label: nullLabel }, ...options]
    : [...options];
  const value: TValue | null = options.some((option) => option.value === field.value)
    ? (field.value as TValue)
    : null;

  return (
    <Field data-field={name} data-invalid={fieldState.invalid}>
      <FieldLabel htmlFor={id}>
        {label}
        <RequiredMark required={required} />
      </FieldLabel>
      {searchable ? (
        <OptionCombobox
          id={id}
          value={value}
          options={options}
          onChange={field.onChange}
          onBlur={field.onBlur}
          placeholder={placeholder}
          searchPlaceholder={searchPlaceholder}
          nullLabel={nullable ? nullLabel : undefined}
          invalid={fieldState.invalid}
          disabled={disabled}
        />
      ) : (
        <Select
          items={items}
          value={value}
          onValueChange={(next) => field.onChange(next)}
          disabled={disabled}
        >
          <SelectTrigger
            id={id}
            onBlur={field.onBlur}
            aria-invalid={fieldState.invalid}
            className='w-full'
          >
            <SelectValue placeholder={placeholder} />
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false}>
            <SelectGroup>
              {items.map((item) => (
                <SelectItem key={String(item.value)} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      )}
      {description && <FieldDescription>{description}</FieldDescription>}
      <FieldError errors={[fieldState.error]} />
    </Field>
  );
}

interface MonthFieldProps<TValues extends FieldValues> extends BaseFieldProps<TValues> {
  placeholder?: string;
  clearable?: boolean;
}

export function MonthField<TValues extends FieldValues>({
  control,
  name,
  label,
  description,
  required,
  disabled,
  placeholder,
  clearable
}: MonthFieldProps<TValues>) {
  const id = useId();
  const { field, fieldState } = useController({ control, name });

  return (
    <Field data-field={name} data-invalid={fieldState.invalid}>
      <FieldLabel htmlFor={id}>
        {label}
        <RequiredMark required={required} />
      </FieldLabel>
      <MonthPicker
        id={id}
        value={asString(field.value) || null}
        onChange={(next) => {
          field.onChange(next);
          field.onBlur();
        }}
        placeholder={placeholder}
        clearable={clearable ?? !required}
        disabled={disabled}
        invalid={fieldState.invalid}
      />
      {description && <FieldDescription>{description}</FieldDescription>}
      <FieldError errors={[fieldState.error]} />
    </Field>
  );
}

export function SwitchField<TValues extends FieldValues>({
  control,
  name,
  label,
  description,
  disabled
}: BaseFieldProps<TValues>) {
  const id = useId();
  const { field } = useController({ control, name });

  return (
    <Field orientation='horizontal'>
      <Switch
        id={id}
        checked={field.value === true}
        onCheckedChange={(checked) => field.onChange(checked)}
        disabled={disabled}
      />
      <div className='flex flex-col gap-0.5'>
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        {description && <FieldDescription>{description}</FieldDescription>}
      </div>
    </Field>
  );
}

export function CheckboxField<TValues extends FieldValues>({
  control,
  name,
  label,
  description,
  disabled
}: BaseFieldProps<TValues>) {
  const id = useId();
  const { field } = useController({ control, name });

  return (
    <Field orientation='horizontal'>
      <Checkbox
        id={id}
        checked={field.value === true}
        onCheckedChange={(checked) => field.onChange(checked === true)}
        onBlur={field.onBlur}
        disabled={disabled}
      />
      <div className='flex flex-col gap-0.5'>
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        {description && <FieldDescription>{description}</FieldDescription>}
      </div>
    </Field>
  );
}

export function CountryField<TValues extends FieldValues>({
  control,
  name,
  label,
  description,
  required,
  disabled,
  emptyLabel
}: BaseFieldProps<TValues> & { emptyLabel?: string }) {
  const id = useId();
  const { field, fieldState } = useController({ control, name });

  return (
    <Field data-field={name} data-invalid={fieldState.invalid}>
      <FieldLabel htmlFor={id}>
        {label}
        <RequiredMark required={required} />
      </FieldLabel>
      <CountryCombobox
        id={id}
        value={asString(field.value) || null}
        onChange={field.onChange}
        onBlur={field.onBlur}
        clearable={!required}
        emptyLabel={emptyLabel}
        disabled={disabled}
        invalid={fieldState.invalid}
      />
      {description && <FieldDescription>{description}</FieldDescription>}
      <FieldError errors={[fieldState.error]} />
    </Field>
  );
}

export function ActiveField<TValues extends FieldValues>({
  control,
  name
}: Pick<BaseFieldProps<TValues>, 'control' | 'name'>) {
  const id = useId();
  const { field } = useController({ control, name });

  return (
    <div className='flex items-center gap-2'>
      <Switch
        id={id}
        checked={field.value === true}
        onCheckedChange={(checked) => field.onChange(checked)}
      />
      <FieldLabel htmlFor={id}>Active</FieldLabel>
    </div>
  );
}
