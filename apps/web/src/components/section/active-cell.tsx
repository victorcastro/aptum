'use client';

import { Switch } from '@/components/ui/switch';
import { useToggleActive, type ActiveSection } from '@/features/profile/hooks/use-profile';

interface ActiveCellProps {
  section: ActiveSection;
  id: number;
  active: boolean;
  label: string;
  update: (id: number, data: { is_active: boolean }) => Promise<{ id: number }>;
}

export function ActiveCell({ section, id, active, label, update }: ActiveCellProps) {
  const toggle = useToggleActive(section, update);

  return (
    <div className='flex items-center gap-2'>
      <Switch
        size='sm'
        checked={active}
        onCheckedChange={(next) => toggle.mutate({ id, is_active: next })}
        aria-label={`${active ? 'Deactivate' : 'Activate'} ${label}`}
      />
    </div>
  );
}

export const inactiveRowClassName = (row: { is_active?: boolean }) =>
  row.is_active === false ? 'opacity-60' : undefined;
