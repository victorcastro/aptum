'use client';

import { useCountryName } from '../hooks/use-countries';

export function CountryName({ code }: { code: string | null | undefined }) {
  const countryName = useCountryName();
  return <>{countryName(code)}</>;
}
