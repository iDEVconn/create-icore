import { spawn } from 'node:child_process';
import type { InstalledAgent } from './detect.js';

export interface InvokeResult {
  exitCode: number | null;
}

/**
 * Launch the agent interactively in `projectDir`. No shell, default permission
 * mode (no allow/bypass flags), stdio inherited so the user drives the session.
 */
export function invokeAgent(
  agent: InstalledAgent,
  prompt: string,
  projectDir: string,
): Promise<InvokeResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(agent.path, agent.def.buildArgs(prompt), {
      cwd: projectDir,
      stdio: 'inherit',
    });
    child.on('error', reject);
    child.on('close', (exitCode) => resolve({ exitCode }));
  });
}
