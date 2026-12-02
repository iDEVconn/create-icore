import { cp, mkdir, rename, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { filesUnder, listSnapshotFiles } from './snapshot-files.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const out = resolve(here, '..', 'templates');

const PATHS_TO_COPY = [
  'apps/api',
  'apps/microservices/auth',
  'apps/microservices/upload',
  'apps/microservices/payment',
  'apps/microservices/notes',
  'apps/microservices/notes-e2e',
  'apps/microservices/jobs',
  'apps/microservices/ai-orchestrator',
  'apps/microservices/ai-orchestrator-e2e',
  'apps/worker',
  'apps/monolith',
  'apps/templates',
  'libs',
  'tsconfig.base.json',
  'nx.json',
  '.gitignore',
  '.nvmrc',
  '.prettierrc',
  '.prettierignore',
  '.yarnrc.yml',
  '.yarn/releases',
  'eslint.config.mjs',
  'jest.preset.js',
  'Dockerfile.gateway',
  'Dockerfile.ms-auth',
  'Dockerfile.ms-upload',
  'Dockerfile.ms-notes',
  'Dockerfile.ms-jobs',
  'Dockerfile.ms-payment',
  'Dockerfile.ms-ai',
  'Dockerfile.monolith',
  'Dockerfile.client',
  'nginx.client.conf',
  'docker-compose.yml',
  '.env.docker.example',
  '.dockerignore',
  'tools/remove-notes.mjs',
];

// Files where the repo's own root version must NOT be copied verbatim,
// because the generated project needs a different (PM-agnostic, or
// otherwise scaffold-specific) version — and files with no root
// equivalent at all, authored only for generated projects (e.g. this
// repo's own .github/workflows/pipeline.yml publishes the create-icore
// package itself and runs scaffold smoke tests; a generated project needs
// a much thinner CI). Copied LAST so they win.
const SHELL_OVERRIDES = ['package.json', '.husky/pre-commit', '.github/workflows/ci.yml'];

const IGNORE_REL = new Set([
  'node_modules',
  '.nx',
  'dist',
  '.yarn/cache',
  '.yarn/unplugged',
  '.yarn/install-state.gz',
  'coverage',
  'tmp',
  // apps/worker local build/smoke output (never part of a template)
  'apps/worker/build',
  'apps/worker/tsconfig.bundle.json',
  'apps/worker/.dev.vars',
  '.wrangler',
]);

async function main() {
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });

  // Only files git knows (tracked, or untracked but not ignored): local `.env`, agent state and
  // other gitignored files never reach templates/ (and so never the published tarball).
  const sourceFiles = listSnapshotFiles(root);

  for (const rel of PATHS_TO_COPY) {
    const files = filesUnder(sourceFiles, rel).filter((f) => {
      for (const ig of IGNORE_REL) if (f.includes(`/${ig}`) || f === ig) return false;
      return true;
    });
    if (files.length === 0) throw new Error(`snapshot: nothing to copy for ${rel}`);
    for (const f of files) {
      const dest = resolve(out, f);
      await mkdir(dirname(dest), { recursive: true });
      await cp(resolve(root, f), dest);
    }
  }

  // shell-level overrides (see SHELL_OVERRIDES above for why each one exists).
  for (const f of SHELL_OVERRIDES) {
    const shell = resolve(here, '..', '_template-shell', f);
    const dest = resolve(out, f);
    await mkdir(dirname(dest), { recursive: true });
    await cp(shell, dest);
  }

  // Rename top-level dotfiles to underscore names so npm pack/publish doesn't
  // silently omit them from the published tarball (.yarnrc.yml, .gitignore, .github, .husky).
  const DOTFILE_RENAMES = {
    '.yarnrc.yml': '_yarnrc.yml',
    '.gitignore': '_gitignore',
    '.github': '_github',
    '.husky': '_husky',
  };
  for (const [from, to] of Object.entries(DOTFILE_RENAMES)) {
    const src = resolve(out, from);
    const dest = resolve(out, to);
    if (existsSync(src)) {
      await rename(src, dest);
    }
  }

  console.log(`Templates written to ${out}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
