import { createRunTmpRoot } from './scripts/test-tmp-root.mjs';

// Runs once in the main process before the workers start, so they inherit TMPDIR. See
// scripts/test-tmp-root.mjs for why.
export default async function setup() {
  const root = await createRunTmpRoot();
  return () => root.cleanup();
}
