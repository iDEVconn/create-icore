import { describe, it, expect } from 'vitest';
import { classifyPlan, formatDryRun } from '../dry-run.js';
import type { RegistryEntry } from '../../migrations/build-registry.js';

function entry(id: string, kind: 'codemod' | 'ai-prompt', version = '0.5.0'): RegistryEntry {
  return {
    id,
    kind,
    affectedAxes: [],
    affectedGlobs: [`${id}/**`],
    commitRange: '1234567..89abcde',
    description: `desc ${id}`,
    version,
    diff: '',
  };
}

describe('classifyPlan', () => {
  it('marks applied, first pause, and everything after the pause', () => {
    const plan = [
      entry('a', 'codemod'),
      entry('b', 'ai-prompt'),
      entry('c', 'codemod'),
      entry('d', 'ai-prompt'),
    ];
    const rows = classifyPlan(plan, new Set(['a']));
    expect(rows.map((r) => r.status)).toEqual([
      'applied',
      'would-pause',
      'after-pause',
      'after-pause',
    ]);
  });

  it('marks a lone pending codemod would-run', () => {
    expect(classifyPlan([entry('x', 'codemod')], new Set()).map((r) => r.status)).toEqual([
      'would-run',
    ]);
  });
});

describe('formatDryRun', () => {
  const opts = { currentVersion: '0.1.0', targetVersion: '0.5.0' };

  it('lists id, version, kind, glob and the after-the-pause note', () => {
    const rows = classifyPlan(
      [entry('b', 'ai-prompt', '0.4.0'), entry('c', 'codemod', '0.5.0')],
      new Set(),
    );
    const out = formatDryRun(rows, opts).join('\n');
    for (const s of ['b', '0.4.0', 'ai-prompt', 'b/**', 'c', '0.5.0', 'codemod', 'c/**']) {
      expect(out).toContain(s);
    }
    expect(out).toContain('after the pause: runs once the prompt step is done');
    expect(out).toContain('would pause for an AI prompt');
  });

  it('uses the spec labels for applied and codemod rows', () => {
    const rows = classifyPlan([entry('a', 'codemod'), entry('c', 'codemod')], new Set(['a']));
    const out = formatDryRun(rows, opts).join('\n');
    expect(out).toContain('already applied');
    expect(out).toContain('would run codemod');
  });

  it('ends with the target version and the pending / applied counts', () => {
    const rows = classifyPlan(
      [entry('a', 'codemod'), entry('b', 'ai-prompt'), entry('c', 'codemod')],
      new Set(['a']),
    );
    const lines = formatDryRun(rows, opts);
    expect(lines.at(-1)).toBe('Target 0.5.0: 2 pending, 1 already applied.');
  });

  it('shows the agent on the would-pause row', () => {
    const rows = classifyPlan([entry('b', 'ai-prompt')], new Set());
    expect(formatDryRun(rows, { ...opts, agent: 'claude-code' }).join('\n')).toContain(
      'would hand to claude-code',
    );
    expect(formatDryRun(rows, opts).join('\n')).not.toContain('claude-code');
  });

  it('reports an empty plan as already up to date', () => {
    const lines = formatDryRun([], opts);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('Already up to date');
  });
});
