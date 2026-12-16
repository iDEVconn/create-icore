import { copyFile, mkdir, readdir, readFile, rmdir, stat, writeFile, rm } from 'node:fs/promises';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { writeSetupGuide } from './credential-hints.js';
import { writeQuickstart } from './quickstart.js';
import { hostOf, type CreateIcoreOptions, type AuthBackend } from './options.js';
import {
  rewriteRootPackageJson,
  pruneRootProviderDeps,
  writeAuthEnv,
  writeUploadEnv,
  writeNotesEnv,
  writeGatewayEnv,
  writeRootEnv,
  writeClientEnv,
  writePaymentEnv,
  writeAiEnv,
  writeMonolithEnv,
  rewriteComposeTransport,
  rewriteComposeSession,
  rewriteComposeArchitecture,
} from './scaffold-env.js';
import {
  removeFirebaseAdminLib,
  removeClientTsconfigPaths,
  pruneClientDeps,
  removeStrategiesLib,
  removeUploadStack,
  pruneApiExpressDep,
  pruneUnusedLibDeps,
  pruneUnusedAiUsageApiDep,
} from './scaffold-strip.js';
import {
  applyAuthNoneVariants,
  removeAuthOnlyPaths,
  removeAuthTsconfigPaths,
  removeDockerComposeAuthService,
} from './scaffold-auth-none.js';
import { cleanupUnusedFeatures, writeFeaturesWiring } from '../manifest/wire-features.js';
import { writeNavConfig } from '../manifest/wire-client.js';
import { applyApiVariants, wireApi } from '../manifest/wire-api.js';
import { writeBlueprintJson, writeServiceBlueprints } from '../manifest/blueprint.js';
import { cleanupUnusedAuth, writeAuthProvider } from '../manifest/wire-auth.js';
import { cleanupUnusedStorage, writeStorageProvider } from '../manifest/wire-storage.js';
import { cleanupUnusedDb, writeDbProvider } from '../manifest/wire-db.js';
import { cleanupUnusedAiUsageDb, writeAiUsageDbProvider } from '../manifest/wire-ai-usage-db.js';
import { writeHostWiring, writeMonolithWiring } from '../manifest/wire-host.js';
import { resolveBindings, type BindingDiagnostic } from '../manifest/resolve.js';
import {
  writePnpmWorkspace,
  rewritePnpmWorkspaceDeps,
  patchGitignoreForPm,
  writeAiFiles,
} from './scaffold-pkg.js';

// Re-export everything so existing imports from './scaffold.js' keep working.
export {
  rewriteRootPackageJson,
  pruneRootProviderDeps,
  writeAuthEnv,
  writeUploadEnv,
  writeNotesEnv,
  writeGatewayEnv,
  writeRootEnv,
  writeClientEnv,
  writePaymentEnv,
  writeAiEnv,
  rewriteComposeTransport,
  rewriteComposeSession,
  applyAuthNoneVariants,
  removeAuthOnlyPaths,
  removeAuthTsconfigPaths,
  removeDockerComposeAuthService,
  removeFirebaseAdminLib,
  removeClientTsconfigPaths,
  pruneClientDeps,
  removeStrategiesLib,
  removeUploadStack,
  pruneApiExpressDep,
  pruneUnusedLibDeps,
  pruneUnusedAiUsageApiDep,
  writePnpmWorkspace,
  rewritePnpmWorkspaceDeps,
  patchGitignoreForPm,
  writeAiFiles,
  resolveBindings,
  type BindingDiagnostic,
};

const IGNORE_TOP = new Set([
  '.git',
  'node_modules',
  '.yarn/cache',
  '.yarn/unplugged',
  '.yarn/install-state.gz',
  '.nx',
  'dist',
  'tmp',
  'coverage',
  '.idea',
  '.vscode',
]);

const DOTFILE_RESTORES: Record<string, string> = {
  '_yarnrc.yml': '.yarnrc.yml',
  _gitignore: '.gitignore',
  _github: '.github',
  _husky: '.husky',
};

export interface CopyTreeOptions {
  /** Template-relative POSIX paths (files or directories) to skip before writing to disk. */
  excludedPaths?: ReadonlySet<string>;
  /** Internal recursion prefix tracking the current template-relative path. */
  relPrefix?: string;
}

export async function copyTree(
  src: string,
  dest: string,
  options: CopyTreeOptions = {},
): Promise<void> {
  const { excludedPaths, relPrefix = '' } = options;
  await mkdir(dest, { recursive: true });
  const entries = await readdir(src, { withFileTypes: true });
  for (const entry of entries) {
    if (IGNORE_TOP.has(entry.name)) continue;
    const targetName = (relPrefix === '' && DOTFILE_RESTORES[entry.name]) || entry.name;
    const relPath = relPrefix ? `${relPrefix}/${targetName}` : targetName;
    if (excludedPaths?.has(relPath) || (relPrefix === '' && excludedPaths?.has(entry.name)))
      continue;
    const s = join(src, entry.name);
    const d = join(dest, targetName);
    if (entry.isDirectory()) {
      await copyTree(s, d, { excludedPaths, relPrefix: relPath });
    } else if (entry.isFile()) {
      await copyFile(s, d);
    }
    // symlinks skipped intentionally
  }
  // A template directory whose every entry was excluded (e.g. apps/client/src/api with
  // api != graphql) leaves no empty directory behind. An empty source directory is copied as is.
  if (relPrefix !== '' && entries.length > 0 && (await readdir(dest)).length === 0) {
    await rmdir(dest);
  }
}

export async function selectClientTemplate(
  targetDir: string,
  opts: CreateIcoreOptions,
): Promise<void> {
  // API-only project: the copy already left out apps/templates and apps/client.
  if (opts.ui === 'none') return;
  // Drop the templates dir altogether and move the chosen template into apps/client.
  const templatesRoot = join(targetDir, 'apps/templates');
  const chosen = join(templatesRoot, `client-${opts.ui}`);
  const destClient = join(targetDir, 'apps/client');
  let chosenUi = opts.ui;
  try {
    const s = await stat(chosen);
    if (!s.isDirectory()) throw new Error('not a dir');
    await copyTree(chosen, destClient);
  } catch {
    chosenUi = 'shadcn';
    await copyTree(join(templatesRoot, 'client-shadcn'), destClient);
  }
  await rm(templatesRoot, { recursive: true, force: true });
  await rewriteClientPaths(destClient, chosenUi);
}

async function rewriteClientPaths(clientDir: string, ui: string): Promise<void> {
  // Templates lived under `apps/templates/client-<ui>/` — 3 levels deep.
  // Scaffolded into `apps/client/` — 2 levels deep. Every `../../../` path
  // anchored at the repo root needs to lose one segment, and the original
  // `client-<ui>` folder name baked into cacheDir/outDir strings becomes
  // plain `client`.
  const candidates = [
    'vite.config.mts',
    'tsconfig.json',
    'tsconfig.app.json',
    'tsconfig.spec.json',
    'project.json',
    'eslint.config.mjs',
    // Resolves apps/api/schema.gql from its own directory.
    'codegen.ts',
  ];
  for (const rel of candidates) {
    const path = join(clientDir, rel);
    try {
      const raw = await readFile(path, 'utf8');
      const next = raw
        .replaceAll('../../../', '../../')
        .replaceAll(`apps/templates/client-${ui}`, 'apps/client')
        .replaceAll(`client-${ui}`, 'client')
        // Per-template ports (antd 4201, mui 4202) only exist so the monorepo can run the
        // template e2e suites in parallel. A generated project has ONE client, and
        // CLIENT_ORIGIN / the CLI hint / CORS all say 4200.
        .replace(/commonServer\(420[12]\)/g, 'commonServer(4200)')
        .replace(/(preview:\s*\{\s*port:\s*)420[12]/g, '$14200');
      if (next !== raw) await writeFile(path, next);
    } catch {
      // file may not exist in this template variant
    }
  }
}

function gitInit(cwd: string, projectName: string): void {
  spawnSync('git', ['init'], { cwd, stdio: 'inherit' });
  spawnSync('git', ['add', '.'], { cwd, stdio: 'inherit' });
  spawnSync(
    'git',
    ['commit', '-m', `chore: bootstrap ${projectName} from @idevconn/create-icore`],
    { cwd, stdio: 'inherit' },
  );
}

function resolveYarnBin(cwd: string): string {
  // Read yarnPath from .yarnrc.yml so upgrading yarn version only requires
  // updating the template files — no hardcoded version string here.
  try {
    const yarnrc = readFileSync(join(cwd, '.yarnrc.yml'), 'utf8');
    const match = yarnrc.match(/^yarnPath:\s*(.+)$/m);
    if (match?.[1]) return join(cwd, match[1].trim());
  } catch {
    // ignore — fallback below
  }
  // Fallback: scan .yarn/releases for the pinned binary rather than hardcoding a version
  try {
    const releasesDir = join(cwd, '.yarn', 'releases');
    const files = readdirSync(releasesDir);
    const yarnBinary = files.find((f) => f.startsWith('yarn-') && f.endsWith('.cjs'));
    if (yarnBinary) return join(releasesDir, yarnBinary);
  } catch {
    // ignore
  }
  return join(cwd, '.yarn', 'releases', 'yarn-4.18.0.cjs');
}

function runInstall(cwd: string, pm: string): boolean {
  const result =
    pm === 'yarn'
      ? // Run the pinned yarn binary directly via node to avoid corepack PnP
        // resolution failures when the CLI is invoked from `yarn create` (dlx),
        // which runs inside a PnP context where corepack cannot resolve itself.
        spawnSync('node', [resolveYarnBin(cwd), 'install'], { cwd, stdio: 'inherit' })
      : pm === 'npm'
        ? spawnSync('npm', ['install'], { cwd, stdio: 'inherit' })
        : spawnSync('pnpm', ['install'], { cwd, stdio: 'inherit' });
  return !result.error && result.status === 0;
}

export async function scaffold(
  rawOpts: CreateIcoreOptions,
  templatesDir: string,
): Promise<{ installOk: boolean }> {
  const bindings = resolveBindings(rawOpts);
  const { warnings, options: opts, excludedPaths } = bindings;
  for (const w of warnings) process.stderr.write(`Warning: ${w}\n`);

  await copyTree(templatesDir, opts.targetDir, { excludedPaths });
  await rewriteRootPackageJson(opts.targetDir, opts);
  if (opts.authProvider !== 'none') await writeAuthEnv(opts.targetDir, opts);
  await writeUploadEnv(opts.targetDir, opts);
  await writeNotesEnv(opts.targetDir, opts);
  await writePaymentEnv(opts.targetDir, opts);
  await writeAiEnv(opts.targetDir, opts);
  await writeGatewayEnv(opts.targetDir, opts);
  await writeRootEnv(opts.targetDir, opts);
  await selectClientTemplate(opts.targetDir, opts);
  await applyApiVariants(opts.targetDir, opts);
  if (opts.ui !== 'none') await writeClientEnv(opts.targetDir, opts);
  if (opts.authProvider === 'none') {
    // Blueprint-driven auth=none: delete auth-only paths then overlay auth-none
    // file variants. Must run BEFORE removeUploadStack and cleanupUnusedFeatures
    // so those functions can do their own surgery on the freshly-written variants
    // (e.g. strip StorageModule when upload=none, strip ./jobs when jobs=none).
    await removeAuthOnlyPaths(opts.targetDir, opts.api);
    await applyAuthNoneVariants(opts.targetDir, opts.ui);
  }
  if (opts.upload === 'none') await removeUploadStack(opts.targetDir);
  await cleanupUnusedFeatures(opts.targetDir, opts);
  await writeFeaturesWiring(opts.targetDir, opts);
  // After the auth-none overlay and removeUploadStack have shaped app.module.ts.
  await wireApi(opts.targetDir, opts);
  if (opts.ui !== 'none') await writeNavConfig(opts.targetDir, opts);
  else await removeClientTsconfigPaths(opts.targetDir);
  if (opts.authProvider !== 'none') {
    await cleanupUnusedAuth(opts.targetDir, opts.authProvider as AuthBackend);
    await writeAuthProvider(opts.targetDir, opts.authProvider as AuthBackend);
  } else {
    // Remaining auth=none cleanup: no file writes, safe after feature cleanup.
    await removeAuthTsconfigPaths(opts.targetDir);
    await removeDockerComposeAuthService(opts.targetDir);
  }
  // After every compose strip so removed services/lines are simply not matched.
  await rewriteComposeTransport(opts.targetDir, opts);
  await rewriteComposeSession(opts.targetDir, opts);
  await rewriteComposeArchitecture(opts.targetDir, opts);
  if (opts.upload !== 'none') {
    await cleanupUnusedStorage(opts.targetDir, opts.upload);
    await writeStorageProvider(opts.targetDir, opts.upload);
  }
  // The shared firebase-admin init lib is only needed when SOME microservice
  // uses Firebase. If no provider is Firebase, drop the lib + its alias.
  // Must run BEFORE cleanupUnusedDb to avoid the regex-stripped tsconfig
  // having a trailing comma that breaks the JSON.parse inside stripTsconfigKeys.
  const firebaseUsed =
    opts.authProvider === 'firebase' ||
    opts.dbProvider === 'firebase' ||
    opts.upload === 'firebase';
  if (!firebaseUsed) await removeFirebaseAdminLib(opts.targetDir);
  // Clean up unused db strategies unconditionally — even when example=none,
  // we still want to remove libs for DB backends that weren't chosen.
  await cleanupUnusedDb(opts.targetDir, opts.dbProvider);
  if (opts.dbProvider !== 'none' && opts.example !== 'none') {
    await writeDbProvider(opts.targetDir, opts.dbProvider);
  }
  // AI usage tracking's DBStrategy wiring is independent of the notes demo's
  // db axis above — the `ai` feature can be chosen with example=none. Always
  // written (never gated on dbProvider) so ai-orchestrator's app.module.ts
  // can unconditionally import it; writeAiUsageDbProvider itself falls back
  // to a FakeDBStrategy-backed NullDbModule when dbProvider=none.
  if (opts.ai !== 'none') {
    await cleanupUnusedAiUsageDb(opts.targetDir, opts.dbProvider);
    await writeAiUsageDbProvider(opts.targetDir, opts.dbProvider);
  }
  // Prune the raw SDK of any UNCHOSEN provider from the root package.json so the
  // generated project audits clean (root keeps only chosen providers' SDKs).
  await pruneRootProviderDeps(opts.targetDir, opts);
  await pruneApiExpressDep(opts.targetDir);
  await pruneUnusedLibDeps(opts.targetDir);
  // Usage-driven, so it must see the project after every other removal above.
  if (opts.ui === 'none') await pruneClientDeps(opts.targetDir);
  await pruneUnusedAiUsageApiDep(opts.targetDir, opts.ai);

  // Remove strategy interfaces + testing harness only when NO microservice
  // uses them. payment-client and ai-client both import buildTransport from
  // @icore/shared, so transport.ts (bundled with strategies) must stay when
  // either is active.
  if (
    opts.authProvider === 'none' &&
    opts.upload === 'none' &&
    opts.dbProvider === 'none' &&
    opts.payment === 'none' &&
    opts.ai === 'none' &&
    // The Worker's bootstrap starts microservices through buildTransportMS (transport.ts).
    hostOf(opts) !== 'cloudflare'
  ) {
    await removeStrategiesLib(opts.targetDir);
  }

  // Remove apps/microservices/ if all MS were pruned (rmdir is a no-op when not empty).
  try {
    await rmdir(join(opts.targetDir, 'apps/microservices'));
  } catch {
    // ignore — not empty or doesn't exist
  }

  // Specialise apps/worker (hosted modules, wrangler vars, D1 binding) for the features that
  // survived the cleanup above. No-op for the Node host.
  await writeHostWiring(opts.targetDir, opts);
  await writeMonolithWiring(opts.targetDir, opts);
  // After cleanupUnusedFeatures stripped the gateway .env of removed services.
  await writeMonolithEnv(opts.targetDir, opts);
  await writeSetupGuide(opts.targetDir, opts);
  await writeQuickstart(opts.targetDir, opts);

  await writeBlueprintJson(opts.targetDir, opts);
  await writeServiceBlueprints(opts.targetDir, opts);
  // Anchor yarn 4 to this directory. Without an empty yarn.lock yarn walks up
  // through parent directories and may pick up a stray package.json/yarn.lock
  // (e.g. in the user's $HOME), causing
  //   "The nearest package directory doesn't seem to be part of the project"
  // on first `yarn install`.
  // Empty yarn.lock anchors yarn 4 to this directory (prevents walking up to parent workspaces).
  // Only needed when using yarn; for npm/pnpm it's harmless but we skip it to keep the
  // generated project tidy.
  if (opts.packageManager === 'yarn') {
    const yarnrcPath = join(opts.targetDir, '.yarnrc.yml');
    if (!existsSync(yarnrcPath)) {
      const yarnBin = basename(resolveYarnBin(opts.targetDir));
      await writeFile(
        yarnrcPath,
        [
          'approvedGitRepositories:',
          '  - "**"',
          '',
          'enableGlobalCache: true',
          'enableScripts: true',
          'nodeLinker: node-modules',
          'npmMinimalAgeGate: 0',
          `yarnPath: .yarn/releases/${yarnBin}`,
          '',
        ].join('\n'),
      );
    }
    await writeFile(join(opts.targetDir, 'yarn.lock'), '');
  } else {
    // npm/pnpm don't need the pinned yarn binary or .yarnrc.yml.
    await rm(join(opts.targetDir, '.yarn'), { recursive: true, force: true });
    await rm(join(opts.targetDir, '.yarnrc.yml'), { force: true });
  }
  if (opts.packageManager === 'pnpm') {
    await writePnpmWorkspace(opts.targetDir);
    await rewritePnpmWorkspaceDeps(opts.targetDir);
  }
  // npm's strict peer-dep resolution fails when @nx/* packages have micro-version
  // skew (e.g. @nx/vitest@22.7.5 peerOptional @nx/eslint@22.7.5 but root resolved
  // @nx/eslint@22.7.6). legacy-peer-deps is the standard Nx+npm workaround.
  if (opts.packageManager === 'npm') {
    await writeFile(join(opts.targetDir, '.npmrc'), 'legacy-peer-deps=true\n');
  }
  await patchGitignoreForPm(opts.targetDir, opts.packageManager);
  await writeAiFiles(opts.targetDir, opts);
  const installOk = opts.install ? runInstall(opts.targetDir, opts.packageManager) : true;
  if (opts.initGit) gitInit(opts.targetDir, opts.projectName);
  return { installOk };
}
