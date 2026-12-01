import { readSelfVersion } from '../lib/prompts.js';
import { createDoctorDeps } from './doctor-deps.js';
import { exitCodeFor, formatReport } from './format.js';
import { runDoctor } from './run.js';
import type { DoctorDeps } from './types.js';

/** Unknown flags are ignored, same as the migrate parser. Read-only: writes nothing. */
export async function runDoctorCli(
  _argv: string[],
  projectDir: string = process.cwd(),
  deps?: DoctorDeps,
): Promise<number> {
  const resolved = deps ?? createDoctorDeps((await readSelfVersion()) ?? '0.0.0');
  const results = await runDoctor(projectDir, resolved);
  for (const line of formatReport(results)) process.stdout.write(line + '\n');
  return exitCodeFor(results);
}
