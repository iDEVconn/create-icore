import { AGENT_IDS, type AgentId } from './agent/definitions.js';

export interface MigrateFlags {
  to?: string;
  dryRun: boolean;
  agent?: AgentId | false;
}

const ACCEPTED = '--to=<version|latest>, --dry-run, --agent=<id|false>, --continue';

export function parseMigrateFlags(argv: string[]): MigrateFlags {
  const flags: MigrateFlags = { dryRun: false };
  for (const arg of argv) {
    if (arg.startsWith('--to=')) flags.to = arg.slice('--to='.length);
    else if (arg === '--dry-run') flags.dryRun = true;
    else if (arg === '--agent' || arg.startsWith('--agent=')) {
      const value = arg.startsWith('--agent=') ? arg.slice('--agent='.length) : '';
      if (value === 'false') flags.agent = false;
      else if ((AGENT_IDS as readonly string[]).includes(value)) flags.agent = value as AgentId;
      else {
        throw new Error(
          `--agent expects one of: ${AGENT_IDS.join(', ')} (or --agent=false to disable)`,
        );
      }
    } else if (arg === '--continue') {
      // --continue is a documented no-op: re-running this command always
      // resumes correctly on its own (progress is derived from git history,
      // never stored) — kept as a recognized flag purely for expectation
      // parity with `nx migrate`'s own --continue.
    } else {
      // A mistyped --dry-run must never fall through to a real run.
      throw new Error(`Unknown migrate argument "${arg}". Accepted flags: ${ACCEPTED}.`);
    }
  }
  return flags;
}
