import { describe, expect, it, vi } from 'vitest';
import { AGENT_DEFINITIONS } from '../definitions.js';
import type { InstalledAgent } from '../detect.js';
import { selectAgent, type SelectDeps } from '../select.js';

const claude: InstalledAgent = { def: AGENT_DEFINITIONS[0]!, path: '/bin/claude' };
const codex: InstalledAgent = { def: AGENT_DEFINITIONS[1]!, path: '/bin/codex' };

function makeDeps(over: Partial<SelectDeps> = {}) {
  const detect = vi.fn(async () => [claude, codex]);
  const choose = vi.fn(
    async (agents: InstalledAgent[]): Promise<InstalledAgent | null> => agents[0] ?? null,
  );
  const deps: SelectDeps = {
    isInteractive: true,
    platform: 'linux',
    detect,
    choose,
    ...over,
  };
  return { deps, detect, choose };
}

describe('selectAgent', () => {
  it('returns none/disabled for flag false without detecting or prompting', async () => {
    const { deps, detect, choose } = makeDeps();
    await expect(selectAgent(false, deps)).resolves.toEqual({ kind: 'none', reason: 'disabled' });
    expect(detect).not.toHaveBeenCalled();
    expect(choose).not.toHaveBeenCalled();
  });

  it('returns none/no-tty when unset and not interactive', async () => {
    const { deps } = makeDeps({ isInteractive: false });
    await expect(selectAgent(undefined, deps)).resolves.toEqual({ kind: 'none', reason: 'no-tty' });
  });

  it('returns none/unsupported-platform on win32 when unset', async () => {
    const { deps } = makeDeps({ platform: 'win32' });
    await expect(selectAgent(undefined, deps)).resolves.toEqual({
      kind: 'none',
      reason: 'unsupported-platform',
    });
  });

  it('rejects an explicit agent when not interactive', async () => {
    const { deps } = makeDeps({ isInteractive: false });
    await expect(selectAgent('codex', deps)).rejects.toThrow(/interactive terminal/);
  });

  it('rejects an explicit agent on win32', async () => {
    const { deps } = makeDeps({ platform: 'win32' });
    await expect(selectAgent('codex', deps)).rejects.toThrow(/interactive terminal/);
  });

  it('rejects an explicit agent that is not detected', async () => {
    const { deps } = makeDeps({ detect: vi.fn(async () => [claude]) });
    await expect(selectAgent('codex', deps)).rejects.toThrow(/not installed or not usable/);
  });

  it('returns a detected explicit agent without prompting', async () => {
    const { deps, choose } = makeDeps();
    await expect(selectAgent('claude-code', deps)).resolves.toEqual({
      kind: 'agent',
      agent: claude,
    });
    expect(choose).not.toHaveBeenCalled();
  });

  it('returns none/none-installed when unset and nothing detected', async () => {
    const { deps, choose } = makeDeps({ detect: vi.fn(async () => []) });
    await expect(selectAgent(undefined, deps)).resolves.toEqual({
      kind: 'none',
      reason: 'none-installed',
    });
    expect(choose).not.toHaveBeenCalled();
  });

  it('returns the agent the user chooses', async () => {
    const choose = vi.fn(async () => codex);
    const { deps } = makeDeps({ choose });
    await expect(selectAgent(undefined, deps)).resolves.toEqual({ kind: 'agent', agent: codex });
    expect(choose).toHaveBeenCalledWith([claude, codex]);
  });

  it('returns none/declined when the user declines', async () => {
    const { deps } = makeDeps({ choose: vi.fn(async () => null) });
    await expect(selectAgent(undefined, deps)).resolves.toEqual({
      kind: 'none',
      reason: 'declined',
    });
  });
});
