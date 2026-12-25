import { Badge } from '@/components/ui/badge';
import { DropdownMenuGroup, DropdownMenuLabel } from '@/components/ui/dropdown-menu';
import { AccountAvatar, AccountText } from './account-identity';

export function CurrentAccountHeader({
  name,
  email,
  role
}: {
  name: string;
  email: string;
  role?: string;
}) {
  return (
    <DropdownMenuGroup>
      <DropdownMenuLabel>Signed in as</DropdownMenuLabel>
      <div className='flex items-center gap-3 px-1.5 pt-1 pb-2'>
        <AccountAvatar name={name} email={email} size='lg' current />
        <div className='grid min-w-0 flex-1 gap-1'>
          <AccountText name={name} email={email} />
          {role && (
            <Badge variant='secondary' className='w-fit capitalize'>
              {role}
            </Badge>
          )}
        </div>
      </div>
    </DropdownMenuGroup>
  );
}
