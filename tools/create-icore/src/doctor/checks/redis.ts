import { envDirs, readEnv } from './env-parse.js';
import { join } from 'node:path';
import type { Check, CheckResult } from '../types.js';

const ID = 'redis';
/** Transport URLs of the services a monolith hosts in-process (`local`): never dialled there. */
const HOSTED_TRANSPORT_URLS = new Set(['AUTH_REDIS_URL', 'UPLOAD_REDIS_URL', 'NOTES_REDIS_URL']);

export function parseRedisUrl(url: string): { host: string; port: number } | null {
  try {
    const u = new URL(url);
    if (u.hostname === '') return null;
    const host = u.hostname.replace(/^\[(.*)\]$/, '$1');
    return { host, port: u.port === '' ? 6379 : Number(u.port) };
  } catch {
    return null;
  }
}

export const checkRedis: Check = async (ctx, deps) => {
  if (ctx.blueprint.host === 'cloudflare') return [];
  const mono = ctx.blueprint.architecture === 'monolith';
  // The monolith's gateway reads apps/monolith/.env first; it wins over apps/api/.env.
  const gatewayEnvFile = mono ? 'apps/monolith/.env' : 'apps/api/.env';
  const gateway = await readEnv(join(ctx.projectDir, 'apps', mono ? 'monolith' : 'api'));
  const sessionStore = gateway?.get('SESSION_STORE') ?? '';
  // In a monolith the redis transport only links the services that still run on their own.
  const redisTransport =
    ctx.blueprint.transport === 'redis' &&
    (!mono || ctx.blueprint.payment !== 'none' || ctx.blueprint.ai !== 'none');
  const needed =
    sessionStore === '' ||
    sessionStore === 'redis' ||
    redisTransport ||
    ctx.blueprint.jobs === 'bullmq';
  if (!needed) return [];

  const urls = new Map<string, string>(); // "host:port" -> key naming it
  const unparsable: string[] = [];
  let jobsUrlSet = false;
  for (const dir of await envDirs(ctx.projectDir)) {
    const env = await readEnv(dir);
    if (env === null) continue;
    for (const [key, value] of env) {
      if (!key.endsWith('_REDIS_URL') || value === '') continue;
      if (mono && HOSTED_TRANSPORT_URLS.has(key)) continue;
      if (key === 'JOBS_REDIS_URL') jobsUrlSet = true;
      const target = parseRedisUrl(value);
      if (target === null) {
        unparsable.push(key);
        continue;
      }
      const where = `${target.host}:${target.port}`;
      if (!urls.has(where)) urls.set(where, key);
    }
  }

  // The jobs workers fall back to redis://localhost:6379 when JOBS_REDIS_URL is unset, so a
  // bullmq project without it still has a Redis target worth probing.
  if (ctx.blueprint.jobs === 'bullmq' && !jobsUrlSet && !urls.has('localhost:6379')) {
    urls.set('localhost:6379', 'JOBS_REDIS_URL default');
  }

  const results: CheckResult[] = [];
  for (const key of unparsable) {
    results.push({
      id: ID,
      level: 'warn',
      message: `${key} is not a valid Redis URL`,
      hint: `Set ${key} to redis://host:port (the value is not shown here).`,
    });
  }
  if (urls.size === 0 && unparsable.length === 0) {
    results.push({
      id: ID,
      level: 'warn',
      message: 'Redis is needed but no usable *_REDIS_URL was found in the .env files',
      hint: `Set SESSION_REDIS_URL in ${gatewayEnvFile} (for example redis://localhost:6379).`,
    });
  }
  for (const [where, key] of urls) {
    const sep = where.lastIndexOf(':');
    const open = await deps.tcpOpen(where.slice(0, sep), Number(where.slice(sep + 1)), 1000);
    results.push(
      open
        ? { id: ID, level: 'ok', message: `Redis at ${where} (${key}) accepts connections` }
        : {
            id: ID,
            level: 'warn',
            message: `Redis at ${where} (${key}) does not accept connections`,
            hint: 'Start Redis (for example `docker compose up redis`) or fix the URL.',
          },
    );
  }
  return results;
};
