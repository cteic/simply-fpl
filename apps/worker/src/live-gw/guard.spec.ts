import { describe, expect, it } from 'vitest';

import { constantTimeEqual } from './guard';

describe('constantTimeEqual', () => {
  it('accepts two equal strings', () => {
    expect(constantTimeEqual('s3cret-value', 's3cret-value')).toBe(true);
  });

  it('refuses a string that differs in one character', () => {
    expect(constantTimeEqual('s3cret-value', 's3cret-valuf')).toBe(false);
  });

  it('refuses a prefix of the expected string', () => {
    expect(constantTimeEqual('s3cret', 's3cret-value')).toBe(false);
  });

  it('refuses a string that only starts with the expected string', () => {
    expect(constantTimeEqual('s3cret-value-and-more', 's3cret-value')).toBe(false);
  });

  it('refuses an empty string against a value', () => {
    expect(constantTimeEqual('', 's3cret-value')).toBe(false);
  });
});
