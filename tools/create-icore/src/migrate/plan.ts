import semver from 'semver';
import type { BlueprintJson } from '../manifest/blueprint.js';
import type { RegistryEntry, RegistryFile } from '../migrations/build-registry.js';

/**
 * Filters the bundled registry to entries strictly newer than the project's
 * current generatorVersion, up to (inclusive of) the requested target, whose
 * affectedAxes all match the project's blueprint selections — sorted ascending.
 */
export function computePlan(
  registry: RegistryFile,
  currentVersion: string,
  targetVersion: string,
  projectAxes: Record<string, string>,
): RegistryEntry[] {
  return registry.entries
    .filter(
      (entry) =>
        semver.gt(entry.version, currentVersion) && semver.lte(entry.version, targetVersion),
    )
    .filter((entry) =>
      entry.affectedAxes.every((axis) => {
        const [axisName, unitId] = axis.split(':');
        return projectAxes[axisName] === unitId;
      }),
    )
    .sort((a, b) => semver.compare(a.version, b.version));
}

export function highestVersion(registry: RegistryFile): string {
  return registry.entries.reduce(
    (max, e) => (semver.gt(e.version, max) ? e.version : max),
    '0.0.0',
  );
}

/** The blueprint's axis selections, as `computePlan` matches them. */
export function projectAxesFromBlueprint(blueprint: BlueprintJson): Record<string, string> {
  return {
    authProvider: blueprint.authProvider,
    dbProvider: blueprint.dbProvider,
    upload: blueprint.upload,
    payment: blueprint.payment,
    jobs: blueprint.jobs,
    example: blueprint.example,
    ui: blueprint.ui,
    // Blueprints written before the api axis existed are REST-only projects.
    api: blueprint.api ?? 'rest',
    transport: blueprint.transport,
  };
}
