import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { RichText } from './rich-text';

const html = (text: string) =>
  render(
    <p>
      <RichText text={text} />
    </p>
  ).container.innerHTML;

describe('RichText', () => {
  it('renders bold, italic and both as strong and em', () => {
    expect(html('Cut **p95** by *40%* with ***Redis***.')).toBe(
      '<p>Cut <strong>p95</strong> by <em>40%</em> with <strong><em>Redis</em></strong>.</p>'
    );
  });

  it('renders line breaks as br', () => {
    expect(html('one\n**two**\nthree')).toBe('<p>one<br><strong>two</strong><br>three</p>');
  });

  it('prints HTML, links and unmatched markers as text', () => {
    expect(html('<b>x</b> [a](https://x.dev) **open')).toBe(
      '<p>&lt;b&gt;x&lt;/b&gt; [a](https://x.dev) **open</p>'
    );
  });
});
