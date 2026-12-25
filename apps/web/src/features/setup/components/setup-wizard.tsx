'use client';

import { useState } from 'react';

import { SETUP_PATH, unavailablePath } from '@/lib/auth/constants';
import { SetupError, install, readStatus, saveDatabase } from '../lib/setup-client';
import type { AdminValues, OptionsValues, SetupStatus } from '../schemas/setup';
import { AdminStep } from './admin-step';
import { CodeStep } from './code-step';
import { DatabaseStep } from './database-step';
import { FinishStep } from './finish-step';
import { OptionsStep } from './options-step';
import { SetupSteps, type SetupStep } from './setup-steps';

const EMPTY_ADMIN: AdminValues = {
  first_name: '',
  last_name: '',
  email: '',
  password: '',
  confirm_password: ''
};
const DEFAULT_OPTIONS: OptionsValues = {
  installation_name: 'Aptum',
  install_demo: false
};
const ADMIN_FIELDS = ['first_name', 'last_name', 'email', 'password', 'admin'];

function canPrepareDatabase(status: SetupStatus): boolean {
  return status.state === 'database_required' && status.bundled_database_available;
}

function stepFor(status: SetupStatus): SetupStep {
  if (status.state === 'installed') return 'done';
  return status.state === 'database_required' ? 'database' : 'admin';
}

export function SetupWizard({ initialStatus }: { initialStatus: SetupStatus }) {
  const [status, setStatus] = useState(initialStatus);
  const [step, setStep] = useState<SetupStep>('code');
  const [databaseShown, setDatabaseShown] = useState(!initialStatus.bundled_database_available);
  const [code, setCode] = useState('');
  const [codeNotice, setCodeNotice] = useState<string | null>(null);
  const [databaseNotice, setDatabaseNotice] = useState<string | null>(null);
  const [admin, setAdmin] = useState(EMPTY_ADMIN);
  const [adminRejection, setAdminRejection] = useState<string | null>(null);
  const [options, setOptions] = useState(DEFAULT_OPTIONS);
  const [existing, setExisting] = useState(false);

  const steps: SetupStep[] =
    databaseShown && !status.database_from_env
      ? ['code', 'database', 'admin', 'options', 'done']
      : ['code', 'admin', 'options', 'done'];

  const goTo = (next: SetupStep) => {
    if (next === 'database') setDatabaseShown(true);
    setStep(next);
  };

  const finish = (alreadyInstalled: boolean) => {
    setExisting(alreadyInstalled);
    setCode('');
    if (alreadyInstalled) setAdmin(EMPTY_ADMIN);
    else setAdmin((values) => ({ ...EMPTY_ADMIN, email: values.email }));
    setStep('done');
  };

  const advance = (next: SetupStatus) => {
    setStatus(next);
    if (next.state !== 'database_required') setDatabaseNotice(null);
    if (next.state === 'installed') finish(true);
    else goTo(stepFor(next));
  };

  const resync = async (message: string): Promise<string | null> => {
    const latest = await readStatus();
    const target = stepFor(latest);
    setStatus(latest);
    if (target === step) return message;
    setDatabaseNotice(target === 'database' ? message : null);
    advance(latest);
    return null;
  };

  const onError = async (error: unknown): Promise<string | null> => {
    if (!(error instanceof SetupError)) return 'Something went wrong. Try again.';
    if (error.kind === 'unavailable') {
      window.location.assign(unavailablePath(SETUP_PATH));
      return error.message;
    }
    if (error.kind === 'conflict') return resync(error.message).catch(onError);
    if (error.kind === 'installed') {
      finish(true);
      return null;
    }
    if (error.kind === 'invalid-code' && step !== 'code') {
      setCode('');
      setCodeNotice('The setup code is no longer valid. Enter the current one.');
      setStep('code');
      return null;
    }
    return error.message;
  };

  const onVerified = async (verified: string) => {
    const latest = await readStatus();
    setCode(verified);
    setCodeNotice(null);
    if (!canPrepareDatabase(latest)) {
      advance(latest);
      return;
    }
    try {
      advance(await saveDatabase(verified, { mode: 'bundled', url: '' }));
    } catch (error) {
      if (!(error instanceof SetupError) || !['failed', 'rejected'].includes(error.kind)) {
        throw error;
      }
      setStatus(latest);
      setDatabaseNotice(error.message);
      goTo('database');
    }
  };

  const onInstall = async (values: OptionsValues): Promise<string | null> => {
    setOptions(values);
    try {
      await install(code, admin, values);
      finish(false);
      return null;
    } catch (error) {
      if (error instanceof SetupError && error.kind === 'failed') {
        const latest = await readStatus().catch(() => null);
        if (latest?.state === 'installed') {
          finish(false);
          return null;
        }
      }
      if (error instanceof SetupError && ADMIN_FIELDS.some((name) => name in error.fields)) {
        setAdminRejection(error.message);
        setStep('admin');
        return null;
      }
      return onError(error);
    }
  };

  return (
    <div className='flex flex-col gap-6'>
      <SetupSteps steps={steps} current={step} />
      {step === 'code' && (
        <CodeStep
          preparesDatabase={canPrepareDatabase(status)}
          notice={codeNotice}
          onVerified={onVerified}
          onError={onError}
        />
      )}
      {step === 'database' && (
        <DatabaseStep
          code={code}
          bundledAvailable={status.bundled_database_available}
          notice={databaseNotice}
          connected={status.state === 'setup_required'}
          onSaved={advance}
          onKeep={() => setStep('admin')}
          onError={onError}
        />
      )}
      {step === 'admin' && (
        <AdminStep
          defaultValues={admin}
          rejection={adminRejection}
          databaseShown={databaseShown}
          onDatabase={
            status.database_from_env
              ? null
              : (values) => {
                  setAdmin(values);
                  goTo('database');
                }
          }
          onSubmit={(values) => {
            setAdmin(values);
            setAdminRejection(null);
            setStep('options');
          }}
        />
      )}
      {step === 'options' && (
        <OptionsStep
          defaultValues={options}
          onBack={(values) => {
            setOptions(values);
            setStep('admin');
          }}
          onInstall={onInstall}
        />
      )}
      {step === 'done' && <FinishStep existing={existing} email={admin.email} />}
    </div>
  );
}
