import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import { ResponsibilitiesEditor } from './responsibilities-editor';

function Harness({ initial = [] as string[], onValue = (_: string[]) => {} }) {
  const [value, setValue] = useState(initial);
  return (
    <ResponsibilitiesEditor
      value={value}
      onChange={(next) => {
        setValue(next);
        onValue(next);
      }}
    />
  );
}

const add = () =>
  screen.getByRole('button', {
    name: /Add responsibility/
  }) as HTMLButtonElement;
const inputs = () => screen.getAllByRole('textbox');
const values = () => inputs().map((input) => input.textContent);
const ready = () => screen.findAllByRole('textbox');

describe('ResponsibilitiesEditor', () => {
  it('starts with one empty row and shows existing bullets as rows', async () => {
    const { unmount } = render(<Harness />);
    expect(await ready()).toHaveLength(1);
    expect(screen.getByRole('textbox', { name: 'Responsibility 1' })).toBeTruthy();
    unmount();
    render(<Harness initial={['one', '**two**']} />);
    await ready();
    expect(values()).toEqual(['one', 'two']);
    expect(inputs()[1].querySelector('strong')?.textContent).toBe('two');
  });

  it('adds a row below and focuses it on Enter', async () => {
    render(<Harness initial={['one', 'two']} />);
    await ready();
    await userEvent.click(inputs()[0]);
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(inputs()).toHaveLength(3));
    await waitFor(() => expect(document.activeElement).toBe(inputs()[1]));
    expect(values()).toEqual(['one', '', 'two']);
  });

  it('never puts a line break inside a bullet', async () => {
    const seen: string[][] = [];
    render(<Harness initial={['one']} onValue={(next) => seen.push(next)} />);
    await ready();
    await userEvent.click(inputs()[0]);
    await userEvent.keyboard('{Shift>}{Enter}{/Shift}');
    expect(inputs()).toHaveLength(1);
    expect(seen.flat().some((text) => text.includes('\n'))).toBe(false);
  });

  it('removes an empty row on Backspace and focuses the previous one', async () => {
    render(<Harness initial={['one', '']} />);
    await ready();
    await userEvent.click(inputs()[1]);
    await userEvent.keyboard('{Backspace}');
    await waitFor(() => expect(inputs()).toHaveLength(1));
    await waitFor(() => expect(document.activeElement).toBe(inputs()[0]));
  });

  it('keeps a row with text on Backspace', async () => {
    render(<Harness initial={['one', 'ab']} />);
    await ready();
    await userEvent.click(inputs()[1]);
    await userEvent.keyboard('{Backspace}');
    expect(inputs()).toHaveLength(2);
  });

  it('makes the selection bold with the toolbar and stores it as markers', async () => {
    const seen: string[][] = [];
    render(<Harness initial={['Redis caching']} onValue={(next) => seen.push(next)} />);
    await ready();
    await userEvent.click(inputs()[0]);
    await userEvent.keyboard('{Control>}a{/Control}');
    await userEvent.click(screen.getByRole('button', { name: 'Bold' }));
    expect(seen.at(-1)).toEqual(['**Redis caching**']);
  });

  it('makes the selection italic with Ctrl+I', async () => {
    const seen: string[][] = [];
    render(<Harness initial={['40%']} onValue={(next) => seen.push(next)} />);
    await ready();
    await userEvent.click(inputs()[0]);
    await userEvent.keyboard('{Control>}a{/Control}{Control>}i{/Control}');
    expect(seen.at(-1)).toEqual(['*40%*']);
  });

  it('splits pasted multi-line text into rows', async () => {
    render(<Harness />);
    await ready();
    await userEvent.click(inputs()[0]);
    fireEvent.paste(inputs()[0], {
      clipboardData: {
        getData: (type: string) => (type === 'text/plain' ? '- first\n- second\n- 2 * 3' : '')
      }
    });
    await waitFor(() => expect(values()).toEqual(['first', 'second', '2 * 3']));
  });

  it('shows a list that is replaced from outside', async () => {
    const { rerender } = render(<ResponsibilitiesEditor value={['one']} onChange={() => {}} />);
    await ready();
    rerender(<ResponsibilitiesEditor value={['new', '**list**']} onChange={() => {}} />);
    await waitFor(() => expect(values()).toEqual(['new', 'list']));
    rerender(<ResponsibilitiesEditor value={[]} onChange={() => {}} />);
    await waitFor(() => expect(values()).toEqual(['']));
  });

  it('keeps the rows and the focus while the user types', async () => {
    render(<Harness initial={['one', 'two']} />);
    await ready();
    const [, second] = inputs();
    const row = second.closest('[data-row-key]')?.getAttribute('data-row-key');
    await userEvent.click(second);
    await userEvent.keyboard('yz');
    await waitFor(() => expect(values()[1]).toHaveLength(5));
    expect(document.activeElement).toBe(second);
    expect(inputs()[1]).toBe(second);
    expect(second.closest('[data-row-key]')?.getAttribute('data-row-key')).toBe(row);
  });

  it('shows no controls for order, bullets, counter or CV preview', async () => {
    render(<Harness initial={['a', 'b']} />);
    await ready();
    expect(screen.queryByRole('button', { name: /Move responsibility/ })).toBeNull();
    expect(screen.queryByText('•')).toBeNull();
    expect(screen.queryByText('On your CV:')).toBeNull();
    expect(screen.queryByText(/\/300/)).toBeNull();
    expect(screen.queryByText('Maximum 300 characters')).toBeNull();
    expect(screen.queryByText('Maximum 15 responsibilities')).toBeNull();
  });

  it('disables Add and shows the hint at 15 rows, hides it below', async () => {
    const seen: string[][] = [];
    render(
      <Harness
        initial={Array.from({ length: 15 }, (_, i) => `item ${i}`)}
        onValue={(next) => seen.push(next)}
      />
    );
    await ready();
    expect(add().disabled).toBe(true);
    expect(screen.getByText('Maximum 15 responsibilities')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Remove responsibility 1' }));
    expect(seen.at(-1)).toHaveLength(14);
    expect(add().disabled).toBe(false);
    expect(screen.queryByText('Maximum 15 responsibilities')).toBeNull();
  });

  it('caps rows at 300 characters without counting markers', async () => {
    render(<Harness initial={[`**${'x'.repeat(298)}**`]} />);
    await ready();
    expect(screen.queryByText('Maximum 300 characters')).toBeNull();
    await userEvent.click(inputs()[0]);
    await userEvent.keyboard('yz');
    await waitFor(() => expect(inputs()[0].textContent).toHaveLength(300));
    expect(screen.getByText('Maximum 300 characters')).toBeTruthy();
    expect(inputs()[0].getAttribute('aria-invalid')).toBe('true');
  });

  it('cuts a long pasted line to 300 characters and shows the message', async () => {
    render(<Harness />);
    await ready();
    await userEvent.click(inputs()[0]);
    fireEvent.paste(inputs()[0], {
      clipboardData: {
        getData: (type: string) => (type === 'text/plain' ? `${'x'.repeat(400)}\nsecond` : '')
      }
    });
    await waitFor(() => expect(inputs()[0].textContent).toHaveLength(300));
    expect(screen.getByText('Maximum 300 characters')).toBeTruthy();
  });
});
