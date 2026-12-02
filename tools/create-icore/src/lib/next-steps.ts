import { architectureOf, hostOf, pmRun, type CreateIcoreOptions } from './options.js';

/**
 * The gateway's env file: in a monolith `apps/monolith/.env` is loaded first and wins over the
 * per-app `.env` files, so that is the one to edit.
 */
export function gatewayEnvFileOf(opts: CreateIcoreOptions): string {
  return isMonolith(opts) ? 'apps/monolith/.env' : 'apps/api/.env';
}

function isMonolith(opts: CreateIcoreOptions): boolean {
  return architectureOf(opts) === 'monolith' && hostOf(opts) !== 'cloudflare';
}

/** The "Next:" lines the CLI prints after a successful scaffold (after `Next:`). */
export function nextSteps(opts: CreateIcoreOptions): string[] {
  const lines = [`  cd ${opts.projectName}`];
  if (!opts.install) lines.push(`  ${opts.packageManager} install`);
  const dev = pmRun(opts.packageManager, 'dev');
  if (isMonolith(opts)) {
    const hosted = ['gateway'];
    if (opts.authProvider !== 'none') hosted.push('auth');
    if (opts.upload !== 'none') hosted.push('upload');
    if (opts.example !== 'none') hosted.push('notes');
    const others: string[] = [];
    if (opts.payment !== 'none') others.push('payment MS');
    if (opts.jobs !== 'none') others.push('jobs');
    if (opts.ai !== 'none') others.push('ai-orchestrator MS');
    if (opts.ui !== 'none') others.push('client');
    const extra = others.length > 0 ? ` + ${others.join(' + ')}` : '';
    lines.push(`  ${dev}      # one process: ${hosted.join(' + ')}${extra}`);
  } else {
    const services = opts.ui === 'none' ? ['gateway'] : ['gateway', 'client'];
    if (opts.authProvider !== 'none') services.splice(1, 0, 'auth MS');
    if (opts.upload !== 'none')
      services.splice(opts.ui === 'none' ? services.length : -1, 0, 'upload MS');
    lines.push(`  ${dev}      # ${services.join(' + ')}`);
  }
  lines.push(
    opts.ui === 'none' ? `  open http://localhost:3001/api/docs` : `  open http://localhost:4200`,
  );
  if (opts.authProvider !== 'none') {
    const envFile = isMonolith(opts) ? 'apps/monolith/.env' : 'apps/microservices/auth/.env';
    lines.push(`  edit ${envFile} to plug in real ${opts.authProvider} creds`);
  }
  return lines;
}
