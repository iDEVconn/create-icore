import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import * as p from '@clack/prompts';
import type { RegistryEntry } from '../../migrations/build-registry.js';
import type { AiPromptOutcome } from '../run.js';
import type { InstalledAgent } from './detect.js';
import { invokeAgent, type InvokeResult } from './invoke.js';
import { buildAgentPrompt } from './prompt.js';
import type { AgentSelection } from './select.js';

const execFileAsync = promisify(execFile);

export interface HandoffDeps {
  invoke(agent: InstalledAgent, prompt: string, projectDir: string): Promise<InvokeResult>;
  /** `git rev-parse HEAD`. */
  headSha(projectDir: string): Promise<string>;
  isTreeClean(projectDir: string): Promise<boolean>;
  /** `git status --short`, includes untracked files. */
  statusShort(projectDir: string): Promise<string>;
  /** `git diff HEAD --stat` (staged and unstaged together). */
  diffStat(projectDir: string): Promise<string>;
  confirm(message: string): Promise<boolean>;
  /** `git add -A` + `git commit`; may throw (for example a failing hook). */
  commit(projectDir: string, message: string): Promise<void>;
  log(line: string): void;
}

export function createAiPromptHandler(opts: {
  projectDir: string;
  select(): Promise<AgentSelection>;
  deps: HandoffDeps;
  printInstructions(entry: RegistryEntry): void;
}): (entry: RegistryEntry) => Promise<AiPromptOutcome> {
  const { projectDir, deps } = opts;
  let selection: Promise<AgentSelection> | undefined;

  return async (entry) => {
    selection ??= opts.select();
    const chosen = await selection;
    if (chosen.kind === 'none') {
      opts.printInstructions(entry);
      return 'paused';
    }

    const headBefore = await deps.headSha(projectDir);
    const { exitCode } = await deps.invoke(chosen.agent, buildAgentPrompt(entry), projectDir);

    if ((await deps.headSha(projectDir)) !== headBefore) {
      deps.log(
        `The agent made its own commit(s) instead of leaving the changes for review. Inspect them with \`git log\`; migrate will not treat "${entry.id}" as reviewed, so pausing.`,
      );
      return 'paused';
    }

    if (exitCode !== 0) {
      deps.log(
        `The agent ended ${exitCode === null ? 'on a signal' : `with exit code ${exitCode}`}; pausing at "${entry.id}".`,
      );
      if (!(await deps.isTreeClean(projectDir))) {
        deps.log(await deps.statusShort(projectDir));
        deps.log('The agent left changes behind; the next run will refuse a dirty tree.');
      }
      return 'paused';
    }

    if (await deps.isTreeClean(projectDir)) {
      deps.log(`The agent finished but nothing changed; pausing at "${entry.id}".`);
      return 'paused';
    }

    deps.log(await deps.statusShort(projectDir));
    deps.log(await deps.diffStat(projectDir));
    if (!(await deps.confirm(`Commit these changes as "migrate: ${entry.id}"?`))) {
      deps.log('Changes left in the working tree; pausing.');
      return 'paused';
    }

    try {
      await deps.commit(projectDir, `migrate: ${entry.id}`);
    } catch (err) {
      deps.log(
        `Commit failed: ${err instanceof Error ? err.message : String(err)}. Changes are left STAGED (git add -A already ran); run \`git reset\` if you want to revisit them. Pausing.`,
      );
      return 'paused';
    }
    return 'applied';
  };
}

async function git(cwd: string, args: string[]): Promise<string> {
  const { stdout } = await execFileAsync('git', args, { cwd });
  return stdout;
}

export function createHandoffDeps(): HandoffDeps {
  return {
    invoke: invokeAgent,
    async headSha(projectDir) {
      return (await git(projectDir, ['rev-parse', 'HEAD'])).trim();
    },
    async isTreeClean(projectDir) {
      return (await git(projectDir, ['status', '--porcelain'])).trim().length === 0;
    },
    statusShort: (projectDir) => git(projectDir, ['status', '--short']),
    diffStat: (projectDir) => git(projectDir, ['diff', 'HEAD', '--stat']),
    async confirm(message) {
      const answer = await p.confirm({ message });
      return answer === true;
    },
    async commit(projectDir, message) {
      await git(projectDir, ['add', '-A']);
      await git(projectDir, ['commit', '-m', message]);
    },
    log: (line) => p.log.info(line),
  };
}
