import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it } from 'vitest';

import { json, readBody, stubFetch } from '@/test/http';
import { renderWithQuery } from '@/test/render';
import { AiSettingsCard } from './ai-settings-card';

const URL = '/api/proxy/users/me/ai-settings';
const EMPTY = { provider: null, model: null, api_key_hint: null };
const SAVED = {
  provider: 'anthropic',
  model: 'example-sonnet',
  api_key_hint: 'abcd'
};
const API_KEY = 'sk-example-0000000000000abcd';
const MODELS = {
  models: [
    { id: 'example-opus', name: 'Example Opus' },
    { id: 'example-sonnet', name: 'Example Sonnet' }
  ],
  preselected: 'example-sonnet'
};

const keyInput = () => screen.findByLabelText(/api key/i, { selector: 'input' });
const press = async (name: string) => userEvent.click(await screen.findByRole('button', { name }));
afterEach(() => window.history.replaceState(null, '', '/'));

it('goes straight to the key when the address asks for it', async () => {
  window.history.replaceState(null, '', '/dashboard/settings#ai-key');
  stubFetch({ [`GET ${URL}`]: () => json(EMPTY) });
  renderWithQuery(<AiSettingsCard />);
  const input = await keyInput();
  await waitFor(() => expect(document.activeElement).toBe(input));
});

it('does not take the focus on a normal visit', async () => {
  stubFetch({ [`GET ${URL}`]: () => json(EMPTY) });
  renderWithQuery(<AiSettingsCard />);
  expect(document.activeElement).not.toBe(await keyInput());
});

it('saves the preselected model and tests it in one step', async () => {
  const sent: unknown[] = [];
  stubFetch({
    [`GET ${URL}`]: () => json(EMPTY),
    [`POST ${URL}/models`]: (init) => {
      sent.push(readBody(init));
      return json(MODELS);
    },
    [`PUT ${URL}`]: (init) => {
      sent.push(readBody(init));
      return json({
        provider: 'openai',
        model: 'example-sonnet',
        api_key_hint: 'abcd'
      });
    }
  });
  renderWithQuery(<AiSettingsCard />);
  const input = await keyInput();
  await userEvent.type(input, API_KEY);
  await press('Save');
  expect(await screen.findByRole('region', { name: 'Saved connection' })).toBeTruthy();
  expect(sent).toEqual([
    { provider: 'openai', api_key: API_KEY },
    { provider: 'openai', model: 'example-sonnet', api_key: API_KEY }
  ]);
  await waitFor(() => expect(input.isConnected).toBe(false));
  expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy();
});

it('shows and hides the typed key', async () => {
  stubFetch({ [`GET ${URL}`]: () => json(EMPTY) });
  renderWithQuery(<AiSettingsCard />);
  const input = (await keyInput()) as HTMLInputElement;
  expect(input.type).toBe('password');
  await press('Show API key');
  expect(input.type).toBe('text');
  await press('Hide API key');
  expect(input.type).toBe('password');
});

it('lets the user pick another model when the preselected one fails', async () => {
  stubFetch({
    [`GET ${URL}`]: () => json(EMPTY),
    [`POST ${URL}/models`]: () => json(MODELS),
    [`PUT ${URL}`]: () => json({ detail: 'This model is not available with your key' }, 400)
  });
  renderWithQuery(<AiSettingsCard />);
  const input = await keyInput();
  await userEvent.type(input, API_KEY);
  await press('Save');
  expect(await screen.findByText('This model is not available with your key')).toBeTruthy();
  expect(screen.getByText('Model')).toBeTruthy();
  await userEvent.type(input, 'x');
  expect(screen.queryByText('Model')).toBeNull();
});

it('says why the connection failed', async () => {
  stubFetch({
    [`GET ${URL}`]: () => json(EMPTY),
    [`POST ${URL}/models`]: () => json({ detail: 'OpenAI rejected this API key' }, 400)
  });
  renderWithQuery(<AiSettingsCard />);
  await userEvent.type(await keyInput(), API_KEY);
  await press('Save');
  expect(await screen.findByText('OpenAI rejected this API key')).toBeTruthy();
});

it('uses the saved key and does not replace a retired model on its own', async () => {
  let sent: unknown;
  stubFetch({
    [`GET ${URL}`]: () => json({ ...SAVED, model: 'retired-model' }),
    [`POST ${URL}/models`]: (init) => {
      sent = readBody(init);
      return json(MODELS);
    }
  });
  renderWithQuery(<AiSettingsCard />);
  await press('Save');
  expect(await screen.findByText(/retired-model is no longer available/)).toBeTruthy();
  await press('Save');
  expect(await screen.findByText('Choose a model from the list')).toBeTruthy();
  expect(sent).toEqual({ provider: 'anthropic' });
});

it('does not send an incomplete key', async () => {
  const fetchMock = stubFetch({ [`GET ${URL}`]: () => json(EMPTY) });
  renderWithQuery(<AiSettingsCard />);
  await userEvent.type(await keyInput(), 'sk-short');
  await press('Save');
  expect(await screen.findByText('This key is too short; copy it again')).toBeTruthy();
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it('removes the key after a confirmation', async () => {
  stubFetch({
    [`GET ${URL}`]: () => json(SAVED),
    [`DELETE ${URL}`]: () => new Response(null, { status: 204 })
  });
  renderWithQuery(<AiSettingsCard />);
  await press('Remove key');
  const buttons = await screen.findAllByRole('button', { name: 'Remove key' });
  await userEvent.click(buttons[buttons.length - 1]);
  await waitFor(() =>
    expect(screen.queryByRole('region', { name: 'Saved connection' })).toBeNull()
  );
});

it('asks for a key only when the saved one is being replaced', async () => {
  stubFetch({ [`GET ${URL}`]: () => json(SAVED) });
  renderWithQuery(<AiSettingsCard />);
  await press('Replace key');
  expect(screen.queryByRole('button', { name: 'Replace key' })).toBeNull();
  await userEvent.type(await keyInput(), API_KEY);
  expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy();
  await press('Keep the current key');
  expect(screen.queryByLabelText(/api key/i, { selector: 'input' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy();
});
