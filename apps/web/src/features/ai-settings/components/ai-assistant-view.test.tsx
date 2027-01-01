import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it } from 'vitest';

import { json, readBody, stubFetch } from '@/test/http';
import { renderWithQuery } from '@/test/render';
import { AiAssistantView } from './ai-assistant-view';

const URL = '/api/proxy/users/me/ai-settings';
const EMPTY = { provider: null, model: null, api_key_hint: null, is_enabled: false };
const SAVED = {
  provider: 'anthropic',
  model: 'example-sonnet',
  api_key_hint: 'abcd',
  is_enabled: true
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
  window.history.replaceState(null, '', '/dashboard/ai-assistant#ai-key');
  stubFetch({ [`GET ${URL}`]: () => json(EMPTY) });
  renderWithQuery(<AiAssistantView />);
  const input = await keyInput();
  await waitFor(() => expect(document.activeElement).toBe(input));
});

it('does not take the focus on a normal visit', async () => {
  stubFetch({ [`GET ${URL}`]: () => json(EMPTY) });
  renderWithQuery(<AiAssistantView />);
  expect(document.activeElement).not.toBe(await keyInput());
});

it('tests the key, then saves it with the chosen model', async () => {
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
        api_key_hint: 'abcd',
        is_enabled: true
      });
    }
  });
  renderWithQuery(<AiAssistantView />);
  const input = await keyInput();
  await userEvent.type(input, API_KEY);
  expect(screen.queryByText('Model')).toBeNull();
  await press('Test key');
  expect(await screen.findByText(/The key works/)).toBeTruthy();
  expect(sent).toHaveLength(1);
  await press('Save');
  expect(await screen.findByRole('region', { name: 'Saved connection' })).toBeTruthy();
  expect(sent).toEqual([
    { provider: 'openai', api_key: API_KEY },
    { provider: 'openai', model: 'example-sonnet', api_key: API_KEY }
  ]);
  expect(input.isConnected).toBe(false);
  expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('true');
});

it('shows and hides the typed key', async () => {
  stubFetch({ [`GET ${URL}`]: () => json(EMPTY) });
  renderWithQuery(<AiAssistantView />);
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
  renderWithQuery(<AiAssistantView />);
  const input = await keyInput();
  await userEvent.type(input, API_KEY);
  await press('Test key');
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
  renderWithQuery(<AiAssistantView />);
  await userEvent.type(await keyInput(), API_KEY);
  await press('Test key');
  expect(await screen.findByText('OpenAI rejected this API key')).toBeTruthy();
});

it('changes the model with the saved key and does not choose for a retired one', async () => {
  const sent: unknown[] = [];
  stubFetch({
    [`GET ${URL}`]: () => json({ ...SAVED, model: 'retired-model' }),
    [`POST ${URL}/models`]: (init) => {
      sent.push(readBody(init));
      return json(MODELS);
    },
    [`PUT ${URL}`]: (init) => {
      sent.push(readBody(init));
      return json({ ...SAVED, model: 'example-opus' });
    }
  });
  renderWithQuery(<AiAssistantView />);
  await press('Change model');
  expect(await screen.findByText(/retired-model is no longer available/)).toBeTruthy();
  const use = screen.getByRole<HTMLButtonElement>('button', { name: 'Use this model' });
  expect(use.disabled).toBe(true);
  await userEvent.click(screen.getByLabelText('Choose the model'));
  await userEvent.click(await screen.findByRole('option', { name: /Example Opus/ }));
  await userEvent.click(use);
  expect(await screen.findByText('example-opus')).toBeTruthy();
  expect(sent).toEqual([
    { provider: 'anthropic' },
    { provider: 'anthropic', model: 'example-opus' }
  ]);
});

it('tests the saved connection and says why it fails', async () => {
  stubFetch({
    [`GET ${URL}`]: () => json(SAVED),
    [`PUT ${URL}`]: () => json({ detail: 'Your account has no credit left' }, 400)
  });
  renderWithQuery(<AiAssistantView />);
  await press('Test connection');
  expect(await screen.findByText('Your account has no credit left')).toBeTruthy();
});

it('turns the assistant off and keeps the key', async () => {
  let sent: unknown;
  stubFetch({
    [`GET ${URL}`]: () => json(SAVED),
    [`PATCH ${URL}`]: (init) => {
      sent = readBody(init);
      return json({ ...SAVED, is_enabled: false });
    }
  });
  renderWithQuery(<AiAssistantView />);
  await userEvent.click(await screen.findByRole('switch', { name: 'Use the assistant' }));
  expect(await screen.findByText(/It is off/)).toBeTruthy();
  expect(sent).toEqual({ is_enabled: false });
  expect(screen.getByRole('region', { name: 'Saved connection' })).toBeTruthy();
});

it('cannot be turned on without a key', async () => {
  stubFetch({ [`GET ${URL}`]: () => json(EMPTY) });
  renderWithQuery(<AiAssistantView />);
  const toggle = await screen.findByRole('switch', { name: 'Use the assistant' });
  expect(toggle.getAttribute('aria-disabled')).toBe('true');
  expect(screen.getByText(/Add your API key below/)).toBeTruthy();
});

it('does not send an incomplete key', async () => {
  const fetchMock = stubFetch({ [`GET ${URL}`]: () => json(EMPTY) });
  renderWithQuery(<AiAssistantView />);
  await userEvent.type(await keyInput(), 'sk-short');
  await press('Test key');
  expect(await screen.findByText('This key is too short; copy it again')).toBeTruthy();
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it('removes the key after a confirmation', async () => {
  stubFetch({
    [`GET ${URL}`]: () => json(SAVED),
    [`DELETE ${URL}`]: () => new Response(null, { status: 204 })
  });
  renderWithQuery(<AiAssistantView />);
  await press('Remove key');
  const buttons = await screen.findAllByRole('button', { name: 'Remove key' });
  await userEvent.click(buttons[buttons.length - 1]);
  await waitFor(() =>
    expect(screen.queryByRole('region', { name: 'Saved connection' })).toBeNull()
  );
});

it('asks for a key only when the saved one is being replaced', async () => {
  stubFetch({ [`GET ${URL}`]: () => json(SAVED) });
  renderWithQuery(<AiAssistantView />);
  await press('Replace key');
  expect(screen.queryByRole('button', { name: 'Replace key' })).toBeNull();
  await userEvent.type(await keyInput(), API_KEY);
  expect(screen.getByRole('button', { name: 'Test key' })).toBeTruthy();
  await press('Cancel');
  expect(screen.queryByLabelText(/api key/i, { selector: 'input' })).toBeNull();
  expect(screen.getByRole('region', { name: 'Saved connection' })).toBeTruthy();
});
