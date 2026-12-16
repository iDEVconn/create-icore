import * as p from '@clack/prompts';
import type { AgentId } from './definitions.js';
import { createDetectDeps, detectInstalledAgents, type InstalledAgent } from './detect.js';

export type NoAgentReason =
  'disabled' | 'no-tty' | 'unsupported-platform' | 'none-installed' | 'declined';

export type AgentSelection =
  { kind: 'none'; reason: NoAgentReason } | { kind: 'agent'; agent: InstalledAgent };

export interface SelectDeps {
  isInteractive: boolean;
  platform: NodeJS.Platform;
  detect(): Promise<InstalledAgent[]>;
  choose(agents: InstalledAgent[]): Promise<InstalledAgent | null>;
}

const NEEDS_TERMINAL =
  'Launching an agent needs an interactive terminal on a supported platform (not Windows).';

export async function selectAgent(
  flag: AgentId | false | undefined,
  deps: SelectDeps,
): Promise<AgentSelection> {
  if (flag === false) return { kind: 'none', reason: 'disabled' };

  const unsupported = deps.platform === 'win32';
  if (unsupported || !deps.isInteractive) {
    if (flag !== undefined) throw new Error(`--agent=${flag}: ${NEEDS_TERMINAL}`);
    return { kind: 'none', reason: unsupported ? 'unsupported-platform' : 'no-tty' };
  }

  const installed = await deps.detect();

  if (flag !== undefined) {
    const agent = installed.find((a) => a.def.id === flag);
    if (!agent) throw new Error(`--agent=${flag}: agent is not installed or not usable.`);
    return { kind: 'agent', agent };
  }

  if (installed.length === 0) return { kind: 'none', reason: 'none-installed' };
  const chosen = await deps.choose(installed);
  return chosen ? { kind: 'agent', agent: chosen } : { kind: 'none', reason: 'declined' };
}

export function createSelectDeps(): SelectDeps {
  return {
    isInteractive: Boolean(process.stdin.isTTY && process.stdout.isTTY),
    platform: process.platform,
    detect: () => detectInstalledAgents(createDetectDeps()),
    async choose(agents) {
      const answer = await p.select<InstalledAgent | null>({
        message: 'Hand the migration to a coding agent?',
        options: [
          ...agents.map((a) => ({ value: a as InstalledAgent | null, label: a.def.displayName })),
          { value: null, label: 'No, print the instructions' },
        ],
      });
      return p.isCancel(answer) ? null : answer;
    },
  };
}
