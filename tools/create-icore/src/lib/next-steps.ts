import { hostedServices, isMonolith, pmRun, type CreateIcoreOptions } from './options.js';

/**
 * The gateway's env file: in a monolith `apps/monolith/.env` is loaded first and wins over the
 * per-app `.env` files, so that is the one to edit.
 */
export function gatewayEnvFileOf(opts: CreateIcoreOptions): string {
  return isMonolith(opts) ? 'apps/monolith/.env' : 'apps/api/.env';
}

/**
 * The compose services `yarn dev` needs on the host for the chosen providers (empty when every
 * provider is a hosted one). Redis backs the BFF session unless it is in memory.
 */
export function localInfraServices(opts: CreateIcoreOptions): string[] {
  const services: string[] = [];
  if (opts.authProvider === 'postgres' || opts.dbProvider === 'postgres') services.push('postgres');
  const sessionInRedis = opts.authProvider !== 'none' && opts.session !== 'memory';
  if (sessionInRedis || opts.transport === 'redis' || opts.jobs !== 'none') services.push('redis');
  if (opts.upload === 'minio') services.push('minio', 'minio-bucket');
  return services;
}

/** The "Next:" lines the CLI prints after a successful scaffold (after `Next:`). */
export function nextSteps(opts: CreateIcoreOptions): string[] {
  const lines = [`  cd ${opts.projectName}`];
  if (!opts.install) lines.push(`  ${opts.packageManager} install`);
  const infra = opts.host === 'cloudflare' ? [] : localInfraServices(opts);
  if (infra.length > 0) lines.push(`  docker compose up -d ${infra.join(' ')}`);
  const dev = pmRun(opts.packageManager, 'dev');
  if (isMonolith(opts)) {
    const hosted = ['gateway', ...hostedServices(opts).map((s) => s.name)];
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
  if (opts.authProvider === 'supabase' || opts.authProvider === 'firebase') {
    const envFile = isMonolith(opts) ? 'apps/monolith/.env' : 'apps/microservices/auth/.env';
    lines.push(`  edit ${envFile} to plug in real ${opts.authProvider} creds`);
  }
  return lines;
}
