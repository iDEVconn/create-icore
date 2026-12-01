// One temp directory per test run, removed afterwards.
//
// The scaffold tests create ~60 directories per run through `mkdtemp(join(tmpdir(), ...))` and never
// delete them. Over many runs that piled up thousands of generated projects in /tmp (gigabytes).
// Touching every call site is brittle; `os.tmpdir()` reads TMPDIR on each call, so pointing TMPDIR at a
// per-run root before the workers start puts them all in one place that one `rm -r` clears.
import { mkdir, mkdtemp, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const TMP_ROOT_PREFIX = 'icore-vitest-';

// A run that was killed (Ctrl-C, OOM, CI cancel) cannot clean up after itself: the next run does it.
const STALE_AFTER_MS = 24 * 3600 * 1000;

// os.tmpdir() reads TMPDIR on POSIX and TEMP/TMP on Windows.
const ENV_KEYS = ['TMPDIR', 'TMP', 'TEMP'];

async function pruneStaleRoots(base) {
  let names;
  try {
    names = await readdir(base);
  } catch {
    return;
  }
  const cutoff = Date.now() - STALE_AFTER_MS;
  await Promise.all(
    names
      .filter((n) => n.startsWith(TMP_ROOT_PREFIX))
      .map(async (n) => {
        const dir = join(base, n);
        try {
          if ((await stat(dir)).mtimeMs < cutoff) await rm(dir, { recursive: true, force: true });
        } catch {
          /* raced with another run, or already gone */
        }
      }),
  );
}

/**
 * Creates the per-run root under `base`, points tmpdir() at it, and returns the directory and an
 * idempotent `cleanup()` that removes it and restores the environment.
 */
export async function createRunTmpRoot(base = tmpdir()) {
  await mkdir(base, { recursive: true });
  await pruneStaleRoots(base);
  const dir = await mkdtemp(join(base, TMP_ROOT_PREFIX));

  const saved = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
  for (const k of ENV_KEYS) process.env[k] = dir;

  let cleaned = false;
  return {
    dir,
    async cleanup() {
      if (cleaned) return;
      cleaned = true;
      for (const k of ENV_KEYS) {
        if (saved[k] === undefined) delete process.env[k];
        else process.env[k] = saved[k];
      }
      await rm(dir, { recursive: true, force: true });
    },
  };
}
