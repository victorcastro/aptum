'use client';

import { useId } from 'react';

import { useAnalyticsConsent } from '@/components/analytics/use-analytics-consent';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Switch } from '@/components/ui/switch';
import { AiSettingsCard } from '@/features/ai-settings/components/ai-settings-card';
import { gaId, setConsent } from '@/lib/analytics';

function PrivacyCard() {
  const switchId = useId();
  const consent = useAnalyticsConsent();
  if (consent === undefined || !gaId()) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Privacy</CardTitle>
        <CardDescription>Cookies stored in this browser.</CardDescription>
      </CardHeader>
      <CardContent>
        <Field orientation='horizontal'>
          <div className='flex flex-1 flex-col gap-0.5'>
            <FieldLabel htmlFor={switchId}>Analytics cookies</FieldLabel>
            <FieldDescription>
              Google Analytics, to understand how Aptum is used. No ads.
            </FieldDescription>
          </div>
          <Switch
            id={switchId}
            checked={consent === 'granted'}
            onCheckedChange={(checked) => setConsent(checked ? 'granted' : 'denied')}
          />
        </Field>
      </CardContent>
    </Card>
  );
}

export function SettingsView() {
  return (
    <div className='grid max-w-3xl items-start gap-4'>
      <AiSettingsCard />
      <PrivacyCard />
    </div>
  );
}
