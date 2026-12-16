import { afterEach, describe, expect, it } from 'vitest';
import { mkdir, mkdtemp, readdir, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { createRunTmpRoot, TMP_ROOT_PREFIX } from '../../../scripts/test-tmp-root.mjs';

// The scaffold tests create ~60 directories per run through mkdtemp(tmpdir()) and never delete
// them: thousands piled up in /tmp and took gigabytes. One per-run root, removed afterwards, fixes
// every call site at once because os.tmpdir() reads TMPDIR on each call.

const ENV_KEYS = ['TMPDIR', 'TMP', 'TEMP'];
const savedEnv = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
const sandboxes = [];

afterEach(async () => {
  for (const k of ENV_KEYS) {
    if (savedEnv[k] === undefined) delete process.env[k];
    else process.env[k] = savedEnv[k];
  }
  await Promise.all(sandboxes.splice(0).map((d) => rm(d, { recursive: true, force: true })));
});

async function sandbox() {
  const dir = await mkdtemp(join(tmpdir(), 'icore-tmproot-test-'));
  sandboxes.push(dir);
  return dir;
}

describe('createRunTmpRoot', () => {
  it('creates a prefixed directory under the base and points tmpdir() at it', async () => {
    const base = await sandbox();
    const root = await createRunTmpRoot(base);

    expect(dirname(root.dir)).toBe(base);
    expect(basename(root.dir).startsWith(TMP_ROOT_PREFIX)).toBe(true);
    for (const k of ENV_KEYS) expect(process.env[k]).toBe(root.dir);
    expect(tmpdir()).toBe(root.dir);
  });

  it('cleanup removes everything created inside it and restores the environment', async () => {
    const base = await sandbox();
    const before = { ...process.env };
    const root = await createRunTmpRoot(base);
    const leaked = await mkdtemp(join(tmpdir(), 'icore-leaky-test-'));
    await writeFile(join(leaked, 'big.txt'), 'x');

    await root.cleanup();

    await expect(stat(root.dir)).rejects.toThrow();
    expect(await readdir(base)).toEqual([]);
    for (const k of ENV_KEYS) expect(process.env[k]).toBe(before[k]);
  });

  it('prunes stale roots from aborted runs, but keeps recent ones and unrelated dirs', async () => {
    const base = await sandbox();
    const stale = join(base, `${TMP_ROOT_PREFIX}old`);
    const recent = join(base, `${TMP_ROOT_PREFIX}recent`);
    const unrelated = join(base, 'somebody-elses-dir');
    for (const d of [stale, recent, unrelated]) await mkdir(d);
    const twoDaysAgo = new Date(Date.now() - 48 * 3600 * 1000);
    await utimes(stale, twoDaysAgo, twoDaysAgo);
    await utimes(unrelated, twoDaysAgo, twoDaysAgo);

    const root = await createRunTmpRoot(base);

    const left = (await readdir(base)).sort();
    expect(left).toContain(basename(recent));
    expect(left).toContain('somebody-elses-dir');
    expect(left).not.toContain(basename(stale));
    await root.cleanup();
  });

  it('cleanup is idempotent', async () => {
    const root = await createRunTmpRoot(await sandbox());
    await root.cleanup();
    await expect(root.cleanup()).resolves.toBeUndefined();
  });
});

describe('the test run itself', () => {
  it('executes inside a per-run temp root (vitest globalSetup is active)', () => {
    expect(basename(tmpdir()).startsWith(TMP_ROOT_PREFIX)).toBe(true);
  });
});
