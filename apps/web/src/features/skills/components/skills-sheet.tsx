'use client';

import { SIDE_PANEL_CLASS } from '@/components/section/side-panel';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle
} from '@/components/ui/sheet';
import { SkillList } from './skill-list';

const isDragging = () =>
  document.querySelector('[aria-roledescription=sortable][aria-pressed=true]') !== null;

export function SkillsSheet({
  open,
  onOpenChange
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Sheet
      open={open}
      onOpenChange={(next, details) => {
        if (details.reason === 'escape-key' && isDragging()) {
          details.cancel();
          details.allowPropagation();
          return;
        }
        onOpenChange(next);
      }}
    >
      <SheetContent
        className={SIDE_PANEL_CLASS}
        onKeyDown={(event) => {
          if (isDragging()) event.preventBaseUIHandler();
        }}
      >
        <SheetHeader>
          <SheetTitle>Skills</SheetTitle>
          <SheetDescription>
            Skills on your CV, grouped by category. Changes are saved as you make them.
          </SheetDescription>
        </SheetHeader>
        <div className='flex-1 overflow-y-auto px-4 pb-4'>
          <SkillList />
        </div>
      </SheetContent>
    </Sheet>
  );
}
