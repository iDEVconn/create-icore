import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { checkPorts } from '../checks/ports.js';
import type { BlueprintJson } from '../../manifest/blueprint.js';
import { fakeDeps } from './helpers.js';

const blueprint = {} as BlueprintJson;

async function project(files: Record<string, string>): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'doctor-ports-'));
  for (const [rel, text] of Object.entries(files)) {
    await mkdir(join(dir, rel, '..'), { recursive: true });
    await writeFile(join(dir, rel), text);
  }
  return dir;
}

describe('checkPorts', () => {
  const files = {
    'apps/api/.env': 'API_PORT=3001\nAUTH_PORT=4001\n',
    'apps/microservices/auth/.env': 'AUTH_PORT=4001\nMINIO_PORT=9000\n',
  };

  it('warns naming an open port and mentions the dev server', async () => {
    const dir = await project(files);
    const tcpOpen = vi.fn(async (_h: string, port: number) => port === 3001);
    const r = await checkPorts({ projectDir: dir, blueprint }, fakeDeps({ tcpOpen }));
    expect(r).toHaveLength(1);
    expect(r[0]?.level).toBe('warn');
    expect(r[0]?.message).toContain('3001');
    expect(r[0]?.message).toContain('dev server');
  });

  it('is a single ok when every port is closed', async () => {
    const dir = await project(files);
    const r = await checkPorts(
      { projectDir: dir, blueprint },
      fakeDeps({ tcpOpen: async () => false }),
    );
    expect(r).toHaveLength(1);
    expect(r[0]?.level).toBe('ok');
  });

  it('probes each port once, skips external service ports, uses 127.0.0.1 and 1000 ms', async () => {
    const dir = await project(files);
    const tcpOpen = vi.fn(async (_h: string, _p: number, _t: number) => false);
    await checkPorts({ projectDir: dir, blueprint }, fakeDeps({ tcpOpen }));
    const ports = tcpOpen.mock.calls.map((c) => c[1]).sort();
    expect(ports).toEqual([3001, 4001]);
    expect(tcpOpen).toHaveBeenCalledWith('127.0.0.1', 3001, 1000);
  });

  it('probes a port shared by two keys once and names it once', async () => {
    const dir = await project({
      'apps/api/.env': 'API_PORT=3001\n',
      'apps/microservices/auth/.env': 'AUTH_PORT=4001\n',
      'apps/microservices/notes/.env': 'NOTES_PORT=4001\n',
    });
    const tcpOpen = vi.fn(async (_h: string, port: number, _t: number) => port === 4001);
    const r = await checkPorts({ projectDir: dir, blueprint }, fakeDeps({ tcpOpen }));
    expect(tcpOpen.mock.calls.filter((c) => c[1] === 4001)).toHaveLength(1);
    expect(r).toHaveLength(1);
    expect(r[0]?.message.match(/4001/g)).toHaveLength(1);
  });

  it('reports nothing useful without .env files', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'doctor-ports-'));
    const tcpOpen = vi.fn(async () => true);
    const r = await checkPorts({ projectDir: dir, blueprint }, fakeDeps({ tcpOpen }));
    expect(tcpOpen).not.toHaveBeenCalled();
    expect(r.every((x) => x.level === 'ok')).toBe(true);
  });
});
