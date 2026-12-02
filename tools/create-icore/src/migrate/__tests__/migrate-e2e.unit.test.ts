import { describe, it, expect } from 'vitest';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { computePlan } from '../plan.js';
import { runMigrate } from '../run.js';
import { createMigrateDeps } from '../migrate-deps.js';
import { runMigrateCli } from '../migrate-cli.js';
import { createHandoffDeps } from '../agent/handoff.js';
import { chmod } from 'node:fs/promises';
import type { InstalledAgent } from '../agent/detect.js';
import type { RegistryFile } from '../../migrations/build-registry.js';

const execFileAsync = promisify(execFile);

async function git(cwd: string, args: string[]): Promise<void> {
  await execFileAsync('git', args, { cwd });
}

async function gitLogSubjects(cwd: string): Promise<string[]> {
  const { stdout } = await execFileAsync('git', ['log', '--format=%s'], { cwd });
  return stdout.split('\n').filter((l) => l.length > 0);
}

describe('migrate end-to-end (real git, pause + resume)', () => {
  it('applies a codemod, pauses at an ai-prompt entry, then completes on a second run after the user commits manually', async () => {
    const projectDir = await mkdtemp(join(tmpdir(), 'icore-migrate-e2e-proj-'));
    const packageRoot = await mkdtemp(join(tmpdir(), 'icore-migrate-e2e-pkgroot-'));

    try {
      await git(projectDir, ['init', '-q']);
      await git(projectDir, ['config', 'user.email', 'test@example.com']);
      await git(projectDir, ['config', 'user.name', 'Test']);
      await writeFile(
        join(projectDir, 'blueprint.json'),
        JSON.stringify({ schemaVersion: 1, generatorVersion: '0.1.0', ui: 'mui' }, null, 2) + '\n',
      );
      await git(projectDir, ['add', '-A']);
      await git(projectDir, ['commit', '-q', '-m', 'init']);

      await mkdir(join(packageRoot, 'dist', 'migrations', 'codemods'), { recursive: true });
      await writeFile(
        join(packageRoot, 'dist', 'migrations', 'codemods', 'bump-a-value.js'),
        `import { writeFile } from 'node:fs/promises';\n` +
          `import { join } from 'node:path';\n` +
          `export default async function (projectDir) {\n` +
          `  await writeFile(join(projectDir, 'bumped.txt'), 'yes');\n` +
          `}\n`,
      );

      const registry: RegistryFile = {
        entries: [
          {
            id: 'bump-a-value',
            kind: 'codemod',
            affectedAxes: ['ui:mui'],
            affectedGlobs: ['x/**'],
            commitRange: '1234567..89abcde',
            description: 'Bump a value',
            version: '0.2.0',
            diff: '',
          },
          {
            id: 'manual-fix',
            kind: 'ai-prompt',
            affectedAxes: ['ui:mui'],
            affectedGlobs: ['y/**'],
            commitRange: '89abcde..fedcba9',
            description: 'A change requiring judgment',
            version: '0.3.0',
            diff: '--- a/y/thing.ts\n+++ b/y/thing.ts\n',
          },
        ],
      };

      const deps = createMigrateDeps({ packageRoot });
      const plan1 = computePlan(registry, '0.1.0', '0.3.0', { ui: 'mui' });
      let pausedEntry: { id: string } | null = null;
      const result1 = await runMigrate(projectDir, plan1, '0.3.0', deps, (entry) => {
        pausedEntry = entry;
      });

      expect(result1).toBe('paused');
      expect(pausedEntry?.id).toBe('manual-fix');
      expect(await readFile(join(projectDir, 'bumped.txt'), 'utf8')).toBe('yes');
      expect(await gitLogSubjects(projectDir)).toContain('migrate: bump-a-value');
      const blueprintAfterPause = JSON.parse(
        await readFile(join(projectDir, 'blueprint.json'), 'utf8'),
      );
      expect(blueprintAfterPause.generatorVersion).toBe('0.1.0'); // not bumped yet

      // Simulate the user applying the ai-prompt entry through their own agent.
      await writeFile(join(projectDir, 'manual-change.txt'), 'done by hand');
      await git(projectDir, ['add', '-A']);
      await git(projectDir, ['commit', '-q', '-m', 'migrate: manual-fix']);

      const plan2 = computePlan(registry, '0.1.0', '0.3.0', { ui: 'mui' });
      const result2 = await runMigrate(projectDir, plan2, '0.3.0', deps, () => {
        throw new Error('should not pause again — both entries are already applied');
      });

      expect(result2).toBe('completed');
      const blueprintAfterComplete = JSON.parse(
        await readFile(join(projectDir, 'blueprint.json'), 'utf8'),
      );
      expect(blueprintAfterComplete.generatorVersion).toBe('0.3.0');
      expect(await gitLogSubjects(projectDir)).toContain('migrate: bump generatorVersion to 0.3.0');
    } finally {
      await rm(projectDir, { recursive: true, force: true });
      await rm(packageRoot, { recursive: true, force: true });
    }
  });
});

describe('migrate --agent hand-off (real git, fake agent)', () => {
  async function fixture(agentBody: string) {
    const projectDir = await mkdtemp(join(tmpdir(), 'icore-handoff-proj-'));
    const packageRoot = await mkdtemp(join(tmpdir(), 'icore-handoff-pkg-'));
    await git(projectDir, ['init', '-q']);
    await git(projectDir, ['config', 'user.email', 'test@example.com']);
    await git(projectDir, ['config', 'user.name', 'Test']);
    await writeFile(
      join(projectDir, 'blueprint.json'),
      JSON.stringify({ schemaVersion: 1, generatorVersion: '0.1.0', ui: 'mui' }, null, 2) + '\n',
    );
    await git(projectDir, ['add', '-A']);
    await git(projectDir, ['commit', '-q', '-m', 'init']);
    await mkdir(join(packageRoot, 'migrations'), { recursive: true });
    const registry: RegistryFile = {
      entries: [
        {
          id: 'manual-fix',
          kind: 'ai-prompt',
          affectedAxes: ['ui:mui'],
          affectedGlobs: ['y/**'],
          commitRange: '89abcde..fedcba9',
          description: 'A change requiring judgment',
          version: '0.2.0',
          diff: '',
        },
      ],
    };
    await writeFile(join(packageRoot, 'migrations', 'registry.json'), JSON.stringify(registry));
    const script = join(projectDir, '..', `fake-agent-${Date.now()}-${Math.random()}.sh`);
    await writeFile(script, `#!/bin/sh\n${agentBody}\n`);
    await chmod(script, 0o755);
    const agent = {
      def: { id: 'claude-code', displayName: 'Fake', binary: 'fake', buildArgs: () => [] },
      path: script,
    } as unknown as InstalledAgent;
    return { projectDir, packageRoot, script, agent };
  }

  async function run(f: Awaited<ReturnType<typeof fixture>>) {
    await runMigrateCli([], f.projectDir, f.packageRoot, {
      select: async () => ({ kind: 'agent', agent: f.agent }),
      handoff: { ...createHandoffDeps(), confirm: async () => true },
    });
  }

  it('commits the agent change as `migrate: <id>` and bumps generatorVersion', async () => {
    const f = await fixture('echo hi > changed.txt');
    try {
      await run(f);
      const subjects = await gitLogSubjects(f.projectDir);
      expect(subjects).toContain('migrate: manual-fix');
      expect(subjects).toContain('migrate: bump generatorVersion to 0.2.0');
      const { stdout } = await execFileAsync(
        'git',
        ['show', '--name-only', '--format=%s', 'HEAD~1'],
        { cwd: f.projectDir },
      );
      expect(stdout).toContain('changed.txt');
      const bp = JSON.parse(await readFile(join(f.projectDir, 'blueprint.json'), 'utf8'));
      expect(bp.generatorVersion).toBe('0.2.0');
    } finally {
      await rm(f.projectDir, { recursive: true, force: true });
      await rm(f.packageRoot, { recursive: true, force: true });
      await rm(f.script, { force: true });
    }
  });

  it('leaves no commit and no version bump when the agent changes nothing', async () => {
    const f = await fixture('true');
    try {
      await run(f);
      expect(await gitLogSubjects(f.projectDir)).toEqual(['init']);
      const bp = JSON.parse(await readFile(join(f.projectDir, 'blueprint.json'), 'utf8'));
      expect(bp.generatorVersion).toBe('0.1.0');
    } finally {
      await rm(f.projectDir, { recursive: true, force: true });
      await rm(f.packageRoot, { recursive: true, force: true });
      await rm(f.script, { force: true });
    }
  });

  it('pauses and does not commit when the agent commits on its own', async () => {
    const f = await fixture(
      'echo hi > changed.txt\ngit add -A\ngit commit -q -m "agent own commit"',
    );
    try {
      await run(f);
      const subjects = await gitLogSubjects(f.projectDir);
      expect(subjects).toContain('agent own commit');
      expect(subjects).not.toContain('migrate: manual-fix');
      const bp = JSON.parse(await readFile(join(f.projectDir, 'blueprint.json'), 'utf8'));
      expect(bp.generatorVersion).toBe('0.1.0');
    } finally {
      await rm(f.projectDir, { recursive: true, force: true });
      await rm(f.packageRoot, { recursive: true, force: true });
      await rm(f.script, { force: true });
    }
  });
});
