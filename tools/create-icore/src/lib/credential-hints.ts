import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { envDirs, isPlaceholder, parseEnv } from '../doctor/checks/env-parse.js';
import { isMonolith, type CreateIcoreOptions } from './options.js';

type Provider = 'supabase' | 'firebase' | 'cloudinary' | 'r2' | 'd1';

interface CredentialHint {
  provider: Provider;
  /** Where the user finds the value. */
  where: string;
}

const SUPABASE_API = 'Supabase dashboard → Project Settings → API';
const FIREBASE_KEY_JSON =
  'Firebase console → Project Settings → Service accounts → Generate new private key, JSON field';
const R2_TOKEN = 'Cloudflare dashboard → R2 → Manage R2 API tokens (Object Read & Write)';

/**
 * Where each required credential comes from, keyed by env var. Shared by the generated
 * `docs/SETUP.md` and by `create-icore doctor`, so both say the same thing.
 */
export const CREDENTIAL_HINTS: Readonly<Record<string, CredentialHint>> = {
  SUPABASE_URL: { provider: 'supabase', where: `${SUPABASE_API} → Project URL` },
  SUPABASE_SERVICE_ROLE_KEY: {
    provider: 'supabase',
    where: `${SUPABASE_API} → \`service_role\` key (secret: bypasses RLS, server only)`,
  },
  FB_ADMIN_PROJECT_ID: { provider: 'firebase', where: `${FIREBASE_KEY_JSON} \`project_id\`` },
  FB_ADMIN_PRIVATE_KEY_ID: {
    provider: 'firebase',
    where: `${FIREBASE_KEY_JSON} \`private_key_id\``,
  },
  FB_ADMIN_PRIVATE_KEY: {
    provider: 'firebase',
    where: `${FIREBASE_KEY_JSON} \`private_key\` (single-quoted, keep the \\n escapes)`,
  },
  FB_ADMIN_CLIENT_EMAIL: { provider: 'firebase', where: `${FIREBASE_KEY_JSON} \`client_email\`` },
  FB_ADMIN_CLIENT_ID: { provider: 'firebase', where: `${FIREBASE_KEY_JSON} \`client_id\`` },
  FB_ADMIN_AUTH_PROVIDER_X509_CERT_URL: {
    provider: 'firebase',
    where: `${FIREBASE_KEY_JSON} \`auth_provider_x509_cert_url\``,
  },
  FB_ADMIN_CLIENT_X509_CERT_URL: {
    provider: 'firebase',
    where: `${FIREBASE_KEY_JSON} \`client_x509_cert_url\``,
  },
  FIREBASE_WEB_API_KEY: {
    provider: 'firebase',
    where: 'Firebase console → Project Settings → General → Web API Key',
  },
  FIREBASE_STORAGE_BUCKET: {
    provider: 'firebase',
    where: 'Firebase console → Storage (enable it first) → bucket name',
  },
  CLOUDINARY_CLOUD_NAME: {
    provider: 'cloudinary',
    where: 'Cloudinary console → Settings → API Keys → Cloud name',
  },
  CLOUDINARY_API_KEY: {
    provider: 'cloudinary',
    where: 'Cloudinary console → Settings → API Keys → API Key',
  },
  CLOUDINARY_API_SECRET: {
    provider: 'cloudinary',
    where: 'Cloudinary console → Settings → API Keys → API Secret',
  },
  R2_ACCOUNT_ID: { provider: 'r2', where: 'Cloudflare dashboard → R2 → Account ID' },
  R2_ACCESS_KEY_ID: { provider: 'r2', where: `${R2_TOKEN} → Access Key ID` },
  R2_SECRET_ACCESS_KEY: { provider: 'r2', where: `${R2_TOKEN} → Secret Access Key` },
  D1_ACCOUNT_ID: { provider: 'd1', where: 'Cloudflare dashboard → Account ID' },
  D1_DATABASE_ID: {
    provider: 'd1',
    where: 'Cloudflare dashboard → Workers & Pages → D1 → database UUID',
  },
  D1_API_TOKEN: {
    provider: 'd1',
    where: 'Cloudflare dashboard → My Profile → API Tokens (Account → D1 → Edit)',
  },
};

/** The "where do I find it" text for an env var, or undefined when it needs no lookup. */
export function whereToFind(
  key: string,
  chosen?: Partial<Pick<CreateIcoreOptions, 'authProvider' | 'dbProvider' | 'upload'>>,
): string | undefined {
  const hint = CREDENTIAL_HINTS[key];
  if (!hint) return undefined;
  // Without a known selection (an old blueprint) every hint applies.
  const known = chosen && (chosen.authProvider || chosen.dbProvider || chosen.upload);
  if (known && !providersOf(chosen as CreateIcoreOptions).has(hint.provider)) return undefined;
  return hint.where;
}

/** True when a chosen provider needs credentials the user must fetch from a dashboard. */
export function needsCredentials(opts: CreateIcoreOptions): boolean {
  return providersOf(opts).size > 0;
}

function providersOf(
  opts: Pick<CreateIcoreOptions, 'authProvider' | 'dbProvider' | 'upload'>,
): Set<Provider> {
  const used = new Set<Provider>();
  const chosen: string[] = [opts.authProvider, opts.dbProvider, opts.upload];
  for (const p of ['supabase', 'firebase', 'cloudinary', 'r2', 'd1'] as const) {
    if (chosen.includes(p)) used.add(p);
  }
  return used;
}

export interface PendingCredential {
  /** Project-relative env file. */
  file: string;
  key: string;
  where: string;
}

/**
 * The credentials of the chosen providers that are still empty or a placeholder in the written
 * `.env` files (read from disk: it covers the monolith's merged file and every service alike).
 */
export async function pendingCredentials(
  projectDir: string,
  opts: CreateIcoreOptions,
): Promise<PendingCredential[]> {
  const providers = providersOf(opts);
  const rows: PendingCredential[] = [];
  // A monolith reads one merged file; the per-service .env files are not what it loads.
  const dirs = isMonolith(opts)
    ? [join(projectDir, 'apps', 'monolith')]
    : await envDirs(projectDir);
  for (const dir of dirs) {
    let text: string;
    try {
      text = await readFile(join(dir, '.env'), 'utf8');
    } catch {
      continue;
    }
    const env = parseEnv(text);
    for (const [key, value] of env) {
      const hint = CREDENTIAL_HINTS[key];
      if (!hint || !providers.has(hint.provider)) continue;
      if (value === '' || isPlaceholder(value)) {
        rows.push({ file: relative(projectDir, join(dir, '.env')), key, where: hint.where });
      }
    }
  }
  return rows;
}

/** `docs/SETUP.md` of the generated project: what to fill in, where, and how to check. */
export function renderSetupMd(rows: PendingCredential[]): string {
  const byFile = new Map<string, PendingCredential[]>();
  for (const row of rows) byFile.set(row.file, [...(byFile.get(row.file) ?? []), row]);
  const sections = [...byFile].map(
    ([file, list]) =>
      `## \`${file}\`\n\n| Key | Where to find it |\n|-----|------------------|\n${list
        .map((r) => `| \`${r.key}\` | ${r.where} |`)
        .join('\n')}\n`,
  );
  return `# Credentials to fill in

The scaffold wrote placeholders for the providers you chose. Paste the real values into the
files below; nothing here is committed (\`.env\` files are gitignored).

${sections.join('\n')}
## Check your work

\`\`\`bash
npx @idevconn/create-icore doctor
\`\`\`

\`doctor\` is read-only: it lists the keys that are still empty or placeholders and never prints a
value or calls a provider.
`;
}

/** Writes `docs/SETUP.md` when a chosen provider needs credentials from a dashboard. */
export async function writeSetupGuide(projectDir: string, opts: CreateIcoreOptions): Promise<void> {
  const rows = await pendingCredentials(projectDir, opts);
  if (rows.length === 0) return;
  await mkdir(join(projectDir, 'docs'), { recursive: true });
  await writeFile(join(projectDir, 'docs/SETUP.md'), renderSetupMd(rows));
}
