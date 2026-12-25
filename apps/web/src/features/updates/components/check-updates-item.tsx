import { Icons } from '@/components/icons';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';

interface CheckUpdatesItemProps {
  checking: boolean;
  onCheck: () => void;
}

export function CheckUpdatesItem({ checking, onCheck }: CheckUpdatesItemProps) {
  return (
    <DropdownMenuItem disabled={checking} onClick={onCheck}>
      <Icons.refresh aria-hidden />
      Check for updates
      <span className='text-muted-foreground ml-auto text-xs tabular-nums'>
        v{process.env.NEXT_PUBLIC_APP_VERSION}
      </span>
    </DropdownMenuItem>
  );
}
