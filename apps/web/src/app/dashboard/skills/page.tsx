import { redirect } from 'next/navigation';

import { SKILLS_PATH } from '@/config/nav-config';

export default function Page() {
  redirect(SKILLS_PATH);
}
