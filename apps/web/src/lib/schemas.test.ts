import { describe, expect, it } from 'vitest';

import { emailSchema, phoneSchema } from './schemas';

describe('emailSchema', () => {
  it.each(['jane@example.com', ' jane+cv@mail.example.co '])('accepts %s', (value) => {
    expect(emailSchema.safeParse(value).success).toBe(true);
  });

  it.each(['jane', 'jane@', '@example.com', 'jane@example', 'jane @example.com'])(
    'rejects %s',
    (value) => {
      expect(emailSchema.safeParse(value).success).toBe(false);
    }
  );
});

describe('phoneSchema', () => {
  it.each(['+51 999 888 777', '999888777', '+1 416 555 0100', ' 12 34 '])('accepts %s', (value) => {
    expect(phoneSchema.safeParse(value).success).toBe(true);
  });

  it.each(['+51a6dsasd', '999-888-777', '(416) 555', '51+999', '++51', '+', '   +  '])(
    'rejects %s',
    (value) => {
      expect(phoneSchema.safeParse(value).success).toBe(false);
    }
  );
});
