import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { architectureOf, hostOf, pmRun } from './options.js';
import { authEmailNotice } from './auth-email-notice.js';
import type { CreateIcoreOptions } from './options.js';

/**
 * Creates pnpm-workspace.yaml for pnpm projects.
 *
 * pnpm 9+ ignores the "workspaces" field in package.json and requires this
 * file to declare workspace packages. It also no longer reads the "pnpm" key
 * from package.json — onlyBuiltDependencies now lives here instead.
 */
export async function writePnpmWorkspace(targetDir: string): Promise<void> {
  const pkgPath = join(targetDir, 'package.json');
  const pkg = JSON.parse(await readFile(pkgPath, 'utf8')) as {
    workspaces?: string[];
  };
  const workspaces = pkg.workspaces ?? [];

  const packagesBlock = workspaces.map((p) => `  - '${p}'`).join('\n');
  // Pre-approve build scripts for the toolchain's native/postinstall packages.
  // pnpm 10+ blocks lifecycle scripts by default and fails install in CI
  // (ERR_PNPM_IGNORED_BUILDS). pnpm 11 deprecated the old `onlyBuiltDependencies`
  // allowlist in favour of an `allowBuilds` map (pkg → true|false) — writing it
  // here is the declarative equivalent of running `pnpm approve-builds`, so a
  // fresh `pnpm install` is clean and non-interactive. `esbuild` + `workerd`
  // arrive with wrangler (`--host=cloudflare`).
  const allowBuilds = [
    // @apollo/server (--api=graphql|both) depends on it; it has a postinstall script.
    '@apollo/protobufjs',
    '@firebase/util',
    '@nestjs/core',
    '@parcel/watcher',
    '@scarf/scarf',
    '@swc/core',
    'argon2',
    'bcrypt',
    'esbuild',
    'less',
    'mongodb-memory-server',
    'msgpackr-extract',
    'nx',
    'protobufjs',
    'unrs-resolver',
    'workerd',
  ]
    .map((p) => `  '${p}': true`)
    .join('\n');
  // shamefullyHoist: the built microservice bundles keep every non-@icore
  // package external and resolve it upward from dist/ to the ROOT node_modules
  // (see apps/*/webpack.config.js). pnpm's strict isolation does NOT hoist a
  // dependency declared only in a workspace lib (firebase-admin, ioredis, …), so
  // the service would die at boot with "Cannot find module". npm/yarn hoist;
  // this makes pnpm resolve the same way, i.e. like everything else this
  // project is tested against.
  const content = `packages:\n${packagesBlock}\n\nshamefullyHoist: true\n\nallowBuilds:\n${allowBuilds}\n`;
  await writeFile(join(targetDir, 'pnpm-workspace.yaml'), content);
}

/**
 * Rewrites all `"@icore/*": "*"` dependency entries to `"@icore/*": "workspace:*"`
 * in every package.json found under the target directory.
 *
 * yarn resolves workspace packages before hitting the registry so bare `"*"`
 * works, but pnpm requires the explicit `workspace:` prefix or it will try to
 * fetch the package from the npm registry and fail with 404.
 */
export async function rewritePnpmWorkspaceDeps(targetDir: string): Promise<void> {
  async function walk(dir: string): Promise<string[]> {
    const found: string[] = [];
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return found;
    }
    for (const e of entries) {
      if (e.isDirectory() && e.name !== 'node_modules') {
        found.push(...(await walk(join(dir, e.name))));
      } else if (e.isFile() && e.name === 'package.json') {
        found.push(join(dir, e.name));
      }
    }
    return found;
  }

  const pkgFiles = await walk(targetDir);
  for (const f of pkgFiles) {
    try {
      const raw = await readFile(f, 'utf8');
      const next = raw.replace(/"(@icore\/[^"]+)":\s*"\*"/g, '"$1": "workspace:*"');
      if (next !== raw) await writeFile(f, next);
    } catch {
      // ignore unreadable files
    }
  }
}

/**
 * Adjusts .gitignore for the chosen package manager:
 * - npm/pnpm: remove the `!.yarn/releases` un-ignore rule (the yarn binary
 *   is already deleted, but the pattern would apply to any .yarn dir the user
 *   might later add). Adds pnpm-specific entries.
 * - npm: adds npm-debug.log pattern if missing.
 */
export async function patchGitignoreForPm(targetDir: string, pm: string): Promise<void> {
  const giPath = join(targetDir, '.gitignore');
  try {
    let src = await readFile(giPath, 'utf8');

    // Strip lines that are icore-internal and make no sense in a generated project.
    src = src.replace(/^# Build artifacts.*\ntools\/create-icore\/templates\/\s*\n/m, '');

    if (pm !== 'yarn') {
      // Drop the yarn-specific un-ignore rules — .yarn/ is fully gone for non-yarn.
      src = src
        .replace(/^\.yarn\/\*\s*\n/m, '')
        .replace(/^!\.yarn\/patches\s*\n/m, '')
        .replace(/^!\.yarn\/plugins\s*\n/m, '')
        .replace(/^!\.yarn\/releases\s*\n/m, '')
        .replace(/^!\.yarn\/sdks\s*\n/m, '')
        .replace(/^!\.yarn\/versions\s*\n/m, '')
        .replace(/^\.pnp\.\*\s*\n/m, '');
    }

    if (pm === 'pnpm') {
      if (!src.includes('.pnpm-debug.log')) {
        src += '\n# pnpm\n.pnpm-debug.log*\n';
      }
    }

    if (pm === 'npm') {
      if (!src.includes('npm-debug.log')) {
        src += '\n# npm\nnpm-debug.log*\n';
      }
    }

    await writeFile(giPath, src);
  } catch {
    // ignore — .gitignore may not exist in test scaffolds
  }
}

/** Writes CLAUDE.md, AGENTS.md, README.md, and .claude/settings.json. */
export async function writeAiFiles(targetDir: string, opts: CreateIcoreOptions): Promise<void> {
  const pm = opts.packageManager;
  const nx = pm === 'npm' ? 'npx nx' : `${pm} nx`;
  const devCmd = pmRun(pm, 'dev');

  // Monolith: auth, upload and notes run inside apps/monolith; payment, jobs and ai-orchestrator
  // stay separate processes. Default projects keep their text byte-identical.
  const mono = architectureOf(opts) === 'monolith' && hostOf(opts) !== 'cloudflare';
  const hosted: string[] = [];
  if (opts.authProvider !== 'none') hosted.push('auth');
  if (opts.upload !== 'none') hosted.push('upload');
  if (opts.example !== 'none') hosted.push('notes');
  const hostedList = hosted.join(', ');
  const separate: string[] = [];
  if (opts.payment !== 'none') separate.push('payment');
  if (opts.jobs !== 'none') separate.push('jobs');
  if (opts.ai !== 'none') separate.push('ai-orchestrator');
  const splitCmd = pmRun(pm, 'dev:services');
  const gatewayEnvFile = mono ? 'apps/monolith/.env' : 'apps/api/.env';

  const activeMSes: string[] = [];
  if (opts.authProvider !== 'none') activeMSes.push('auth (port 4001)');
  if (opts.upload !== 'none') activeMSes.push(`upload (port 4002)`);
  if (opts.payment !== 'none') activeMSes.push(`payment (port 4003)`);
  if (opts.example !== 'none') activeMSes.push(`notes (port 4004)`);
  if (opts.jobs !== 'none') activeMSes.push(`jobs (standalone)`);
  if (opts.ai !== 'none') activeMSes.push(`ai-orchestrator (port 4005)`);

  const usesSupabase =
    opts.authProvider === 'supabase' ||
    opts.dbProvider === 'supabase' ||
    opts.upload === 'supabase';
  const usesFirebase =
    opts.authProvider === 'firebase' ||
    opts.dbProvider === 'firebase' ||
    opts.upload === 'firebase';

  // ── CLAUDE.md ──────────────────────────────────────────────────────────────
  await writeFile(join(targetDir, 'CLAUDE.md'), '@AGENTS.md\n');

  // ── README.md ──────────────────────────────────────────────────────────────
  const hasClient = opts.ui !== 'none';
  const uiLabel = {
    shadcn: 'shadcn/ui + Tailwind',
    antd: 'Ant Design 6',
    mui: 'MUI 9',
    none: '—',
  }[opts.ui];
  const emailNotice = authEmailNotice(opts.authProvider, gatewayEnvFile);
  const emailSetup =
    emailNotice.length > 0
      ? `## Provider setup (email links)\n\n${emailNotice.join('\n')}\n\n`
      : '';
  const sessionNote =
    opts.authProvider === 'none'
      ? ''
      : opts.session === 'memory'
        ? `## Session store\n\nSessions are stored in the gateway process (\`SESSION_STORE=memory\` in \`${gatewayEnvFile}\`): a restart logs everyone out and only ONE gateway instance may run. Switch to \`SESSION_STORE=redis\` plus \`SESSION_REDIS_URL\` when you need either.\n\n`
        : `## Session store\n\nSessions are stored in Redis (\`SESSION_REDIS_URL\` in \`${gatewayEnvFile}\`), so they survive restarts and several gateway instances can share them.\n\n`;
  const monolithNote = mono
    ? `## One process (monolith)\n\n\`${devCmd}\` runs one process for the backend: \`apps/monolith\` hosts the gateway and the ${hostedList} service${hosted.length > 1 ? 's' : ''} in-process, on one port (3001), configured by one file, \`apps/monolith/.env\`.${separate.length > 0 ? ` ${separate.join(', ')} still run${separate.length > 1 ? '' : 's'} as separate process${separate.length > 1 ? 'es' : ''} next to it.` : ''}\n\nTo split, run \`${splitCmd}\` instead: it starts \`apps/api\` and every microservice as its own process, each with its own \`.env\` and the transport set there. That switch needs no code change (booted by hand once, not covered by CI); keeping the monolith while moving only one service out is unsupported.\n\n`
    : '';
  const readme = `# ${opts.projectName}

> Scaffolded with [iCore](https://github.com/iDEVconn/create-icore) — Nx + NestJS ${hasClient ? '+ React full-stack' : 'API-only'} template.

## Stack

| Layer | Technology |
|-------|-----------|
| Monorepo | Nx + ${pm} |
| Gateway | NestJS 11 + Swagger |
| Auth | ${opts.authProvider} |
| Database | ${opts.dbProvider} |
| Upload | ${opts.upload === 'none' ? '—' : opts.upload} |
${hasClient ? `| UI | ${uiLabel} + TanStack Router + Query |\n| i18n | i18next (en / ru / he) |` : ''}

## Quick start

\`\`\`bash
# 1. Fill in provider credentials
${mono ? '#    apps/monolith/.env             (one file for the gateway and the hosted services)\n' : `${opts.authProvider !== 'none' ? '#    apps/microservices/auth/.env\n' : ''}${opts.upload !== 'none' ? '#    apps/microservices/upload/.env\n' : ''}`}${hasClient ? '#    apps/client/.env               (VITE_API_URL — already defaults to /api)\n' : ''}
# 2. Start everything${mono ? ` (one process: gateway + ${hostedList})` : ''}
${devCmd}
${hasClient ? '# → http://localhost:4200        client\n' : ''}# → http://localhost:3001/api/docs  Swagger
\`\`\`

${emailSetup}${sessionNote}${monolithNote}## Commands

\`\`\`bash
${nx} run <project>:serve   # start a single service
${nx} test <project>         # unit tests
${nx} lint <project>         # lint
${nx} build <project>        # production build${
    opts.example !== 'none'
      ? `\n${pm === 'yarn' ? 'yarn remove-notes' : pm === 'pnpm' ? 'pnpm remove-notes' : 'npm run remove-notes'}                  # strip the notes sample feature`
      : ''
  }
\`\`\`

## Scaffolded by

[iCore](https://github.com/iDEVconn/create-icore) — [@idevconn/create-icore](https://www.npmjs.com/package/@idevconn/create-icore)

## License

Apache-2.0
`;
  await writeFile(join(targetDir, 'README.md'), readme);

  // ── AGENTS.md ──────────────────────────────────────────────────────────────
  const envRows = mono
    ? `| \`apps/monolith/.env\` | ${hosted.includes('auth') ? `\`AUTH_PROVIDER=${opts.authProvider}\`, ` : ''}${hosted.includes('upload') ? `\`STORAGE_PROVIDER=${opts.upload}\`, ` : ''}${hosted.includes('notes') ? `\`DB_PROVIDER=${opts.dbProvider}\`, ` : ''}provider creds, \`AUTH_TCP_SECRET\` (required in production) |\n`
    : `${opts.authProvider !== 'none' ? `| \`apps/microservices/auth/.env\` | \`AUTH_PROVIDER=${opts.authProvider}\`, ${opts.authProvider === 'supabase' ? '`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`' : '`FB_ADMIN_*`, `FIREBASE_WEB_API_KEY`'} |\n` : ''}${opts.upload !== 'none' ? `| \`apps/microservices/upload/.env\` | \`STORAGE_PROVIDER=${opts.upload}\`, provider creds |\n` : ''}${opts.example !== 'none' ? `| \`apps/microservices/notes/.env\` | \`DB_PROVIDER=${opts.dbProvider}\`, DB creds |\n` : ''}`;
  const agents = `# ${opts.projectName} — Agent Instructions

## Stack snapshot

| Dimension  | Choice |
|------------|--------|
| Auth       | ${opts.authProvider} |
| Database   | ${opts.dbProvider} |
| Upload     | ${opts.upload} |
| Payment    | ${opts.payment} |
| Jobs       | ${opts.jobs} |
| AI         | ${opts.ai} |
| UI         | ${opts.ui} |
| Transport  | ${opts.transport} |
| PM         | ${pm} |

## 🚀 Mandatory Workflow

- **Branch strategy**: \`dev\` is default. Cut \`feature/<name>\` or \`bug/<name>\` from dev. PRs only target dev. Never push directly to main.
- **No code without approval**: Propose changes first, wait for go-ahead.
- **RULE — no crash on missing .env**: MS factories must catch config errors, print a boxed banner with ALL missing vars, and return a Fake strategy in dev. In prod (\`NODE_ENV=production\`) throw the same banner. The \`formatEnvBanner\` + \`missingEnv\` helpers from \`@icore/shared\` handle this.
- **Post-coding routine**: \`npx prettier --write <files>\` → \`${nx} lint <project>\` → \`${nx} build <project>\` — all green before committing.
- **Nx generators only**: never hand-write \`project.json\` / tsconfig stacks. Use \`${nx} g @nx/<plugin>:<schematic>\`.

## Architecture

\`\`\`
apps/
${mono ? `├── monolith/          one process: the gateway + ${hostedList} in-process (:3001)\n` : ''}├── api/               NestJS gateway — all client traffic enters here${mono ? ' (hosted by monolith/)' : ' (:3001)'}
├── microservices/
${activeMSes
  .map((s) => s.split(' ')[0] ?? s)
  .map((name) =>
    !mono
      ? `│   ├── ${name}/`
      : hosted.includes(name)
        ? `│   ├── ${name}/  hosted in monolith/ (own process only after a split)`
        : `│   ├── ${name}/  separate process`,
  )
  .join('\n')}
${hasClient ? `└── client/            Vite + React 19 + ${opts.ui} (:4200)` : ''}
libs/
├── shared/            contracts, CASL, transport helpers, env banner utils
├── auth-strategies/${opts.authProvider}/
${opts.upload !== 'none' ? `├── storage-strategies/${opts.upload}/\n` : ''}├── db-strategies/${opts.dbProvider === 'firebase' ? 'firestore' : opts.dbProvider}/
├── auth-client/       gateway → auth MS (TCP/Redis/NATS)
${opts.upload !== 'none' ? `├── upload-client/     gateway → upload MS\n` : ''}${hasClient ? '└── template-shared/   browser-safe React foundation (stores, i18n, CASL)\n' : ''}
\`\`\`

## Key patterns

**Strategy swap** — provider is chosen at runtime via env. Never import a concrete strategy in app code; always inject via the factory token (\`AuthStrategy\`, \`StorageStrategy\`, \`DBStrategy\`).

**Transport** — \`buildTransport(prefix)\` reads \`${opts.transport.toUpperCase()}*\` vars. Same helper on gateway client-modules and each MS \`main.ts\`. Supports tcp / redis / nats / mqtt / rmq / kafka — change by flipping \`*_TRANSPORT\` in \`.env\`.

**Env layering**:
${
  mono
    ? `1. Root \`.env\` — \`DB_PROVIDER\`
2. \`apps/monolith/.env\` — the one file of the monolith process (gateway + ${hostedList}; each key once)
3. \`apps/api/.env\`, \`apps/microservices/<name>/.env\` — the separate services, and every service after a split (\`${splitCmd}\`)
`
    : `1. Root \`.env\` — \`DB_PROVIDER\`
2. \`apps/api/.env\` — gateway transport endpoints
3. \`apps/microservices/<name>/.env\` — each MS provider + transport
`
}${hasClient ? '4. `apps/client/.env` — `VITE_API_URL`\n' : ''}
## Commands

\`\`\`bash
${
  mono
    ? `${devCmd}                     # one process: monolith (gateway + ${hostedList})${separate.length > 0 ? ` + ${separate.join(', ')}` : ''}${hasClient ? ' + client' : ''}
${splitCmd}            # split: gateway + every microservice as its own process
${nx} run monolith:serve      # monolith only`
    : `${devCmd}                     # start all services
${nx} run api:serve           # gateway only
${nx} run auth:serve          # auth MS only`
}
${nx} test <project>          # run tests
${nx} lint <project>          # lint
${nx} build <project>         # build
${nx} g @nx/nest:resource     # generate NestJS resource
\`\`\`

## .env files to configure

| File | Key vars |
|------|----------|
${envRows}${hasClient ? '| `apps/client/.env` | `VITE_API_URL=/api` (proxied to :3001 in dev) |' : ''}

## Testing

- Unit tests: Vitest, files named \`*.unit.test.ts(x)\` in \`__tests__/\` next to source.
- Test behaviour, not implementation. Fake strategies from \`@icore/shared\` (FakeAuthStrategy etc.) serve as test doubles.
- Run: \`${nx} test <project>\`
`;

  await writeFile(join(targetDir, 'AGENTS.md'), agents);

  // ── .claude/settings.json ─────────────────────────────────────────────────
  await mkdir(join(targetDir, '.claude'), { recursive: true });

  const mcpServers: Record<string, unknown> = {
    nx: {
      command: 'npx',
      args: ['-y', '@nx/mcp@latest', '--directory', '.'],
      type: 'stdio',
    },
  };

  if (usesSupabase) {
    mcpServers['supabase'] = {
      command: 'npx',
      args: [
        '-y',
        '@supabase/mcp-server-supabase@latest',
        '--access-token',
        '<SUPABASE_PERSONAL_ACCESS_TOKEN>',
      ],
      type: 'stdio',
    };
  }

  if (usesFirebase) {
    mcpServers['firebase'] = {
      command: 'npx',
      args: ['-y', 'firebase-tools@latest', 'experimental:mcp'],
      type: 'stdio',
    };
  }

  const nxCmds = [`Bash(${nx} *)`, `Bash(${devCmd})`];
  if (pm !== 'npm') nxCmds.push(`Bash(npx nx *)`);

  const settings = {
    mcpServers,
    permissions: {
      allow: [
        ...nxCmds,
        'Bash(npx prettier *)',
        'Bash(git status)',
        'Bash(git diff *)',
        'Bash(git log *)',
      ],
    },
  };

  await writeFile(
    join(targetDir, '.claude', 'settings.json'),
    JSON.stringify(settings, null, 2) + '\n',
  );
}
