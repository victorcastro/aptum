import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Dialog, DialogContent, DialogTitle } from './dialog';
import { Sheet, SheetContent, SheetTitle } from './sheet';

describe('Dialog', () => {
  it('covers the side panel it is opened from with its own overlay', async () => {
    render(
      <Sheet open>
        <SheetContent>
          <SheetTitle>Panel</SheetTitle>
          <Dialog open>
            <DialogContent>
              <DialogTitle>Nested</DialogTitle>
            </DialogContent>
          </Dialog>
        </SheetContent>
      </Sheet>
    );

    await screen.findByText('Nested');
    const panel = document.querySelector('[data-slot=sheet-content]');
    const overlay = document.querySelector('[data-slot=dialog-overlay]');
    expect(panel).toBeTruthy();
    expect(overlay).toBeTruthy();
    expect(
      panel!.compareDocumentPosition(overlay!) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });
});
