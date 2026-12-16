import { describe, it, expect } from 'vitest';
import { AGENT_DEFINITIONS, AGENT_IDS } from '../definitions.js';

function def(id: string) {
  const d = AGENT_DEFINITIONS.find((x) => x.id === id);
  if (!d) throw new Error(`missing ${id}`);
  return d;
}

describe('AGENT_DEFINITIONS', () => {
  it('lists every agent id in order', () => {
    expect(AGENT_DEFINITIONS.map((d) => d.id)).toEqual([...AGENT_IDS]);
  });

  it('passes the prompt as the positional message for claude-code and codex', () => {
    expect(def('claude-code').buildArgs('P')).toEqual(['P']);
    expect(def('codex').buildArgs('P')).toEqual(['P']);
  });

  it('uses --prompt for opencode and --interactive for copilot', () => {
    expect(def('opencode').buildArgs('P')).toEqual(['--prompt', 'P']);
    expect(def('copilot').buildArgs('P')).toEqual(['--interactive', 'P']);
  });

  it('only copilot has a version output prefix', () => {
    const withPrefix = AGENT_DEFINITIONS.filter((d) => d.versionOutputPrefix !== undefined);
    expect(withPrefix.map((d) => d.id)).toEqual(['copilot']);
    expect(def('copilot').versionOutputPrefix).toBe('GitHub Copilot CLI ');
  });
});
