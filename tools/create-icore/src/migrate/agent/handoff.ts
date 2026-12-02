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
  /** `git symbolic-ref -q HEAD` (for example `refs/heads/main`), empty when HEAD is detached. */
  branch(projectDir: string): Promise<string>;
  isTreeClean(projectDir: string): Promise<boolean>;
  /** `git status --short --untracked-files=all`: every untracked file, also inside new directories. */
  statusShort(projectDir: string): Promise<string>;
  /** `git diff HEAD --stat` (staged and unstaged together). */
  diffStat(projectDir: string): Promise<string>;
  confirm(message: string): Promise<boolean>;
  /** `git add -A`; may throw (for example a stale index.lock). */
  stageAll(projectDir: string): Promise<void>;
  /** `git commit -m`; may throw (for example a failing hook). */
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

    const subject = `migrate: ${entry.id}`;
    const rerun = 'then re-run `create-icore migrate`.';
    const discard =
      '`git restore .` reverts tracked files but leaves new ones: delete those (or `git clean -fd`)';

    const headBefore = await deps.headSha(projectDir);
    const branchBefore = await deps.branch(projectDir);
    const { exitCode } = await deps.invoke(chosen.agent, buildAgentPrompt(entry), projectDir);

    const branchAfter = await deps.branch(projectDir);
    if (branchAfter !== branchBefore) {
      deps.log(
        `The agent switched branch (${branchBefore || 'detached HEAD'} -> ${branchAfter || 'detached HEAD'}); migrate will not commit on a branch it did not start on, so pausing at "${entry.id}".`,
      );
      deps.log(
        `Next: switch back (\`git switch ${branchBefore.replace(/^refs\/heads\//, '') || '<your branch>'}\`), bring over the work you want to keep, commit it with the subject exactly "${subject}", ${rerun}`,
      );
      return 'paused';
    }

    if ((await deps.headSha(projectDir)) !== headBefore) {
      deps.log(
        `The agent made its own commit(s) instead of leaving the changes for review. Inspect them with \`git log\`; migrate will not treat "${entry.id}" as reviewed, so pausing.`,
      );
      deps.log(
        `Next: to keep the work, the newest commit's subject must be exactly "${subject}": \`git commit --amend -m "${subject}"\`, or add an empty marker commit \`git commit --allow-empty -m "${subject}"\`; ${rerun}`,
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
        deps.log(
          `Next: finish the change and commit it with the subject exactly "${subject}", or discard the edits (${discard}); ${rerun}`,
        );
      } else {
        deps.log(
          `Next: apply the change yourself, commit it with the subject exactly "${subject}" and re-run \`create-icore migrate\`; or re-run straight away to try the agent again.`,
        );
      }
      return 'paused';
    }

    if (await deps.isTreeClean(projectDir)) {
      deps.log(`The agent finished but nothing changed; pausing at "${entry.id}".`);
      deps.log(
        `Next: apply the change yourself, commit it with the subject exactly "${subject}" and re-run \`create-icore migrate\`; or re-run straight away to try the agent again.`,
      );
      return 'paused';
    }

    deps.log(await deps.statusShort(projectDir));
    deps.log(await deps.diffStat(projectDir));
    if (!(await deps.confirm(`Commit these changes as "${subject}"?`))) {
      deps.log('Changes left in the working tree; pausing.');
      deps.log(
        `Next: adjust them and commit with the subject exactly "${subject}", or discard them (${discard}); ${rerun}`,
      );
      return 'paused';
    }

    deps.log(`Committing as \`${subject}\` (project hooks may take a while)…`);
    try {
      await deps.stageAll(projectDir);
    } catch (err) {
      deps.log(
        `Staging failed: ${err instanceof Error ? err.message : String(err)}. The changes are left in the working tree, nothing was staged or committed. Pausing.`,
      );
      deps.log(
        `Next: fix the cause, then \`git add -A\` and \`git commit -m "${subject}"\` (the subject must be exactly that); ${rerun}`,
      );
      return 'paused';
    }
    try {
      await deps.commit(projectDir, subject);
    } catch (err) {
      deps.log(
        `Commit failed: ${err instanceof Error ? err.message : String(err)}. Changes are left STAGED (git add -A already ran); run \`git reset\` if you want to revisit them. Pausing.`,
      );
      deps.log(
        `Next: fix the cause (for example a failing hook), then \`git commit -m "${subject}"\` (the subject must be exactly that); ${rerun}`,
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
    async branch(projectDir) {
      try {
        return (await git(projectDir, ['symbolic-ref', '-q', 'HEAD'])).trim();
      } catch {
        return ''; // exit 1: HEAD is detached
      }
    },
    statusShort: (projectDir) => git(projectDir, ['status', '--short', '--untracked-files=all']),
    diffStat: (projectDir) => git(projectDir, ['diff', 'HEAD', '--stat']),
    async confirm(message) {
      const answer = await p.confirm({ message });
      return answer === true;
    },
    async stageAll(projectDir) {
      await git(projectDir, ['add', '-A']);
    },
    async commit(projectDir, message) {
      await git(projectDir, ['commit', '-m', message]);
    },
    log: (line) => p.log.info(line),
  };
}
