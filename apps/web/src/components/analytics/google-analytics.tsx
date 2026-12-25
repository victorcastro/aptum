import Script from 'next/script';

import { gaBootstrapScript } from '@/lib/analytics';

export function GoogleAnalytics({ id }: { id: string }) {
  if (!id) return null;

  return (
    <>
      <Script id='ga-bootstrap' strategy='afterInteractive'>
        {gaBootstrapScript(id)}
      </Script>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${id}`}
        strategy='afterInteractive'
      />
    </>
  );
}
