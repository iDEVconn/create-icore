import { describe, expect, it } from 'vitest';
import { parseEnv } from '../checks/env-parse.js';

describe('parseEnv', () => {
  it('parses quotes, export, comments, CRLF and = in values', () => {
    const m = parseEnv('A=1\r\nB="x y"\nC=\'q\'\nexport D=4\n# c\n\nE=https://h?a=b&c=d\nF=\n');
    expect(m.get('A')).toBe('1');
    expect(m.get('B')).toBe('x y');
    expect(m.get('C')).toBe('q');
    expect(m.get('D')).toBe('4');
    expect(m.get('E')).toBe('https://h?a=b&c=d');
    expect(m.get('F')).toBe('');
    expect([...m.keys()].some((k) => k.startsWith('#'))).toBe(false);
    expect(m.size).toBe(6);
  });
});
