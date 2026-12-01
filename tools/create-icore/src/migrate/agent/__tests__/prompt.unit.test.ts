import { describe, expect, it } from 'vitest';
import type { RegistryEntry } from '../../../migrations/build-registry.js';
import { MAX_PROMPT_BYTES, buildAgentPrompt } from '../prompt.js';

function entry(diff: string): RegistryEntry {
  return {
    id: 'm-001',
    description: 'Rename the foo option',
    diff,
    version: '1.2.3',
    kind: 'ai-prompt',
    affectedGlobs: ['**/*.ts'],
  } as unknown as RegistryEntry;
}

describe('buildAgentPrompt', () => {
  it('contains id, description, diff and the instructions', () => {
    const p = buildAgentPrompt(entry('--- a\n+++ b\n'));
    expect(p).toContain('m-001');
    expect(p).toContain('Rename the foo option');
    expect(p).toContain('--- a\n+++ b\n');
    expect(p).toContain('Do not commit');
    expect(p).toContain('Do not run create-icore');
    expect(p).toMatch(/local customi[sz]ation/);
  });

  it('starts with a letter', () => {
    expect(buildAgentPrompt(entry('x'))).toMatch(/^[A-Za-z]/);
  });

  it('truncates a huge diff within the byte cap, instructions first', () => {
    const p = buildAgentPrompt(entry('x'.repeat(500_000)));
    expect(Buffer.byteLength(p)).toBeLessThanOrEqual(MAX_PROMPT_BYTES);
    expect(p).toMatch(/^[A-Za-z]/);
    expect(p.indexOf('Do not commit')).toBeLessThan(p.indexOf('Migration:'));
    expect(p).toContain('(diff truncated)');
  });

  it('respects the byte cap for multi-byte text', () => {
    const p = buildAgentPrompt(entry('é'.repeat(200_000)));
    expect(Buffer.byteLength(p)).toBeLessThanOrEqual(MAX_PROMPT_BYTES);
    expect(p).toContain('(diff truncated)');
    expect(p).not.toContain('�');
  });
});
