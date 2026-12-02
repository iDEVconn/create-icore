import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { readEnv } from './env-parse.js';
import type { Check, CheckResult } from '../types.js';

const ID = 'ports';
const HOSTED = ['auth', 'upload', 'notes'];
const SERVICE_PORT_KEY = /^(AUTH|UPLOAD|NOTES|PAYMENT|AI|JOBS)_PORT$/;

/** Ports this project binds: API_PORT plus the service ports (external services' ports are excluded). */
async function projectPorts(projectDir: string, monolith: boolean): Promise<Map<number, string>> {
  const ports = new Map<number, string>();
  const add = (key: string, value: string | undefined): void => {
    const n = Number(value);
    if (value && Number.isInteger(n) && n > 0 && n < 65536 && !ports.has(n)) ports.set(n, key);
  };
  // A monolith serves the gateway from apps/monolith (apps/api/.env only as a fallback).
  const api =
    (monolith ? await readEnv(join(projectDir, 'apps', 'monolith')) : null) ??
    (await readEnv(join(projectDir, 'apps', 'api')));
  add('API_PORT', api?.get('API_PORT'));
  let names: string[] = [];
  try {
    const msDir = join(projectDir, 'apps', 'microservices');
    names = (await readdir(msDir, { withFileTypes: true }))
      .filter((e) => e.isDirectory())
      .map((e) => e.name)
      .sort();
  } catch {
    // no microservices directory
  }
  for (const name of names) {
    const env = await readEnv(join(projectDir, 'apps', 'microservices', name));
    if (env === null) continue;
    // The hosted services run in-process in a monolith: nothing listens on their ports.
    if (monolith && HOSTED.includes(name)) continue;
    for (const [key, value] of env) if (SERVICE_PORT_KEY.test(key)) add(key, value);
  }
  return ports;
}

export const checkPorts: Check = async (ctx, deps) => {
  const ports = await projectPorts(ctx.projectDir, ctx.blueprint.architecture === 'monolith');
  if (ports.size === 0) return []; // nothing to check: skip rather than claim the ports are free
  const results: CheckResult[] = [];
  for (const [port, key] of ports) {
    if (await deps.tcpOpen('127.0.0.1', port, 1000)) {
      results.push({
        id: ID,
        level: 'warn',
        message: `port ${port} (${key}) is already in use: it may be another process or this project's own dev server`,
        hint: `Stop whatever listens on ${port}, or change ${key} in the .env files.`,
      });
    }
  }
  if (results.length === 0) {
    results.push({ id: ID, level: 'ok', message: 'the ports in the .env files are free' });
  }
  return results;
};
