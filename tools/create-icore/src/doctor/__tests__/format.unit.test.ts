import { describe, expect, it } from 'vitest';
import { exitCodeFor, formatReport } from '../format.js';
import type { CheckResult } from '../types.js';

const ok: CheckResult = { id: 'a', level: 'ok', message: 'fine' };
const warn: CheckResult = { id: 'b', level: 'warn', message: 'hmm', hint: 'do x' };
const err: CheckResult = { id: 'c', level: 'error', message: 'bad', hint: 'do y' };

describe('formatReport', () => {
  it('groups by level with the hint on the next line', () => {
    const lines = formatReport([ok, warn, err], false);
    expect(lines).toEqual([
      'ERROR c: bad',
      '      do y',
      'WARN  b: hmm',
      '      do x',
      'OK    a: fine',
    ]);
  });
});

describe('exitCodeFor', () => {
  it('is 0 for empty and warn-only, 1 with an error', () => {
    expect(exitCodeFor([])).toBe(0);
    expect(exitCodeFor([ok, warn])).toBe(0);
    expect(exitCodeFor([warn, err])).toBe(1);
  });
});
