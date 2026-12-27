import type { TextKind } from '@/lib/api/generated/models';

export interface FormFocus {
  field: string;
  text?: string | null;
  textKind?: TextKind | null;
}

const CONTROLS = [
  '[contenteditable=true]',
  'input:not([type=hidden], [type=checkbox], [aria-hidden=true], :disabled)',
  '[role=switch], button:not(:disabled)'
];

const comparable = (text: string) => text.replace(/\s+/g, ' ').replace(/…$/, '').trim();

export function fieldControl(form: HTMLElement, { field, text }: FormFocus): HTMLElement | null {
  const container = form.querySelector(`[data-field="${field}"]`);
  if (!container) return null;
  for (const selector of CONTROLS) {
    const controls = [...container.querySelectorAll<HTMLElement>(selector)];
    if (controls.length === 0) continue;
    const quoted = text && comparable(text);
    const match = controls.find(
      (control) => quoted && comparable(control.textContent ?? '').includes(quoted)
    );
    return match ?? controls[0];
  }
  return null;
}
