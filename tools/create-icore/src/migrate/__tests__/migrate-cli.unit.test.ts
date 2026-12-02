import { describe, it, expect, vi } from 'vitest';
import * as p from '@clack/prompts';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { runMigrateCli } from '../migrate-cli.js';
import type { RegistryEntry, RegistryFile } from '../../migrations/build-registry.js';
import type { HandoffDeps } from '../agent/handoff.js';
import type { InstalledAgent } from '../agent/detect.js';

vi.mock('@clack/prompts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@clack/prompts')>();
  return { ...actual, outro: vi.fn(), log: { ...actual.log, info: vi.fn() } };
});

const execFileAsync = promisify(execFile);

async function git(cwd: string, args: string[]): Promise<void> {
  await execFileAsync('git', args, { cwd });
}

describe('runMigrateCli', () => {
  it('resolves --to=latest to the highest registry version instead of crashing on the literal string', async () => {
    const projectDir = await mkdtemp(join(tmpdir(), 'icore-migrate-cli-proj-'));
    const packageRoot = await mkdtemp(join(tmpdir(), 'icore-migrate-cli-pkgroot-'));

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

      // Real registry fixture, mirroring what loadRegistry() reads from
      // <packageRoot>/migrations/registry.json.
      const registry: RegistryFile = {
        entries: [
          {
            id: 'bump-a-value',
            kind: 'codemod',
            affectedAxes: ['ui:mui'],
            affectedGlobs: ['x/**'],
            commitRange: '1234567..89abcde',
            description: 'Bump a value',
            version: '0.5.0',
            diff: '',
          },
        ],
      };
      await mkdir(join(packageRoot, 'migrations'), { recursive: true });
      await writeFile(
        join(packageRoot, 'migrations', 'registry.json'),
        JSON.stringify(registry, null, 2) + '\n',
      );

      await mkdir(join(packageRoot, 'dist', 'migrations', 'codemods'), { recursive: true });
      await writeFile(
        join(packageRoot, 'dist', 'migrations', 'codemods', 'bump-a-value.js'),
        `import { writeFile } from 'node:fs/promises';\n` +
          `import { join } from 'node:path';\n` +
          `export default async function (projectDir) {\n` +
          `  await writeFile(join(projectDir, 'bumped.txt'), 'yes');\n` +
          `}\n`,
      );

      await expect(
        runMigrateCli(['--to=latest'], projectDir, packageRoot),
      ).resolves.toBeUndefined();

      const blueprintAfter = JSON.parse(await readFile(join(projectDir, 'blueprint.json'), 'utf8'));
      // '--to=latest' must resolve via highestVersion(registry), i.e. '0.5.0' —
      // not be passed through to semver.lte() as the literal string 'latest'.
      expect(blueprintAfter.generatorVersion).toBe('0.5.0');
    } finally {
      await rm(projectDir, { recursive: true, force: true });
      await rm(packageRoot, { recursive: true, force: true });
    }
  });

  it('--dry-run on a dirty tree writes nothing, commits nothing and runs no codemod', async () => {
    const projectDir = await mkdtemp(join(tmpdir(), 'icore-migrate-dry-proj-'));
    const packageRoot = await mkdtemp(join(tmpdir(), 'icore-migrate-dry-pkgroot-'));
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
      await writeFile(join(projectDir, 'dirty.txt'), 'uncommitted');
      const registry: RegistryFile = {
        entries: [
          {
            id: 'dry-step',
            kind: 'codemod',
            affectedAxes: ['ui:mui'],
            affectedGlobs: ['x/**'],
            commitRange: '1234567..89abcde',
            description: 'dry step',
            version: '0.5.0',
            diff: '',
          },
        ],
      };
      await mkdir(join(packageRoot, 'migrations'), { recursive: true });
      await writeFile(
        join(packageRoot, 'migrations', 'registry.json'),
        JSON.stringify(registry) + '\n',
      );
      await mkdir(join(packageRoot, 'dist', 'migrations', 'codemods'), { recursive: true });
      await writeFile(
        join(packageRoot, 'dist', 'migrations', 'codemods', 'dry-step.js'),
        `import { writeFile } from 'node:fs/promises';\n` +
          `import { join } from 'node:path';\n` +
          `export default async function (projectDir) {\n` +
          `  await writeFile(join(projectDir, 'ran.txt'), 'yes');\n` +
          `}\n`,
      );
      const head = async () =>
        (await execFileAsync('git', ['rev-parse', 'HEAD'], { cwd: projectDir })).stdout;
      const headBefore = await head();
      const bpBefore = await readFile(join(projectDir, 'blueprint.json'), 'utf8');

      await expect(runMigrateCli(['--dry-run'], projectDir, packageRoot)).resolves.toBeUndefined();

      expect(await head()).toBe(headBefore);
      expect(await readFile(join(projectDir, 'blueprint.json'), 'utf8')).toBe(bpBefore);
      await expect(readFile(join(projectDir, 'ran.txt'), 'utf8')).rejects.toThrow();
    } finally {
      await rm(projectDir, { recursive: true, force: true });
      await rm(packageRoot, { recursive: true, force: true });
    }
  });

  describe('api axis', () => {
    async function migrateWith(
      blueprintExtra: Record<string, string>,
      axis: string,
    ): Promise<boolean> {
      const projectDir = await mkdtemp(join(tmpdir(), 'icore-migrate-api-proj-'));
      const packageRoot = await mkdtemp(join(tmpdir(), 'icore-migrate-api-pkgroot-'));
      try {
        await git(projectDir, ['init', '-q']);
        await git(projectDir, ['config', 'user.email', 'test@example.com']);
        await git(projectDir, ['config', 'user.name', 'Test']);
        await writeFile(
          join(projectDir, 'blueprint.json'),
          JSON.stringify({ schemaVersion: 1, generatorVersion: '0.1.0', ...blueprintExtra }) + '\n',
        );
        await git(projectDir, ['add', '-A']);
        await git(projectDir, ['commit', '-q', '-m', 'init']);
        const registry: RegistryFile = {
          entries: [
            {
              id: 'api-step',
              kind: 'codemod',
              affectedAxes: [axis],
              affectedGlobs: ['x/**'],
              commitRange: '1234567..89abcde',
              description: 'api step',
              version: '0.5.0',
              diff: '',
            },
          ],
        };
        await mkdir(join(packageRoot, 'migrations'), { recursive: true });
        await writeFile(
          join(packageRoot, 'migrations', 'registry.json'),
          JSON.stringify(registry) + '\n',
        );
        await mkdir(join(packageRoot, 'dist', 'migrations', 'codemods'), { recursive: true });
        await writeFile(
          join(packageRoot, 'dist', 'migrations', 'codemods', 'api-step.js'),
          `import { writeFile } from 'node:fs/promises';\n` +
            `import { join } from 'node:path';\n` +
            `export default async function (projectDir) {\n` +
            `  await writeFile(join(projectDir, 'ran.txt'), 'yes');\n` +
            `}\n`,
        );
        await runMigrateCli(['--to=latest'], projectDir, packageRoot);
        return await readFile(join(projectDir, 'ran.txt'), 'utf8').then(
          () => true,
          () => false,
        );
      } finally {
        await rm(projectDir, { recursive: true, force: true });
        await rm(packageRoot, { recursive: true, force: true });
      }
    }

    it('applies an api:graphql migration to a project whose blueprint records api=graphql', async () => {
      expect(await migrateWith({ api: 'graphql' }, 'api:graphql')).toBe(true);
    });

    it('skips an api:graphql migration for api=rest', async () => {
      expect(await migrateWith({ api: 'rest' }, 'api:graphql')).toBe(false);
    });

    it('treats a blueprint without api (older project) as rest', async () => {
      expect(await migrateWith({}, 'api:rest')).toBe(true);
      expect(await migrateWith({}, 'api:graphql')).toBe(false);
    });
  });

  describe('agent selection and the pause outro', () => {
    const codemod: RegistryEntry = {
      id: 'step-codemod',
      kind: 'codemod',
      affectedAxes: ['ui:mui'],
      affectedGlobs: ['x/**'],
      commitRange: '1234567..89abcde',
      description: 'codemod step',
      version: '0.4.0',
      diff: '',
    };
    const prompt: RegistryEntry = {
      ...codemod,
      id: 'step-prompt',
      kind: 'ai-prompt',
      version: '0.5.0',
    };

    async function fixture(entries: RegistryEntry[]) {
      const projectDir = await mkdtemp(join(tmpdir(), 'icore-migrate-sel-proj-'));
      const packageRoot = await mkdtemp(join(tmpdir(), 'icore-migrate-sel-pkgroot-'));
      await git(projectDir, ['init', '-q']);
      await git(projectDir, ['config', 'user.email', 'test@example.com']);
      await git(projectDir, ['config', 'user.name', 'Test']);
      await writeFile(
        join(projectDir, 'blueprint.json'),
        JSON.stringify({ schemaVersion: 1, generatorVersion: '0.1.0', ui: 'mui' }) + '\n',
      );
      await git(projectDir, ['add', '-A']);
      await git(projectDir, ['commit', '-q', '-m', 'init']);
      await mkdir(join(packageRoot, 'migrations'), { recursive: true });
      await writeFile(
        join(packageRoot, 'migrations', 'registry.json'),
        JSON.stringify({ entries }) + '\n',
      );
      await mkdir(join(packageRoot, 'dist', 'migrations', 'codemods'), { recursive: true });
      await writeFile(
        join(packageRoot, 'dist', 'migrations', 'codemods', 'step-codemod.js'),
        `import { writeFile } from 'node:fs/promises';\n` +
          `import { join } from 'node:path';\n` +
          `export default async function (projectDir) {\n` +
          `  await writeFile(join(projectDir, 'ran.txt'), 'yes');\n` +
          `}\n`,
      );
      const head = async () =>
        (await execFileAsync('git', ['rev-parse', 'HEAD'], { cwd: projectDir })).stdout;
      const cleanup = async () => {
        await rm(projectDir, { recursive: true, force: true });
        await rm(packageRoot, { recursive: true, force: true });
      };
      return { projectDir, packageRoot, head, cleanup };
    }

    const ran = (dir: string) =>
      readFile(join(dir, 'ran.txt'), 'utf8').then(
        () => true,
        () => false,
      );

    it('--agent=<id> that is not usable rejects before any codemod runs or commits', async () => {
      const f = await fixture([codemod, prompt]);
      try {
        const headBefore = await f.head();
        const select = vi.fn(async () => {
          throw new Error('--agent=codex: agent is not installed or not usable.');
        });
        await expect(
          runMigrateCli(['--agent=codex'], f.projectDir, f.packageRoot, { select }),
        ).rejects.toThrow(/not installed/);
        expect(await ran(f.projectDir)).toBe(false);
        expect(await f.head()).toBe(headBefore);
      } finally {
        await f.cleanup();
      }
    });

    it('--agent=<id> with only codemods pending selects nothing and does not fail', async () => {
      const f = await fixture([codemod]);
      try {
        const select = vi.fn(async () => {
          throw new Error('should not be called');
        });
        await runMigrateCli(['--agent=codex'], f.projectDir, f.packageRoot, { select });
        expect(select).not.toHaveBeenCalled();
        expect(await ran(f.projectDir)).toBe(true);
      } finally {
        await f.cleanup();
      }
    });

    it('selects once and points the outro to the instructions when none were handed off', async () => {
      const f = await fixture([codemod, prompt]);
      try {
        vi.mocked(p.outro).mockClear();
        const select = vi.fn(async () => ({ kind: 'none' as const, reason: 'declined' as const }));
        await runMigrateCli(['--agent=codex'], f.projectDir, f.packageRoot, { select });
        expect(select).toHaveBeenCalledTimes(1);
        expect(String(vi.mocked(p.outro).mock.calls.at(-1)?.[0])).toContain(
          'see instructions above',
        );
      } finally {
        await f.cleanup();
      }
    });

    it('after an agent pause the outro points to the notes, not to instructions', async () => {
      const f = await fixture([codemod, prompt]);
      try {
        vi.mocked(p.outro).mockClear();
        const agent = { def: { id: 'codex' }, path: '/bin/codex' } as unknown as InstalledAgent;
        const handoff: HandoffDeps = {
          invoke: vi.fn(async () => ({ exitCode: 0 })),
          headSha: vi.fn(async () => 'same'),
          branch: vi.fn(async () => 'refs/heads/main'),
          isTreeClean: vi.fn(async () => true),
          statusShort: vi.fn(async () => ''),
          diffStat: vi.fn(async () => ''),
          confirm: vi.fn(async () => true),
          stageAll: vi.fn(async () => undefined),
          commit: vi.fn(async () => undefined),
          log: vi.fn(),
        };
        await runMigrateCli([], f.projectDir, f.packageRoot, {
          select: async () => ({ kind: 'agent', agent }),
          handoff,
        });
        const outro = String(vi.mocked(p.outro).mock.calls.at(-1)?.[0]);
        expect(outro).toContain('see the notes above');
        expect(outro).not.toContain('instructions');
      } finally {
        await f.cleanup();
      }
    });
  });
});
