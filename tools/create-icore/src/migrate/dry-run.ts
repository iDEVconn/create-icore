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
  applied: 'applied',
  'would-run': 'would run',
  'would-pause': 'would pause',
  'after-pause': 'after the pause',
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
    const agent = status === 'would-pause' && opts.agent ? ` [agent: ${opts.agent}]` : '';
    lines.push(
      `  ${LABEL[status]}: ${entry.id} (${entry.version}, ${entry.kind}) ${entry.affectedGlobs.join(', ')}${agent}`,
    );
  }
  return lines;
}
