import * as p from '@clack/prompts';
import kleur from 'kleur';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { computePlan, highestVersion, projectAxesFromBlueprint } from './plan.js';
import { runMigrate } from './run.js';
import { parseMigrateFlags } from './flags.js';
import { classifyPlan, formatDryRun } from './dry-run.js';
import { createMigrateDeps, resolvePackageRoot } from './migrate-deps.js';
import { createAiPromptHandler, createHandoffDeps, type HandoffDeps } from './agent/handoff.js';
import { createSelectDeps, selectAgent, type AgentSelection } from './agent/select.js';
import type { RegistryEntry, RegistryFile } from '../migrations/build-registry.js';
import type { BlueprintJson } from '../manifest/blueprint.js';

export async function loadRegistry(packageRoot?: string): Promise<RegistryFile> {
  const root = packageRoot ?? resolvePackageRoot();
  const raw = await readFile(join(root, 'migrations', 'registry.json'), 'utf8');
  return JSON.parse(raw) as RegistryFile;
}

function printAiPromptInstructions(entry: RegistryEntry): void {
  p.log.info(`Paused at migration "${entry.id}":`);
  p.log.info(entry.description);
  if (entry.diff) p.log.info(entry.diff);
  p.log.info('Apply this change to your project, adapting to any local customization.');
  p.log.info(`When done, commit your work with the subject exactly: migrate: ${entry.id}`);
  p.log.info('Then re-run this same command to continue.');
}

export async function runMigrateCli(
  argv: string[],
  projectDir: string = process.cwd(),
  packageRoot?: string,
  overrides: { select?: () => Promise<AgentSelection>; handoff?: HandoffDeps } = {},
): Promise<void> {
  const flags = parseMigrateFlags(argv);

  let blueprint: BlueprintJson;
  try {
    blueprint = JSON.parse(
      await readFile(join(projectDir, 'blueprint.json'), 'utf8'),
    ) as BlueprintJson;
  } catch {
    throw new Error(
      `No blueprint.json found in ${projectDir} — is this a create-icore-scaffolded project?`,
    );
  }

  const registry = await loadRegistry(packageRoot);
  const currentVersion = blueprint.generatorVersion ?? '0.0.0';
  const targetVersion =
    flags.to === undefined || flags.to === 'latest' ? highestVersion(registry) : flags.to;

  const projectAxes = projectAxesFromBlueprint(blueprint);

  const plan = computePlan(registry, currentVersion, targetVersion, projectAxes);
  const deps = createMigrateDeps({ packageRoot });
  if (flags.dryRun) {
    const applied = new Set<string>();
    for (const entry of plan) {
      if (await deps.isApplied(entry.id, projectDir)) applied.add(entry.id);
    }
    const lines = formatDryRun(classifyPlan(plan, applied), {
      currentVersion,
      targetVersion,
      agent: flags.agent === false ? undefined : flags.agent,
    });
    if (plan.length === 0) {
      p.outro(kleur.green('Already up to date.'));
    } else {
      for (const line of lines) p.log.info(line);
      p.outro(kleur.cyan('Dry run complete.'));
    }
    return;
  }
  // Memoized: the up-front check below and the handler share one selection.
  const rawSelect = overrides.select ?? (() => selectAgent(flags.agent, createSelectDeps()));
  let selection: Promise<AgentSelection> | undefined;
  const select = (): Promise<AgentSelection> => (selection ??= rawSelect());

  // An explicit --agent=<id> that cannot be used must fail before any codemod is applied and
  // committed, not when the run first reaches a prompt entry.
  if (typeof flags.agent === 'string') {
    for (const entry of plan) {
      if (entry.kind === 'ai-prompt' && !(await deps.isApplied(entry.id, projectDir))) {
        await select();
        break;
      }
    }
  }

  let printedInstructions = false;
  const onAiPrompt = createAiPromptHandler({
    projectDir,
    select,
    deps: overrides.handoff ?? createHandoffDeps(),
    printInstructions: (entry) => {
      printedInstructions = true;
      printAiPromptInstructions(entry);
    },
  });
  const result = await runMigrate(projectDir, plan, targetVersion, deps, onAiPrompt);

  if (result === 'up-to-date') p.outro(kleur.green('Already up to date.'));
  else if (result === 'paused') {
    // After an agent step the handler logged the next step itself; no instructions were printed.
    p.outro(
      kleur.yellow(
        printedInstructions ? 'Paused — see instructions above.' : 'Paused — see the notes above.',
      ),
    );
  } else p.outro(kleur.green(`Migrated to ${targetVersion}.`));
}
