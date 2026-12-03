import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { localInfraServices } from './next-steps.js';
import { needsCredentials } from './credential-hints.js';
import { isMonolith, pmRun, type CreateIcoreOptions } from './options.js';

/**
 * `docs/QUICKSTART.md` of the generated project: the shortest path from a fresh scaffold to a
 * running app, for the providers this project chose (the repo's own `docs/QUICKSTART.md` covers
 * the CLI side).
 */
export function renderQuickstart(opts: CreateIcoreOptions): string {
  const steps: string[] = [];
  if (!opts.install)
    steps.push(
      `Install dependencies:\n\n   \`\`\`bash\n   ${opts.packageManager} install\n   \`\`\``,
    );
  if (needsCredentials(opts)) {
    steps.push(
      `Fill in the credentials of your providers: [\`docs/SETUP.md\`](./SETUP.md) lists every key, the file it goes in and where to find it. Check with:\n\n   \`\`\`bash\n   npx @idevconn/create-icore doctor\n   \`\`\``,
    );
  }
  const infra = opts.host === 'cloudflare' ? [] : localInfraServices(opts);
  if (infra.length > 0) {
    steps.push(
      `Start the local services (Docker):\n\n   \`\`\`bash\n   docker compose up -d ${infra.join(' ')}\n   \`\`\``,
    );
  }
  const what = isMonolith(opts) ? 'one backend process' : 'gateway and every service';
  steps.push(
    `Start the app (${what}${opts.ui === 'none' ? '' : ' + client'}):\n\n   \`\`\`bash\n   ${pmRun(opts.packageManager, 'dev')}\n   \`\`\``,
  );
  const open =
    opts.ui === 'none'
      ? 'Open <http://localhost:3001/api/docs> (Swagger).'
      : opts.authProvider === 'none'
        ? 'Open <http://localhost:4200>.'
        : 'Open <http://localhost:4200> and register the first account.';
  steps.push(open);

  return `# Quickstart

${steps.map((s, i) => `${i + 1}. ${s}`).join('\n\n')}

## Something wrong?

- \`npx @idevconn/create-icore doctor\` checks Node, ports, Redis and your \`.env\` files and says what to fix.
${needsCredentials(opts) ? '- Credentials: [`SETUP.md`](./SETUP.md).\n' : ''}`;
}

export async function writeQuickstart(projectDir: string, opts: CreateIcoreOptions): Promise<void> {
  await mkdir(join(projectDir, 'docs'), { recursive: true });
  await writeFile(join(projectDir, 'docs/QUICKSTART.md'), renderQuickstart(opts));
}
