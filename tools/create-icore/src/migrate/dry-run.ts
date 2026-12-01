import type { RegistryEntry } from '../migrations/build-registry.js';
import type { AgentId } from './agent/definitions.js';

export type DryRunStatus = 'applied' | 'would-run' | 'would-pause' | 'after-pause';

export interface DryRunRow {
  entry: RegistryEntry;
  status: DryRunStatus;
}

/**
 * Classifies each plan entry without running anything. Entries already
 * applied stay `applied`; the first pending ai-prompt is where a real run
 * would pause, and every pending entry after it waits for the re-run.
 */
export function classifyPlan(plan: RegistryEntry[], applied: ReadonlySet<string>): DryRunRow[] {
  let pausedSeen = false;
  return plan.map((entry): DryRunRow => {
    if (applied.has(entry.id)) return { entry, status: 'applied' };
    if (pausedSeen) return { entry, status: 'after-pause' };
    if (entry.kind === 'ai-prompt') {
      pausedSeen = true;
      return { entry, status: 'would-pause' };
    }
    return { entry, status: 'would-run' };
  });
}

const LABEL: Record<DryRunStatus, string> = {
  applied: 'already applied',
  'would-run': 'would run codemod',
  'would-pause': 'would pause for an AI prompt',
  'after-pause': 'after the pause: runs once the prompt step is done',
};

export function formatDryRun(
  rows: DryRunRow[],
  opts: { currentVersion: string; targetVersion: string; agent?: AgentId },
): string[] {
  if (rows.length === 0) return ['Already up to date.'];
  const lines = [
    `Dry run: ${opts.currentVersion} -> ${opts.targetVersion} (nothing will be written)`,
  ];
  for (const { entry, status } of rows) {
    const label =
      status === 'would-pause' && opts.agent ? `would hand to ${opts.agent}` : LABEL[status];
    lines.push(
      `  ${label}: ${entry.id} (${entry.version}, ${entry.kind}) ${entry.affectedGlobs.join(', ')}`,
    );
  }
  const applied = rows.filter((r) => r.status === 'applied').length;
  lines.push(
    `Target ${opts.targetVersion}: ${rows.length - applied} pending, ${applied} already applied.`,
  );
  return lines;
}
