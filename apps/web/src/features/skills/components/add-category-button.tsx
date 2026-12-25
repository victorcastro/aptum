'use client';

import { useState } from 'react';

import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { useCreateSkillCategory } from '../hooks/use-skill-categories';
import { CategoryNameForm } from './category-name-form';

export function AddCategoryButton() {
  const [open, setOpen] = useState(false);
  const create = useCreateSkillCategory();
  return (
    <>
      <Button variant='outline' size='sm' onClick={() => setOpen(true)}>
        <Icons.add />
        Add category
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New skill category</DialogTitle>
            <DialogDescription>
              It is added at the end of your categories. Only you see it.
            </DialogDescription>
          </DialogHeader>
          {open && (
            <CategoryNameForm
              label='New category name'
              submitLabel='Add category'
              onSubmit={async (name) => {
                await create(name);
                setOpen(false);
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
