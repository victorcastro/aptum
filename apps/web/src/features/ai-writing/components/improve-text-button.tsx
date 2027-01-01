'use client';

import { useState } from 'react';

import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { useAiAccess } from '@/features/ai-settings/hooks/use-ai-access';
import type { TextKind } from '@/lib/api/generated/models';
import type { WritingSource } from '../lib/text-improvement';
import { ImproveTextDialog } from './improve-text-dialog';

interface ImproveTextButtonProps {
  kind: TextKind;
  label: string;
  highlighted?: boolean;
  getSource: () => WritingSource;
  onUse: (passages: string[]) => void;
}

export function ImproveTextButton({
  kind,
  label,
  highlighted = false,
  getSource,
  onUse
}: ImproveTextButtonProps) {
  const [source, setSource] = useState<WritingSource | null>(null);
  const { canUseAi } = useAiAccess();
  if (!canUseAi && !source) return null;

  return (
    <>
      <Button
        type='button'
        variant={highlighted ? 'ai-solid' : 'ai'}
        size='sm'
        aria-label={`Improve with AI: ${label}`}
        aria-description={highlighted ? 'Suggested for this text' : undefined}
        onClick={() => setSource(getSource())}
      >
        <Icons.sparkles />
        Improve with AI
      </Button>
      {source && (
        <ImproveTextDialog
          kind={kind}
          source={source}
          onUse={onUse}
          onClose={() => setSource(null)}
        />
      )}
    </>
  );
}
