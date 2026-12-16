import { randomBytes } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { hostedServices, isMonolith, type CreateIcoreOptions } from './options.js';

// Injected at build time by tsup (see tsup.config.ts define block).
declare const ICORE_OWN_VERSION: string;

// Broker transport → the FOO_<TOKEN>_* env prefix used in the .env files.
export const TRANSPORT_ENV_TOKEN: Record<string, string> = {
  redis: 'REDIS',
  nats: 'NATS',
  mqtt: 'MQTT',
  rmq: 'RMQ',
  kafka: 'KAFKA',
};

// Broker transport → its NestJS driver dep(s). These are optional peer deps of
// @nestjs/microservices, so a project crashes on boot without them. (ioredis
// for redis already ships via the jobs/BullMQ stack.)
export const TRANSPORT_DEPS: Record<string, Record<string, string>> = {
  nats: { '@nats-io/transport-node': '^3.5.0' },
  mqtt: { mqtt: '^5.16.1' },
  rmq: { amqplib: '^2.4.2', 'amqp-connection-manager': '^5.0.1' },
  kafka: { kafkajs: '^2.2.4' },
};

export const MONGODB_DEPS: Record<string, string> = {
  mongoose: '^9.13.1',
  '@nestjs/mongoose': '^12.0.2',
  bcrypt: '^6.0.0',
  jsonwebtoken: '^9.0.3',
};

/**
 * Uncomments the `# ${PREFIX}_${TOKEN}_*=` lines in a .env for the chosen broker
 * transport (e.g. transport=rmq → uncomment AUTH_RMQ_URL + AUTH_RMQ_QUEUE).
 * tcp has no broker vars, so it's a no-op.
 */
function uncommentTransportEnv(text: string, prefix: string, transport: string): string {
  const token = TRANSPORT_ENV_TOKEN[transport];
  if (!token) return text;
  return text.replace(new RegExp(`^# (${prefix}_${token}_[A-Z0-9_]*=)`, 'gm'), '$1');
}

/**
 * Strips a transport prefix (e.g. `NOTES`, `PAYMENT`) and its comment lines
 * from the gateway .env when the matching microservice is removed, so the
 * gateway doesn't try to build a transport for a MS that isn't there.
 */
export async function stripGatewayTransport(targetDir: string, prefix: string): Promise<void> {
  const gatewayEnv = join(targetDir, 'apps/api/.env');
  try {
    const env = await readFile(gatewayEnv, 'utf8');
    const next = env
      .split('\n')
      .filter(
        (line) =>
          !line.startsWith(`${prefix}_`) &&
          !line.startsWith(`# ${prefix}_`) &&
          !line.includes(`${prefix} MS transport`),
      )
      .join('\n');
    await writeFile(gatewayEnv, next);
  } catch {
    // ignore — .env may not exist in test scaffolds
  }
}

/**
 * A provider's raw marker SDK(s) in the ROOT package.json. Kept in sync with the
 * audit's `PROVIDER_SDKS` (manifest/audit.ts). The shared `@icore/firebase-admin`
 * workspace alias is NOT a raw SDK and is owned by `removeFirebaseAdminLib`, so it
 * is intentionally excluded here.
 */
const ROOT_PROVIDER_SDKS: Record<string, string[]> = {
  supabase: ['@supabase/supabase-js'],
  cloudinary: ['cloudinary'],
  minio: ['minio'],
  r2: ['@aws-sdk/client-s3', '@aws-sdk/s3-request-presigner'],
  mongodb: ['mongoose'],
  firebase: ['firebase-admin'],
  sqlite: ['better-sqlite3', '@types/better-sqlite3'],
};

/**
 * Prune the raw provider SDK(s) of every provider NOT chosen from the generated
 * ROOT package.json. Uses the SAME chosen-set as the audit gate
 * (`{ authProvider, dbProvider, upload }`). The chosen provider's SDK and all
 * transport driver deps (nats/mqtt/amqplib/kafkajs) are left untouched — this
 * only removes the 4 unchosen marker SDKs. Run AFTER `rewriteRootPackageJson`
 * (which may have ADDED `mongoose`) so a mongodb project keeps it.
 */
export async function pruneRootProviderDeps(
  targetDir: string,
  opts: CreateIcoreOptions,
): Promise<void> {
  const chosen = new Set<string>([opts.authProvider, opts.dbProvider, opts.upload]);
  const drop = new Set<string>();
  for (const [provider, sdks] of Object.entries(ROOT_PROVIDER_SDKS)) {
    if (!chosen.has(provider)) for (const sdk of sdks) drop.add(sdk);
  }
  if (drop.size === 0) return;
  const pkgPath = join(targetDir, 'package.json');
  try {
    const pkg = JSON.parse(await readFile(pkgPath, 'utf8')) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    for (const field of ['dependencies', 'devDependencies'] as const) {
      const deps = pkg[field];
      if (!deps) continue;
      for (const sdk of drop) delete deps[sdk];
    }
    await writeFile(pkgPath, JSON.stringify(pkg, null, 2) + '\n');
  } catch {
    // package.json may be absent in partial fixtures
  }
}

export async function rewriteRootPackageJson(
  targetDir: string,
  opts: CreateIcoreOptions,
): Promise<void> {
  const pkgPath = join(targetDir, 'package.json');
  const raw = await readFile(pkgPath, 'utf8');
  const pkg = JSON.parse(raw) as Record<string, unknown>;
  pkg['name'] = opts.projectName;
  pkg['version'] = '0.0.1';
  // Record which iCore scaffold version generated this project so the landing page can display it.
  pkg['icoreVersion'] = typeof ICORE_OWN_VERSION !== 'undefined' ? ICORE_OWN_VERSION : 'unknown';
  pkg['private'] = true;
  delete (pkg as { description?: string }).description;
  // Add the chosen broker transport's driver dep(s) (see TRANSPORT_DEPS).
  const transportDeps = TRANSPORT_DEPS[opts.transport];
  if (transportDeps) {
    const deps = (pkg['dependencies'] ??= {}) as Record<string, string>;
    Object.assign(deps, transportDeps);
  }
  // Add MongoDB dependencies if MongoDB is used as a provider for Auth, DB, or Storage.
  if (
    opts.authProvider === 'mongodb' ||
    opts.dbProvider === 'mongodb' ||
    opts.upload === 'mongodb'
  ) {
    const deps = (pkg['dependencies'] ??= {}) as Record<string, string>;
    Object.assign(deps, MONGODB_DEPS);
  }
  // @types/bcrypt and @types/jsonwebtoken are devDeps of the postgres/mongodb
  // auth-strategy libs, but pnpm strict isolation does not hoist them to root
  // node_modules — TypeScript can't find them during nx build, which runs
  // from root. Add to root devDependencies when either provider is chosen.
  if (opts.authProvider === 'mongodb' || opts.authProvider === 'postgres') {
    const devDeps = (pkg['devDependencies'] ??= {}) as Record<string, string>;
    devDeps['@types/bcrypt'] = '^6.0.0';
    devDeps['@types/jsonwebtoken'] = '^9.0.10';
  }
  // Remove the yarn-specific packageManager field for npm/pnpm so corepack doesn't reject them.
  // For yarn, update it to the current version (corepack uses this to download the runtime).
  if (opts.packageManager !== 'yarn') {
    delete (pkg as { packageManager?: string }).packageManager;
  } else {
    // Read the pinned yarn version from .yarnrc.yml so it stays in sync automatically.
    try {
      const yarnrc = await readFile(join(targetDir, '.yarnrc.yml'), 'utf8');
      const match = yarnrc.match(/^yarnPath:\s*.+yarn-(\d+\.\d+\.\d+)\.cjs/m);
      if (match?.[1]) {
        pkg['packageManager'] = `yarn@${match[1]}`;
      }
    } catch {
      // ignore — fallback below
    }
    // If packageManager is not set or points to old fallback, scan .yarn/releases
    if (!pkg['packageManager'] || pkg['packageManager'] === 'yarn@4.5.0') {
      try {
        const releases = await readdir(join(targetDir, '.yarn', 'releases'));
        const yarnBin = releases.find((f) => f.startsWith('yarn-') && f.endsWith('.cjs'));
        const vMatch = yarnBin?.match(/^yarn-(\d+\.\d+\.\d+)\.cjs$/);
        if (vMatch?.[1]) {
          pkg['packageManager'] = `yarn@${vMatch[1]}`;
        }
      } catch {
        // ignore — keep whatever the template had
      }
    }
  }
  // pnpm 9+ no longer reads the "pnpm" key from package.json — settings now
  // live in pnpm-workspace.yaml. The pnpm-workspace.yaml is written by
  // writePnpmWorkspace(); nothing goes into package.json for pnpm.
  delete (pkg as { pnpm?: unknown }).pnpm;

  // Prune dead workspace globs.
  // apps/templates/* is always removed by selectClientTemplate.
  // auth/storage/db strategy dirs are removed when their provider is 'none'.
  // apps/microservices/* is empty when every MS is disabled.
  const noMs =
    opts.authProvider === 'none' &&
    opts.upload === 'none' &&
    opts.payment === 'none' &&
    opts.jobs === 'none' &&
    opts.ai === 'none' &&
    opts.example === 'none';
  const ws = (pkg as { workspaces?: string[] }).workspaces;
  if (ws) {
    (pkg as { workspaces?: string[] }).workspaces = ws.filter((entry) => {
      if (entry === 'apps/templates/*') return false;
      if (entry === 'apps/microservices/*' && noMs) return false;
      if (entry === 'libs/auth-strategies/*' && opts.authProvider === 'none') return false;
      if (entry === 'libs/storage-strategies/*' && opts.upload === 'none') return false;
      if (entry === 'libs/db-strategies/*' && opts.dbProvider === 'none') return false;
      return true;
    });
  }

  // Prune deps that only apply to specific providers/features.
  const rootDeps = (pkg as { dependencies?: Record<string, string> }).dependencies ?? {};
  const rootDevDeps = (pkg as { devDependencies?: Record<string, string> }).devDependencies ?? {};
  if (opts.authProvider === 'none') {
    delete rootDeps['cookie-parser'];
    delete rootDevDeps['@types/cookie-parser'];
  }
  if (opts.upload === 'none') {
    delete rootDevDeps['@types/multer'];
  }
  if (noMs) {
    delete rootDeps['@nestjs/microservices'];
  }
  if (opts.example === 'none') {
    const scripts = (pkg as { scripts?: Record<string, string> }).scripts;
    if (scripts) delete scripts['remove-notes'];
  }
  const scripts = (pkg as { scripts?: Record<string, string> }).scripts;
  if (scripts?.['dev'] && isMonolith(opts)) {
    // `dev` runs one process for the gateway + hosted services, plus the client and the services
    // that stay separate; the classic one-process-per-service command stays as `dev:services`.
    const serveAll = scripts['dev'];
    scripts['dev'] = `${serveAll} -p ${monolithDevProjects(opts).join(',')}`;
    scripts['dev:services'] = `${serveAll} --exclude=monolith`;
  }

  await writeFile(pkgPath, JSON.stringify(pkg, null, 2) + '\n');
}

/** Nx projects `dev` serves in a monolith project: the host, the client, the separate services. */
function monolithDevProjects(opts: CreateIcoreOptions): string[] {
  const projects = ['monolith'];
  if (opts.ui !== 'none') projects.push('client');
  if (opts.payment !== 'none') projects.push('payment');
  if (opts.jobs !== 'none') projects.push('jobs');
  if (opts.ai !== 'none') projects.push('ai-orchestrator');
  return projects;
}

/** Credentials of the compose `postgres` service (docker-compose.yml defaults). */
export const LOCAL_POSTGRES_URL = 'postgresql://icore:icore@localhost:5432/icore';
/** Default root password of the compose `minio` service. */
const LOCAL_MINIO_SECRET = 'change-me-minio';

export async function writeAuthEnv(targetDir: string, opts: CreateIcoreOptions): Promise<void> {
  const envExample = join(targetDir, 'apps/microservices/auth/.env.example');
  const env = await readFile(envExample, 'utf8');
  let next = env
    .replace(/^AUTH_PROVIDER=.*$/m, `AUTH_PROVIDER=${opts.authProvider}`)
    .replace(/^AUTH_TRANSPORT=.*$/m, `AUTH_TRANSPORT=${opts.transport}`);
  next = uncommentTransportEnv(next, 'AUTH', opts.transport);
  if (opts.authProvider === 'mongodb') {
    next +=
      '\nMONGODB_URI=mongodb://localhost:27017/icore-auth\nJWT_SECRET=change-me-in-production\n';
  }
  if (opts.authProvider === 'postgres') {
    next += `\nPOSTGRES_URL=${LOCAL_POSTGRES_URL}\nJWT_SECRET=${randomBytes(32).toString('hex')}\n`;
  }
  await writeFile(join(targetDir, 'apps/microservices/auth/.env'), next);
}

export async function writeUploadEnv(targetDir: string, opts: CreateIcoreOptions): Promise<void> {
  if (opts.upload === 'none') return;
  const envExample = join(targetDir, 'apps/microservices/upload/.env.example');
  const env = await readFile(envExample, 'utf8');
  let next = env
    .replace(/^STORAGE_PROVIDER=.*$/m, `STORAGE_PROVIDER=${opts.upload}`)
    .replace(/^UPLOAD_TRANSPORT=.*$/m, `UPLOAD_TRANSPORT=${opts.transport}`);
  next = uncommentTransportEnv(next, 'UPLOAD', opts.transport);
  if (opts.upload === 'mongodb') {
    next += '\nMONGODB_URI=mongodb://localhost:27017/icore-upload\n';
  }
  if (opts.upload === 'minio') {
    // The compose `minio` service's root password default; the key must match it to log in.
    next = next.replace(/^MINIO_SECRET_KEY=.*$/m, `MINIO_SECRET_KEY=${LOCAL_MINIO_SECRET}`);
  }
  if (opts.upload === 'r2') {
    next +=
      '\nR2_ACCOUNT_ID=<cloudflare-account-id>\nR2_ACCESS_KEY_ID=<r2-access-key-id>\nR2_SECRET_ACCESS_KEY=<r2-secret-access-key>\nR2_BUCKET=icore-uploads\n';
  }
  await writeFile(join(targetDir, 'apps/microservices/upload/.env'), next);
}

export async function writeNotesEnv(targetDir: string, opts: CreateIcoreOptions): Promise<void> {
  if (opts.example === 'none') return;
  const envExample = join(targetDir, 'apps/microservices/notes/.env.example');
  try {
    const env = await readFile(envExample, 'utf8');
    let next = env.replace(/^NOTES_TRANSPORT=.*$/m, `NOTES_TRANSPORT=${opts.transport}`);
    next = uncommentTransportEnv(next, 'NOTES', opts.transport);
    if (opts.dbProvider === 'sqlite') {
      next += '\nSQLITE_DB_PATH=./sqlite/app.db\nSQLITE_WAL=true\nSQLITE_BUSY_TIMEOUT=5000\n';
    }
    if (opts.dbProvider === 'd1') {
      next +=
        '\nD1_ACCOUNT_ID=<cloudflare-account-id>\nD1_DATABASE_ID=<d1-database-id>\nD1_API_TOKEN=<cloudflare-api-token>\n';
    }
    await writeFile(join(targetDir, 'apps/microservices/notes/.env'), next);
  } catch {
    // notes .env.example may not exist in older snapshots
  }
}

export async function writeGatewayEnv(targetDir: string, opts: CreateIcoreOptions): Promise<void> {
  const envExample = join(targetDir, 'apps/api/.env.example');
  const env = await readFile(envExample, 'utf8');
  let next = env
    .replace(/^AUTH_TRANSPORT=.*$/m, `AUTH_TRANSPORT=${opts.transport}`)
    .replace(/^UPLOAD_TRANSPORT=.*$/m, `UPLOAD_TRANSPORT=${opts.transport}`)
    .replace(/^NOTES_TRANSPORT=.*$/m, `NOTES_TRANSPORT=${opts.transport}`)
    .replace(/^PAYMENT_TRANSPORT=.*$/m, `PAYMENT_TRANSPORT=${opts.transport}`)
    .replace(/^AI_TRANSPORT=.*$/m, `AI_TRANSPORT=${opts.transport}`);
  for (const prefix of ['AUTH', 'UPLOAD', 'NOTES', 'PAYMENT', 'AI']) {
    next = uncommentTransportEnv(next, prefix, opts.transport);
  }
  if (opts.session === 'memory' && opts.authProvider !== 'none') {
    next = next.replace(/^SESSION_REDIS_URL=.*$/m, 'SESSION_STORE=memory');
  }
  if (opts.authProvider === 'none') {
    next = next
      .split('\n')
      .filter((line) => !line.startsWith('AUTH_') && !line.startsWith('# AUTH_'))
      .join('\n');
  }
  await writeFile(join(targetDir, 'apps/api/.env'), next);
}

export async function writeRootEnv(targetDir: string, opts: CreateIcoreOptions): Promise<void> {
  const lines = [
    `# Database provider used by application data microservices.`,
    `# Independent of AUTH_PROVIDER — mix-and-match supported.`,
    `DB_PROVIDER=${opts.dbProvider}`,
    ``,
  ];
  if (opts.dbProvider === 'mongodb') {
    lines.push(`MONGODB_URI=mongodb://localhost:27017/icore-data`);
    lines.push(``);
  }
  if (opts.dbProvider === 'postgres') {
    lines.push(`POSTGRES_URL=${LOCAL_POSTGRES_URL}`);
    lines.push(``);
  }
  if (opts.dbProvider === 'd1') {
    // Root .env is the fallback env file for notes AND ai-orchestrator (ai-usage
    // tracking wires D1DbModule too), so the D1 credentials must live here.
    lines.push(`D1_ACCOUNT_ID=<cloudflare-account-id>`);
    lines.push(`D1_DATABASE_ID=<d1-database-id>`);
    lines.push(`D1_API_TOKEN=<cloudflare-api-token>`);
    lines.push(``);
  }
  await writeFile(join(targetDir, '.env'), lines.join('\n'));
}

// authProvider values that implement startOAuth/sendMagicLink/password reset.
// postgres and mongodb throw not_implemented for all of them, so their
// generated client must not surface the OAuth buttons, the magic-link toggle
// or the forgot-password link.
const OAUTH_MAGIC_LINK_PROVIDERS: ReadonlySet<CreateIcoreOptions['authProvider']> = new Set([
  'supabase',
  'firebase',
]);

export async function writeClientEnv(targetDir: string, opts: CreateIcoreOptions): Promise<void> {
  const envExample = join(targetDir, 'apps/client/.env.example');
  try {
    const env = await readFile(envExample, 'utf8');
    const supported = OAUTH_MAGIC_LINK_PROVIDERS.has(opts.authProvider);
    // client-antd and client-mui now ship an AuthBootstrap component (parity
    // with client-shadcn) that resolves the session cookie on mount, so the
    // OAuth round-trip (gateway redirects to /dashboard with cookies set, no
    // token in the URL) works for every UI template. OAuth availability
    // follows the auth-provider capability alone.
    const oauth = supported;
    const next = env
      .replace(/^VITE_AUTH_HAS_OAUTH=.*$/m, `VITE_AUTH_HAS_OAUTH=${oauth}`)
      .replace(/^VITE_AUTH_HAS_MAGIC_LINK=.*$/m, `VITE_AUTH_HAS_MAGIC_LINK=${supported}`)
      .replace(/^VITE_AUTH_HAS_PASSWORD_RESET=.*$/m, `VITE_AUTH_HAS_PASSWORD_RESET=${supported}`);
    await writeFile(join(targetDir, 'apps/client/.env'), next);
  } catch {
    // .env.example may not exist in older snapshots
  }
}

export async function writePaymentEnv(targetDir: string, opts: CreateIcoreOptions): Promise<void> {
  if (opts.payment === 'none') return;
  const envExample = join(targetDir, 'apps/microservices/payment/.env.example');
  try {
    const env = await readFile(envExample, 'utf8');
    let next = env
      .replace(/^PAYMENT_PROVIDER=.*$/m, `PAYMENT_PROVIDER=${opts.payment}`)
      .replace(/^PAYMENT_TRANSPORT=.*$/m, `PAYMENT_TRANSPORT=${opts.transport}`);
    next = uncommentTransportEnv(next, 'PAYMENT', opts.transport);
    await writeFile(join(targetDir, 'apps/microservices/payment/.env'), next);
  } catch {
    // payment MS not present in template — older snapshots predate Plan 9
  }
}

export async function writeAiEnv(targetDir: string, opts: CreateIcoreOptions): Promise<void> {
  if (opts.ai === 'none') return;
  const envExample = join(targetDir, 'apps/microservices/ai-orchestrator/.env.example');
  try {
    const env = await readFile(envExample, 'utf8');
    let next = env.replace(/^AI_TRANSPORT=.*$/m, `AI_TRANSPORT=${opts.transport}`);
    next = uncommentTransportEnv(next, 'AI', opts.transport);
    await writeFile(join(targetDir, 'apps/microservices/ai-orchestrator/.env'), next);
  } catch {
    // ai-orchestrator MS not present in template — older snapshots predate this feature
  }
}

const MONOLITH_ENV_HEADER = `# One env file for the monolith process: the gateway and the hosted services (HOSTED).
# Their transport is always \`local\` (set in code, never here), so this file has no transport
# variables for them. Assembled from the gateway's and the hosted services' own .env files, each
# key once (the first file that has it wins). Those files stay as they are for a split
# (\`dev:services\`). Variables already set in the environment win over this file.
`;

/**
 * `apps/monolith/.env` and `.env.example` for `--architecture=monolith`: the union of the
 * gateway's and each hosted service's `.env` exactly as their writers above produced them (so no
 * key list is repeated here), minus the hosted services' transport variables (`local` is set in
 * code), each key once. Services that stay separate (payment, ai) keep their transport keys,
 * which the gateway `.env` only still has when the feature exists. Run after
 * `cleanupUnusedFeatures`, which strips the gateway `.env` per feature.
 */
export async function writeMonolithEnv(targetDir: string, opts: CreateIcoreOptions): Promise<void> {
  if (!isMonolith(opts)) return;
  const hosted = hostedServices(opts);
  const tokens = Object.values(TRANSPORT_ENV_TOKEN).join('|');
  const hostedTransport = new RegExp(
    `^(# )?(${hosted.map((s) => s.prefix).join('|')})_(TRANSPORT|HOST|PORT|(${tokens})_[A-Z0-9_]*)=`,
  );
  const transportComment = new RegExp(
    `^# (${hosted.map((s) => s.name).join('|')}) MS transport — |^# Transport \\(gateway ↔ this MS\\)`,
    'i',
  );

  const sources = [
    { label: 'Gateway (apps/api/.env)', file: 'apps/api/.env' },
    ...hosted.map((s) => ({
      label: `${s.name} service (apps/microservices/${s.name}/.env)`,
      file: `apps/microservices/${s.name}/.env`,
    })),
  ];
  const seen = new Set<string>();
  const sections: string[] = [];
  for (const { label, file } of sources) {
    let text = await readFile(join(targetDir, file), 'utf8');
    if (file === 'apps/api/.env' && opts.authProvider !== 'none' && opts.session !== 'memory') {
      // The gateway leaves SESSION_STORE unset for Redis (the default); name it here so the one
      // file shows the choice.
      text = text.replace(/^SESSION_REDIS_URL=/m, 'SESSION_STORE=redis\nSESSION_REDIS_URL=');
    }
    // The notes template keeps a placeholder DB_PROVIDER; the project's choice is in the root .env.
    text = text.replace(/^DB_PROVIDER=.*$/m, `DB_PROVIDER=${opts.dbProvider}`);
    // Per paragraph (blank-line separated), so a comment goes with the keys it describes: a
    // paragraph whose every (commented) key is dropped is dropped whole.
    const isKeyLine = (line: string) => /^(# )?[A-Z][A-Z0-9_]*=/.test(line);
    const paragraphs = text.split(/\n\s*\n/).flatMap((paragraph) => {
      const lines = paragraph.split('\n');
      const kept = lines.filter((line) => {
        if (hostedTransport.test(line) || transportComment.test(line)) return false;
        const key = /^([A-Z][A-Z0-9_]*)=/.exec(line)?.[1];
        if (!key) return true;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      const emptied = lines.some(isKeyLine) && !kept.some(isKeyLine);
      return emptied || kept.join('').trim() === '' ? [] : [kept.join('\n')];
    });
    const body = paragraphs.join('\n\n').trim();
    if (body) sections.push(`# --- ${label} ---\n${body}\n`);
  }
  const header = MONOLITH_ENV_HEADER.replace('HOSTED', hosted.map((s) => s.name).join(', '));
  const env = [header, ...sections].join('\n');
  await writeFile(join(targetDir, 'apps/monolith/.env.example'), env);
  await writeFile(join(targetDir, 'apps/monolith/.env'), env);
}

// Default TCP ports of the gateway-proxied MSs that ship in docker-compose.yml
// (match each MS .env.example). Payment/ai are already tcp in the template.
const COMPOSE_TCP_PORTS: Record<string, number> = { AUTH: 4001, UPLOAD: 4002, NOTES: 4004 };

/**
 * docker-compose.yml is templated with `*_TRANSPORT: redis` for auth, upload + notes
 * (MS and gateway sides). Rewrite those to the transport the user picked:
 *  - redis: untouched.
 *  - tcp: MS binds 0.0.0.0:<port>, gateway targets the compose service name; the
 *    MS no longer depends_on redis (the gateway still does — BFF session store).
 *  - nats/mqtt/rmq/kafka: transport value flipped, the redis URL dropped. No
 *    broker service ships in compose, so the broker URL must come from .env.docker.
 * Must run AFTER the strip passes — a stripped service/line simply doesn't match.
 */
export async function rewriteComposeTransport(
  targetDir: string,
  opts: CreateIcoreOptions,
): Promise<void> {
  if (opts.transport === 'redis') return;
  const composePath = join(targetDir, 'docker-compose.yml');
  let compose: string;
  try {
    compose = await readFile(composePath, 'utf8');
  } catch {
    return;
  }
  const token = TRANSPORT_ENV_TOKEN[opts.transport];
  const services: { prefix: string; service: string }[] = [
    { prefix: 'AUTH', service: 'auth' },
    { prefix: 'UPLOAD', service: 'upload' },
    { prefix: 'NOTES', service: 'notes' },
  ];
  const pair = (prefix: string) =>
    new RegExp(`( {6})${prefix}_TRANSPORT: redis\\n {6}${prefix}_REDIS_URL:[^\\n]*`, 'g');
  const replacement = (prefix: string, service: string, side: 'ms' | 'gateway') =>
    opts.transport === 'tcp'
      ? `      ${prefix}_TRANSPORT: tcp\n` +
        `      ${prefix}_HOST: ${side === 'ms' ? '0.0.0.0' : service}\n` +
        `      ${prefix}_PORT: ${COMPOSE_TCP_PORTS[prefix]}`
      : `      ${prefix}_TRANSPORT: ${opts.transport}\n` +
        `      # ${prefix}_${token}_*: set in .env.docker — no ${opts.transport} service ships in this compose`;

  for (const { prefix, service } of services) {
    const msBlock = new RegExp(
      `(\\n {2}${service}:\\n[\\s\\S]+?)(?=\\n {2}\\w+:|\\nnetworks:|\\nvolumes:)`,
    );
    compose = compose.replace(msBlock, (block) => {
      let next = block.replace(pair(prefix), replacement(prefix, service, 'ms'));
      if (opts.transport === 'tcp') {
        next = next.replace(/\n {4}depends_on:\n {6}redis:\n {8}condition: service_healthy/, '');
      }
      return next;
    });
    // Whatever pair is left belongs to the gateway block.
    compose = compose.replace(pair(prefix), replacement(prefix, service, 'gateway'));
  }
  await writeFile(composePath, compose);
}

/**
 * --session=memory: the gateway keeps sessions in-process (SESSION_STORE=memory)
 * instead of in Redis. In docker-compose that means: gateway env switches, and —
 * only if nothing else needs Redis (no BullMQ, transport is not `redis`) — the
 * Redis service, its volume and every `depends_on: redis` are removed.
 * Choosing `memory` at generation time IS the explicit acknowledgment production
 * needs, so the container (NODE_ENV=production) gets SESSION_STORE_ALLOW_MEMORY.
 * auth=none has no sessions at all: untouched. Run AFTER rewriteComposeTransport
 * and the strip passes.
 */
export async function rewriteComposeSession(
  targetDir: string,
  opts: CreateIcoreOptions,
): Promise<void> {
  if (opts.session !== 'memory' || opts.authProvider === 'none') return;
  const composePath = join(targetDir, 'docker-compose.yml');
  let compose: string;
  try {
    compose = await readFile(composePath, 'utf8');
  } catch {
    return;
  }
  compose = compose.replace(
    / {6}# BFF session store[\s\S]*?SESSION_REDIS_URL: [^\n]*/,
    `      # --session=memory: sessions live in the gateway process (no Redis for them).\n` +
      `      # A restart logs everyone out; run exactly ONE gateway instance.\n` +
      `      SESSION_STORE: memory\n` +
      `      SESSION_STORE_ALLOW_MEMORY: 'true'`,
  );
  const redisStillNeeded = opts.jobs === 'bullmq' || opts.transport === 'redis';
  if (!redisStillNeeded) {
    compose = compose
      .replace(/\n {2}redis:\n(?: {4}[^\n]*\n)*? {4}networks: \[icore\]\n/, '\n')
      // a service whose ONLY dependency was redis loses the whole block (a bare
      // `depends_on:` is invalid compose) — broker transports keep it on auth/upload
      .replace(/\n {4}depends_on:\n {6}redis:\n {8}condition: service_healthy(?=\n {4}\S)/g, '')
      .replace(/\n {6}redis:\n {8}condition: service_healthy/g, '')
      .replace(/\n {2}icore_redis_data:/, '');
  }
  await writeFile(composePath, compose);
}

const composeBlock = (compose: string, service: string): string | undefined =>
  new RegExp(
    `\\n {2}${service}:\\n[\\s\\S]+?(?=\\n {2}[\\w-]+:|\\n {2}#|\\nnetworks:|\\nvolumes:)`,
  ).exec(compose)?.[0];

/** The lines (6+ spaces deep) under a service block's 4-space `key:`. */
function composeSection(block: string | undefined, key: string): string[] {
  if (!block) return [];
  const out: string[] = [];
  let inside = false;
  for (const line of block.split('\n')) {
    if (/^ {4}\S/.test(line)) inside = line === `    ${key}:`;
    else if (inside && /^ {6}/.test(line)) out.push(line);
  }
  return out;
}

/**
 * --architecture=monolith (owner decision): compose runs ONE app container by default, the
 * `monolith` service (Dockerfile.monolith), next to postgres/redis/minio. The gateway and the
 * services the monolith hosts (auth, upload, notes) stay defined but sit behind compose profile
 * `services`, so splitting a service out is a profile switch, not a file edit. payment, jobs and
 * ai are separate processes in a monolith too (the monolith calls them over their transport), so
 * they get NO profile: hiding them would leave the default monolith without its features.
 *
 * The monolith takes the gateway's environment minus the hosted services' transport entries (the
 * monolith host sets those to `local` in code), plus the hosted services' own compose env (the
 * in-network minio address). It depends on what the gateway depends on minus the hosted services;
 * on redis only while its env still points at Redis (session store, BullMQ board).
 * Run AFTER rewriteComposeTransport, rewriteComposeSession and the strip passes.
 */
export async function rewriteComposeArchitecture(
  targetDir: string,
  opts: CreateIcoreOptions,
): Promise<void> {
  if (!isMonolith(opts)) return;
  const composePath = join(targetDir, 'docker-compose.yml');
  let compose: string;
  try {
    compose = await readFile(composePath, 'utf8');
  } catch {
    return;
  }
  const gateway = composeBlock(compose, 'gateway');
  if (!gateway) return;
  // Compose services the monolith hosts in process, and the env lines (or broker-transport hint
  // comments) that belong to them.
  const hosted = hostedServices(opts);
  const hostedNames = hosted.map((s) => s.name);
  const hostedEnvLine = new RegExp(`^ {6}(?:# )?(?:${hosted.map((s) => s.prefix).join('|')})_`);

  const env = [
    ...composeSection(gateway, 'environment'),
    ...hostedNames.flatMap((s) => composeSection(composeBlock(compose, s), 'environment')),
  ].filter((line) => !hostedEnvLine.test(line));
  const usesRedis = env.some((line) => /^ {6}[A-Z_]+: redis:\/\/redis[:/]/.test(line));

  const deps: string[] = [];
  const gatewayDeps = composeSection(gateway, 'depends_on');
  gatewayDeps.forEach((line, i) => {
    const name = /^ {6}([\w-]+):$/.exec(line)?.[1];
    const condition = gatewayDeps[i + 1];
    if (!name || condition === undefined) return;
    if (hostedNames.includes(name) || (name === 'redis' && !usesRedis)) return;
    deps.push(line, condition);
  });

  const monolith = [
    '  # The default app container: the gateway with auth/upload/notes in one process',
    '  # (apps/monolith). The split-out gateway and services are under profile `services`;',
    '  # the gateway publishes the same port 3001, so run it or the monolith, not both.',
    '  monolith:',
    '    build:',
    '      context: .',
    '      dockerfile: Dockerfile.monolith',
    '    env_file: .env.docker',
    ...(env.length ? ['    environment:', ...env] : []),
    '    ports:',
    "      - '3001:3001'",
    ...(deps.length ? ['    depends_on:', ...deps] : []),
    '    networks: [icore]',
    '    restart: unless-stopped',
  ].join('\n');

  for (const service of ['gateway', ...hostedNames]) {
    compose = compose.replace(
      new RegExp(`\\n {2}${service}:\\n`),
      `\n  ${service}:\n    profiles: [services]\n`,
    );
  }
  compose = compose.replace(/\nnetworks:/, `\n${monolith}\n\nnetworks:`);
  await writeFile(composePath, compose);
}
