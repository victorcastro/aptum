import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { hasUnsavedChanges, useUnsavedChanges } from './use-unsaved-changes';

describe('useUnsavedChanges', () => {
  it('tracks dirty sources while they are mounted and dirty', () => {
    const first = renderHook(({ dirty }) => useUnsavedChanges(dirty), {
      initialProps: { dirty: false }
    });
    expect(hasUnsavedChanges()).toBe(false);

    first.rerender({ dirty: true });
    const second = renderHook(() => useUnsavedChanges(true));
    expect(hasUnsavedChanges()).toBe(true);

    first.rerender({ dirty: false });
    expect(hasUnsavedChanges()).toBe(true);

    second.unmount();
    expect(hasUnsavedChanges()).toBe(false);
  });
});
