import * as p from '@clack/prompts';
import { resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig, validateConfig } from './config.js';
import { validateOptions } from './options.js';
import type {
  AuthProvider,
  DbProvider,
  UploadProvider,
  PaymentProvider,
  JobsProvider,
  AiProvider,
  ExampleMode,
  UiLibrary,
  ApiStyle,
  PackageManager,
  MsTransport,
  CreateIcoreOptions,
  SessionStoreKind,
  HostKind,
  ArchitectureKind,
} from './options.js';

function detectPackageManager(): PackageManager {
  const ua = process.env['npm_config_user_agent'] ?? '';
  if (ua.startsWith('yarn/')) return 'yarn';
  if (ua.startsWith('pnpm/')) return 'pnpm';
  if (ua.startsWith('npm/')) return 'npm';
  return 'yarn';
}

export async function readSelfVersion(): Promise<string | null> {
  try {
    const here = dirname(fileURLToPath(import.meta.url));
    // Try bundled path first: dist/cli.js → ../package.json
    // Fall back to source path: src/lib/prompts.ts → ../../package.json
    const paths = [join(here, '..', 'package.json'), join(here, '..', '..', 'package.json')];
    for (const path of paths) {
      try {
        const pkgRaw = await readFile(path, 'utf8');
        const pkg = JSON.parse(pkgRaw) as { version?: string };
        return pkg.version ?? null;
      } catch {
        // Try next path
      }
    }
    return null;
  } catch {
    return null;
  }
}

export async function fetchLatestVersion(timeoutMs = 1500): Promise<string | null> {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const res = await fetch(
      'https://registry.npmjs.org/-/package/@idevconn/create-icore/dist-tags',
      { signal: ctrl.signal },
    );
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as { latest?: string };
    return data.latest ?? null;
  } catch {
    return null;
  }
}

export interface PromptInput {
  argv: string[];
  cwd: string;
  /**
   * No terminal to ask on (CI, pipes, agents). Every choice must then arrive as a flag (or
   * `--yes` accepts the defaults); a missing one is an error instead of a prompt that
   * waits forever and exits 0 having created nothing.
   */
  nonInteractive?: boolean;
}

export type ParsedFlags = Partial<CreateIcoreOptions> & {
  projectName?: string;
  _configPath?: string;
  /** `--yes` / `-y`: accept the default for every question not answered by a flag. */
  yes?: boolean;
  /** `--local`: the no-account preset (postgres auth + db, MinIO uploads); explicit flags win. */
  local?: boolean;
};

export function parseFlags(argv: string[]): ParsedFlags {
  const out: ParsedFlags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--') continue;
    if (a === '-y') {
      out.yes = true;
      continue;
    }
    if (!a || !a.startsWith('--')) {
      if (a && !out.projectName) out.projectName = a;
      continue;
    }
    const isBoolFlag = a === '--no-git' || a === '--no-install' || a === '--yes' || a === '--local';
    const parts = a.includes('=') ? a.split('=', 2) : isBoolFlag ? [a, ''] : [a, argv[++i]];
    const k = parts[0] ?? '';
    const vIn = parts[1];
    const key = k.slice(2);
    const v = (vIn ?? '') as string;
    switch (key) {
      case 'host':
        out.host = v as HostKind;
        break;
      case 'architecture':
        out.architecture = v as ArchitectureKind;
        break;
      case 'auth':
        out.authProvider = v as AuthProvider;
        break;
      case 'db':
        out.dbProvider = v as DbProvider;
        break;
      case 'upload':
        out.upload = v as UploadProvider;
        break;
      case 'storage':
        process.stderr.write('Warning: --storage is deprecated, use --upload\n');
        out.upload = v as UploadProvider;
        break;
      case 'payment':
        out.payment = v as PaymentProvider;
        break;
      case 'jobs':
        out.jobs = v as JobsProvider;
        break;
      case 'ai':
        out.ai = v as AiProvider;
        break;
      case 'example':
        out.example = v as ExampleMode;
        break;
      case 'ui':
        out.ui = v as UiLibrary;
        break;
      case 'api':
        out.api = v as ApiStyle;
        break;
      case 'transport':
        out.transport = v as MsTransport;
        break;
      case 'session':
        out.session = v as SessionStoreKind;
        break;
      case 'package-manager':
        out.packageManager = v as PackageManager;
        break;
      case 'no-git':
        out.initGit = false;
        break;
      case 'no-install':
        out.install = false;
        break;
      case 'yes':
        out.yes = true;
        break;
      case 'local':
        out.local = true;
        break;
      case 'config':
        out._configPath = v;
        break;
      default:
        process.stderr.write(`Warning: unknown flag --${key} (ignored)\n`);
    }
  }
  return out;
}

type SelectConfig = {
  message: string;
  options: { value: string; label: string }[];
  initialValue?: string;
};

export async function collectOptions({
  argv,
  cwd,
  nonInteractive = false,
}: PromptInput): Promise<CreateIcoreOptions> {
  const flags = parseFlags(argv);
  const configPath = flags._configPath;
  delete flags._configPath;
  Object.assign(flags, validateConfig(flags, 'flag'));

  if (configPath) {
    const configValues = await loadConfig(configPath);
    // Spread order: config values first, CLI flags win on top
    Object.assign(flags, { ...configValues, ...flags });
  }

  // `--yes` takes the default of every unanswered question; without a TTY an unanswered
  // question is an error, collected so the message lists ALL missing flags at once.
  const useDefaults = flags.yes === true;
  const askNobody = useDefaults || nonInteractive;
  const missing: string[] = [];
  const choose = async (flag: string, config: SelectConfig): Promise<unknown> => {
    if (!askNobody) return p.select(config);
    if (!useDefaults) missing.push(`--${flag}`);
    return config.initialValue ?? config.options[0]?.value;
  };

  if (askNobody && !flags.projectName) {
    throw new Error(
      'Project name required when running without prompts: create-icore <name> [flags] --yes',
    );
  }

  const [selfVersion, latestVersion] = await Promise.all([readSelfVersion(), fetchLatestVersion()]);

  const versionTag = selfVersion ? ` v${selfVersion}` : '';
  p.intro(`iCore${versionTag} — bootstrap a new project`);

  if (selfVersion && latestVersion && selfVersion !== latestVersion) {
    p.note(
      `You are running v${selfVersion} but v${latestVersion} is on npm.\n` +
        `Re-run with @latest to refresh:\n` +
        `  npm init @idevconn/icore@latest <name> -- …`,
      'Newer version available',
    );
  }

  const projectName =
    flags.projectName ??
    ((await p.text({
      message: 'Project name',
      placeholder: 'my-app',
      validate: (v) => (v && /^[a-z0-9-]+$/i.test(v) ? undefined : 'Use letters, digits, hyphens'),
    })) as string);
  if (p.isCancel(projectName)) throw new Error('cancelled');

  const hostAnswer =
    flags.host ??
    ((await choose('host', {
      message: 'Where will the project run?',
      options: [
        { value: 'node', label: 'Node processes (Docker / VPS) — the default' },
        {
          value: 'cloudflare',
          label: 'Cloudflare Workers — one Worker, D1 + R2 (Supabase for auth only)',
        },
      ],
      initialValue: 'node' as HostKind,
    })) as HostKind);
  if (p.isCancel(hostAnswer)) throw new Error('cancelled');
  // Anything but an explicit Cloudflare answer is the classic Node deployment.
  const host: HostKind = hostAnswer === 'cloudflare' ? 'cloudflare' : 'node';
  const cf = host === 'cloudflare';

  // Never required without a terminal (older scripts keep working): there it silently defaults.
  // The flag is read on Cloudflare too, so validateOptions can raise the conflict. The question
  // itself is asked on the Node host only (the Worker is already one process).
  const architecture: ArchitectureKind =
    flags.architecture ??
    (cf || askNobody
      ? 'microservices'
      : ((await p.select({
          message: 'Process layout',
          options: [
            {
              value: 'microservices' as ArchitectureKind,
              label: 'Microservices — one process per service (the default)',
            },
            {
              value: 'monolith' as ArchitectureKind,
              label: 'Monolith — gateway and services in one process, split later if needed',
            },
          ],
          initialValue: 'microservices' as ArchitectureKind,
        })) as ArchitectureKind));
  if (p.isCancel(architecture)) throw new Error('cancelled');

  // The no-account preset: only offered when nothing already picks a provider.
  const providerChosen = flags.authProvider || flags.dbProvider || flags.upload;
  let local = flags.local === true;
  if (flags.local === undefined && !cf && !askNobody && !providerChosen) {
    const start = await p.select({
      message: 'How do you want to start?',
      options: [
        {
          value: true,
          label: 'Local, no accounts — Postgres + MinIO from docker compose (try it in minutes)',
        },
        { value: false, label: 'Choose providers — Supabase, Firebase, MongoDB, …' },
      ],
      initialValue: false,
    });
    if (p.isCancel(start)) throw new Error('cancelled');
    local = start === true;
  }

  const authProvider =
    flags.authProvider ??
    (local && !cf ? ('postgres' as AuthProvider) : undefined) ??
    ((await choose('auth', {
      message: 'Auth provider',
      options: [
        { value: 'supabase', label: 'Supabase' },
        ...(cf
          ? []
          : [
              { value: 'firebase', label: 'Firebase' },
              { value: 'mongodb', label: 'MongoDB (Custom Auth)' },
              { value: 'postgres', label: 'PostgreSQL (direct, postgres.js + bcrypt + JWT)' },
            ]),
        { value: 'none', label: 'None — no login, open API (simple SPA)' },
      ],
    })) as AuthProvider);
  if (p.isCancel(authProvider)) throw new Error('cancelled');

  const dbProvider: DbProvider =
    flags.dbProvider ??
    (local && !cf && authProvider !== 'none' ? 'postgres' : undefined) ??
    (authProvider === 'none'
      ? 'none'
      : cf
        ? 'd1'
        : ((await choose('db', {
            message: 'Database backend',
            options: [
              { value: 'supabase', label: 'Supabase Postgres' },
              { value: 'firebase', label: 'Firestore' },
              { value: 'mongodb', label: 'MongoDB' },
              { value: 'postgres', label: 'PostgreSQL (direct, postgres.js)' },
              { value: 'sqlite', label: 'SQLite (local file-based, WAL mode)' },
              { value: 'd1', label: 'Cloudflare D1 (SQLite over REST)' },
            ],
            initialValue: authProvider as DbProvider,
          })) as DbProvider));
  if (p.isCancel(dbProvider)) throw new Error('cancelled');

  const upload =
    flags.upload ??
    (local && !cf ? ('minio' as UploadProvider) : undefined) ??
    ((await choose('upload', {
      message: 'File upload provider',
      options: cf
        ? [
            { value: 'r2', label: 'Cloudflare R2 (S3-compatible)' },
            { value: 'none', label: 'None — skip the upload microservice' },
          ]
        : [
            { value: 'supabase', label: 'Supabase Storage' },
            { value: 'firebase', label: 'Firebase Cloud Storage' },
            { value: 'cloudinary', label: 'Cloudinary' },
            { value: 'minio', label: 'MinIO (self-hosted, S3-compatible)' },
            { value: 'r2', label: 'Cloudflare R2 (S3-compatible)' },
            { value: 'mongodb', label: 'MongoDB GridFS' },
            { value: 'none', label: 'None — skip the upload microservice' },
          ],
    })) as UploadProvider);
  if (p.isCancel(upload)) throw new Error('cancelled');

  const payment =
    flags.payment ??
    (cf
      ? ('none' as PaymentProvider)
      : ((await choose('payment', {
          message: 'Payment provider',
          options: [
            { value: 'none', label: 'None — skip the payment microservice' },
            { value: 'paypal', label: 'PayPal (via @idevconn/payment)' },
          ],
          initialValue: 'none' as PaymentProvider,
        })) as PaymentProvider));
  if (p.isCancel(payment)) throw new Error('cancelled');

  const jobs =
    flags.jobs ??
    (cf
      ? ('none' as JobsProvider)
      : ((await choose('jobs', {
          message: 'Job queue (BullMQ + bull-board)',
          options: [
            { value: 'none', label: 'None — skip jobs MS' },
            { value: 'bullmq', label: 'BullMQ + bull-board admin UI (requires Redis)' },
          ],
          initialValue: 'none' as JobsProvider,
        })) as JobsProvider));
  if (p.isCancel(jobs)) throw new Error('cancelled');

  const ai =
    flags.ai ??
    (cf
      ? ('none' as AiProvider)
      : ((await choose('ai', {
          message: 'AI orchestrator (LLM routing via @idevconn/llm-router)',
          options: [
            { value: 'none', label: 'None — skip the AI orchestrator MS' },
            {
              value: 'llm-router',
              label: 'llm-router (Gemini/Claude/ChatGPT registry + orchestrator + RAG)',
            },
          ],
          initialValue: 'none' as AiProvider,
        })) as AiProvider));
  if (p.isCancel(ai)) throw new Error('cancelled');

  const example: ExampleMode =
    authProvider === 'none'
      ? 'none'
      : (flags.example ??
        ((await choose('example', {
          message: 'Include notes sample feature? (CRUD demo — remove before production)',
          options: [
            { value: 'notes' as ExampleMode, label: 'Yes — include notes sample' },
            { value: 'none' as ExampleMode, label: 'No — skip notes (clean slate)' },
          ],
          initialValue: 'notes' as ExampleMode,
        })) as ExampleMode));
  if (p.isCancel(example)) throw new Error('cancelled');

  // The Worker has no GraphQL surface, so it is not asked there: REST. With auth=none GraphQL is
  // allowed (open, unguarded resolvers), so the question is asked.
  const api: ApiStyle =
    flags.api ??
    (cf
      ? 'rest'
      : (((await choose('api', {
          message: 'API style',
          options: [
            { value: 'rest' as ApiStyle, label: 'REST (controllers + Swagger) — the default' },
            {
              value: 'graphql' as ApiStyle,
              label: 'GraphQL only (code-first resolvers, typed client)',
            },
            { value: 'both' as ApiStyle, label: 'Both — REST and GraphQL side by side' },
          ],
          initialValue: 'rest' as ApiStyle,
        })) ?? 'rest') as ApiStyle));
  if (p.isCancel(api)) throw new Error('cancelled');

  const ui: UiLibrary =
    flags.ui ??
    ((await choose('ui', {
      message: 'UI library',
      options: [
        { value: 'shadcn' as UiLibrary, label: 'shadcn/ui + Tailwind' },
        { value: 'antd' as UiLibrary, label: 'Ant Design 6' },
        { value: 'mui' as UiLibrary, label: 'MUI 9 (Material Design)' },
        // The Cloudflare Worker serves the built client, so API-only is a Node-host choice.
        ...(cf ? [] : [{ value: 'none' as UiLibrary, label: 'No client (API only)' }]),
      ],
      initialValue: 'shadcn' as UiLibrary,
    })) as UiLibrary);
  if (p.isCancel(ui)) throw new Error('cancelled');

  const noMicroservices =
    authProvider === 'none' && upload === 'none' && payment === 'none' && ai === 'none';
  const transport: MsTransport =
    flags.transport ??
    (cf
      ? 'local'
      : noMicroservices
        ? 'tcp'
        : ((await choose('transport', {
            message: 'Microservice transport',
            options: [
              { value: 'tcp' as MsTransport, label: 'TCP (default, no broker required)' },
              { value: 'redis' as MsTransport, label: 'Redis' },
              { value: 'nats' as MsTransport, label: 'NATS' },
              { value: 'mqtt' as MsTransport, label: 'MQTT' },
              { value: 'rmq' as MsTransport, label: 'RabbitMQ' },
              { value: 'kafka' as MsTransport, label: 'Kafka' },
            ],
            initialValue: 'tcp' as MsTransport,
          })) as MsTransport));
  if (p.isCancel(transport)) throw new Error('cancelled');

  // No sessions at all without auth, so nothing to ask. Otherwise Redis stays the
  // default; `memory` (no Redis service, one instance, restart = re-login) is an
  // explicit, informed choice.
  const session: SessionStoreKind =
    flags.session ??
    (authProvider === 'none'
      ? 'redis'
      : cf
        ? 'durable-object'
        : ((await choose('session', {
            message: 'Where should login sessions be stored?',
            options: [
              {
                value: 'redis' as SessionStoreKind,
                label: 'Redis (recommended — survives restarts, several gateway instances)',
              },
              {
                value: 'memory' as SessionStoreKind,
                label:
                  'In memory (no Redis service; a restart logs everyone out, one instance only)',
              },
            ],
            initialValue: 'redis' as SessionStoreKind,
          })) as SessionStoreKind));
  if (p.isCancel(session)) throw new Error('cancelled');

  const packageManager = flags.packageManager ?? detectPackageManager();

  if (packageManager === 'yarn') {
    p.note(
      'yarn 4.15+ enforces a 24h publish-age gate (npmMinimalAgeGate=1d), so a\n' +
        '`yarn create @idevconn/icore@latest` run within 24h of a release resolves an\n' +
        'older version. If the banner above shows an unexpectedly old version, either:\n' +
        '  • wait — the version auto-unlocks 24h after publish, or\n' +
        '  • bypass once:  yarn config set npmMinimalAgeGate 0  (then re-run), or\n' +
        '  • use npm/pnpm: npm init @idevconn/icore@latest <name> -- [flags]',
      '⚠ yarn 24h age-gate',
    );
  }

  const initGit =
    flags.initGit ??
    (askNobody ||
      !((await p.confirm({ message: 'Initialise git repo?', initialValue: true })) === false));
  const install =
    flags.install ??
    (askNobody ||
      !(
        (await p.confirm({
          message: `Run ${packageManager} install?`,
          initialValue: true,
        })) === false
      ));

  if (missing.length > 0) {
    throw new Error(
      `No terminal to ask on, and these choices were not given as flags: ${missing.join(', ')}.\n` +
        `Pass them, or add --yes to accept the defaults.`,
    );
  }

  const chosen: CreateIcoreOptions = {
    projectName,
    host,
    architecture,
    targetDir: resolve(cwd, projectName),
    authProvider,
    dbProvider,
    upload,
    payment,
    jobs,
    ai,
    example,
    ui,
    api,
    transport,
    session,
    packageManager,
    initGit,
    install,
  };

  // Conflicts are valid-but-doubtful combinations: confirm each one, or accept them with --yes.
  const { conflicts, corrected } = validateOptions(chosen);
  if (conflicts.length > 0) {
    if (nonInteractive && !useDefaults) {
      throw new Error(
        `These choices conflict:\n${conflicts.map((c) => `  - ${c}`).join('\n')}\n` +
          `No terminal to confirm on: fix the flags, or add --yes to accept the outcome.`,
      );
    }
    for (const conflict of conflicts) {
      if (askNobody) {
        p.log.warn(conflict);
        continue;
      }
      const ok = await p.confirm({
        message: `${conflict}. Proceed with this outcome?`,
        initialValue: true,
      });
      if (p.isCancel(ok) || ok === false) throw new Error('cancelled');
    }
  }

  return { ...chosen, architecture: corrected.architecture };
}
