import { Fira_Code, Merriweather, Outfit } from 'next/font/google';

import { cn } from '@/lib/utils';

const fontOutfit = Outfit({
  subsets: ['latin'],
  variable: '--font-outfit'
});

const fontFiraCode = Fira_Code({
  subsets: ['latin'],
  variable: '--font-fira-code'
});

const fontMerriweather = Merriweather({
  subsets: ['latin'],
  weight: ['300', '400', '700'],
  variable: '--font-merriweather'
});

export const fontVariables = cn(
  fontOutfit.variable,
  fontFiraCode.variable,
  fontMerriweather.variable
);
