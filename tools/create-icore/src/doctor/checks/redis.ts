import { envDirs, readEnv } from './env-parse.js';
import { join } from 'node:path';
import type { Check, CheckResult } from '../types.js';

const ID = 'redis';

export function parseRedisUrl(url: string): { host: string; port: number } | null {
  try {
    const u = new URL(url);
    if (u.hostname === '') return null;
    return { host: u.hostname, port: u.port === '' ? 6379 : Number(u.port) };
  } catch {
    return null;
  }
}

export const checkRedis: Check = async (ctx, deps) => {
  if (ctx.blueprint.host === 'cloudflare') return [];
  const api = await readEnv(join(ctx.projectDir, 'apps', 'api'));
  const sessionStore = api?.get('SESSION_STORE') ?? '';
  const needed =
    sessionStore === '' ||
    sessionStore === 'redis' ||
    ctx.blueprint.transport === 'redis' ||
    ctx.blueprint.jobs === 'bullmq';
  if (!needed) return [];

  const urls = new Map<string, string>(); // "host:port" -> key naming it
  for (const dir of await envDirs(ctx.projectDir)) {
    const env = await readEnv(dir);
    if (env === null) continue;
    for (const [key, value] of env) {
      if (!key.endsWith('_REDIS_URL') || value === '') continue;
      const target = parseRedisUrl(value);
      if (target === null) continue;
      const where = `${target.host}:${target.port}`;
      if (!urls.has(where)) urls.set(where, key);
    }
  }

  const results: CheckResult[] = [];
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
