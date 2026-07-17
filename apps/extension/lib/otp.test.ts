import { describe, expect, it } from 'vitest';
import { generateTotp, secondsRemaining } from './otp';

describe('generateTotp', () => {
  const base = {
    secret: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ',
    algorithm: 'SHA1' as const,
    digits: 8 as const,
    period: 30,
  };

  it.each([
    [59, '94287082'],
    [1_111_111_109, '07081804'],
    [1_111_111_111, '14050471'],
    [1_234_567_890, '89005924'],
    [2_000_000_000, '69279037'],
  ])('passes the RFC 6238 SHA-1 vector at %i', async (seconds, expected) => {
    await expect(generateTotp(base, seconds * 1000)).resolves.toBe(expected);
  });

  it('reports the remaining seconds in a period', () => {
    expect(secondsRemaining(30, 29_000)).toBe(1);
    expect(secondsRemaining(30, 30_000)).toBe(30);
  });
});
