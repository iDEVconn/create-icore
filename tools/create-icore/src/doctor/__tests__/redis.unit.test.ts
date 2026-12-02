import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { checkRedis, parseRedisUrl } from '../checks/redis.js';
import { checkPorts } from '../checks/ports.js';
import { DEFAULT_CHECKS } from '../run.js';
import type { BlueprintJson } from '../../manifest/blueprint.js';
import { fakeDeps } from './helpers.js';

const bp = (o: Partial<BlueprintJson> = {}): BlueprintJson =>
  ({ host: 'node', transport: 'tcp', jobs: 'none', ...o }) as unknown as BlueprintJson;

async function project(apiEnv: string): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'doctor-redis-'));
  await mkdir(join(dir, 'apps/api'), { recursive: true });
  await writeFile(join(dir, 'apps/api/.env'), apiEnv);
  await writeFile(join(dir, 'apps/api/.env.example'), '');
  return dir;
}

describe('parseRedisUrl', () => {
  it('parses host and port', () => {
    expect(parseRedisUrl('redis://localhost:6379')).toEqual({ host: 'localhost', port: 6379 });
    expect(parseRedisUrl('redis://:pw@host:6380/1')).toEqual({ host: 'host', port: 6380 });
    expect(parseRedisUrl('rediss://h')).toEqual({ host: 'h', port: 6379 });
    expect(parseRedisUrl('not a url')).toBeNull();
    expect(parseRedisUrl('redis://[::1]:6379')).toEqual({ host: '::1', port: 6379 });
    expect(parseRedisUrl('redis://')).toBeNull();
    expect(parseRedisUrl('')).toBeNull();
  });
});

describe('checkRedis', () => {
  const url = 'SESSION_REDIS_URL=redis://:topsecret@localhost:6379\n';

  it('is skipped on cloudflare', async () => {
    const dir = await project(url);
    expect(
      await checkRedis({ projectDir: dir, blueprint: bp({ host: 'cloudflare' }) }, fakeDeps()),
    ).toEqual([]);
  });

  it('is skipped when memory sessions, tcp transport and no jobs', async () => {
    const dir = await project(`SESSION_STORE=memory\n${url}`);
    expect(await checkRedis({ projectDir: dir, blueprint: bp() }, fakeDeps())).toEqual([]);
  });

  it('warns when unset SESSION_STORE and Redis is unreachable, without leaking the password', async () => {
    const dir = await project(url);
    const r = await checkRedis(
      { projectDir: dir, blueprint: bp() },
      fakeDeps({ tcpOpen: async () => false }),
    );
    expect(r[0]?.level).toBe('warn');
    expect(r[0]?.message).toContain('6379');
    expect(JSON.stringify(r)).not.toContain('topsecret');
  });

  it('is ok when reachable', async () => {
    const dir = await project(url);
    const tcpOpen = vi.fn(async () => true);
    const r = await checkRedis({ projectDir: dir, blueprint: bp() }, fakeDeps({ tcpOpen }));
    expect(r[0]?.level).toBe('ok');
    expect(tcpOpen).toHaveBeenCalledWith('localhost', 6379, 1000);
  });

  it.each([[{ jobs: 'bullmq' }], [{ transport: 'redis' }]])(
    'is needed for %o even with memory sessions',
    async (over) => {
      const dir = await project(`SESSION_STORE=memory\n${url}`);
      const r = await checkRedis(
        { projectDir: dir, blueprint: bp(over) },
        fakeDeps({ tcpOpen: async () => false }),
      );
      expect(r[0]?.level).toBe('warn');
    },
  );

  it('warns when Redis is needed but no URL exists', async () => {
    const dir = await project('API_PORT=3001\n');
    const r = await checkRedis({ projectDir: dir, blueprint: bp() }, fakeDeps());
    expect(r).toHaveLength(1);
    expect(r[0]?.level).toBe('warn');
    expect(r[0]?.message).toContain('no usable *_REDIS_URL');
    expect(r[0]?.hint).toContain('SESSION_REDIS_URL');
  });

  it('probes the jobs default localhost:6379 when bullmq has no JOBS_REDIS_URL', async () => {
    const dir = await project('SESSION_STORE=memory\n');
    const tcpOpen = vi.fn(async () => true);
    const r = await checkRedis(
      { projectDir: dir, blueprint: bp({ jobs: 'bullmq' }) },
      fakeDeps({ tcpOpen }),
    );
    expect(r).toHaveLength(1);
    expect(r[0]?.level).toBe('ok');
    expect(r[0]?.message).toContain('JOBS_REDIS_URL default');
    expect(tcpOpen).toHaveBeenCalledWith('localhost', 6379, 1000);
  });

  it('warns on the jobs default when it is unreachable, never the "no usable URL" noise', async () => {
    const dir = await project('SESSION_STORE=memory\n');
    const r = await checkRedis(
      { projectDir: dir, blueprint: bp({ jobs: 'bullmq' }) },
      fakeDeps({ tcpOpen: async () => false }),
    );
    expect(r[0]?.level).toBe('warn');
    expect(r[0]?.message).not.toContain('no usable');
  });

  it('does not add the default when JOBS_REDIS_URL is set', async () => {
    const dir = await project('SESSION_STORE=memory\nJOBS_REDIS_URL=redis://cache:6380\n');
    const tcpOpen = vi.fn(async () => true);
    await checkRedis({ projectDir: dir, blueprint: bp({ jobs: 'bullmq' }) }, fakeDeps({ tcpOpen }));
    expect(tcpOpen).toHaveBeenCalledTimes(1);
    expect(tcpOpen).toHaveBeenCalledWith('cache', 6380, 1000);
  });

  it('names only the key for an unparsable URL', async () => {
    const dir = await project('SESSION_REDIS_URL=hunter2 pw\n');
    const r = await checkRedis({ projectDir: dir, blueprint: bp() }, fakeDeps());
    expect(r[0]?.level).toBe('warn');
    expect(r[0]?.message).toContain('SESSION_REDIS_URL');
    expect(JSON.stringify(r)).not.toContain('hunter2');
  });

  it('stays silent when not needed and no URL exists', async () => {
    const dir = await project('SESSION_STORE=memory\n');
    expect(await checkRedis({ projectDir: dir, blueprint: bp() }, fakeDeps())).toEqual([]);
  });

  it('works without any .env', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'doctor-redis-'));
    await expect(
      checkRedis({ projectDir: dir, blueprint: bp() }, fakeDeps()),
    ).resolves.toBeDefined();
  });
});

describe('checkRedis (monolith)', () => {
  const mono = (o: Partial<BlueprintJson> = {}) =>
    bp({ architecture: 'monolith', payment: 'none', ai: 'none', ...o });

  async function monolithProject(files: Record<string, string>): Promise<string> {
    const dir = await mkdtemp(join(tmpdir(), 'doctor-redis-'));
    for (const [rel, text] of Object.entries(files)) {
      await mkdir(join(dir, rel), { recursive: true });
      await writeFile(join(dir, rel, '.env'), text);
      await writeFile(join(dir, rel, '.env.example'), '');
    }
    return dir;
  }

  it('reads SESSION_STORE from apps/monolith/.env, not apps/api/.env', async () => {
    const dir = await monolithProject({
      'apps/monolith': 'SESSION_STORE=memory\n',
      'apps/api': 'SESSION_REDIS_URL=redis://localhost:6379\n',
    });
    expect(await checkRedis({ projectDir: dir, blueprint: mono() }, fakeDeps())).toEqual([]);
  });

  it('names apps/monolith/.env in the hint when no URL exists', async () => {
    const dir = await monolithProject({ 'apps/monolith': 'API_PORT=3001\n', 'apps/api': '' });
    const r = await checkRedis({ projectDir: dir, blueprint: mono() }, fakeDeps());
    expect(r[0]?.hint).toContain('apps/monolith/.env');
  });

  it("does not probe the hosted services' transport URLs (local in-process)", async () => {
    const dir = await monolithProject({
      'apps/monolith': 'SESSION_REDIS_URL=redis://sessions:6379\n',
      'apps/microservices/auth': 'AUTH_REDIS_URL=redis://auth-broker:6379\n',
      'apps/microservices/upload': 'UPLOAD_REDIS_URL=redis://upload-broker:6379\n',
      'apps/microservices/notes': 'NOTES_REDIS_URL=redis://notes-broker:6379\n',
    });
    const tcpOpen = vi.fn(async () => true);
    await checkRedis(
      { projectDir: dir, blueprint: mono({ transport: 'redis' }) },
      fakeDeps({ tcpOpen }),
    );
    expect(tcpOpen).toHaveBeenCalledTimes(1);
    expect(tcpOpen).toHaveBeenCalledWith('sessions', 6379, 1000);
  });

  it('does not need Redis for transport=redis when no service runs outside the monolith', async () => {
    const dir = await monolithProject({ 'apps/monolith': 'SESSION_STORE=memory\n' });
    expect(
      await checkRedis({ projectDir: dir, blueprint: mono({ transport: 'redis' }) }, fakeDeps()),
    ).toEqual([]);
  });

  it('still needs Redis for transport=redis when payment runs as its own process', async () => {
    const dir = await monolithProject({
      'apps/monolith': 'SESSION_STORE=memory\nPAYMENT_REDIS_URL=redis://broker:6379\n',
    });
    const tcpOpen = vi.fn(async () => true);
    await checkRedis(
      { projectDir: dir, blueprint: mono({ transport: 'redis', payment: 'paypal' }) },
      fakeDeps({ tcpOpen }),
    );
    expect(tcpOpen).toHaveBeenCalledWith('broker', 6379, 1000);
  });
});

describe('DEFAULT_CHECKS', () => {
  it('includes the ports and redis checks', () => {
    expect(DEFAULT_CHECKS).toContain(checkPorts);
    expect(DEFAULT_CHECKS).toContain(checkRedis);
  });
});
