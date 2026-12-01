import { connect } from 'node:net';
import { fetchLatestVersion } from '../lib/prompts.js';
import { loadRegistry } from '../migrate/migrate-cli.js';
import { createDetectDeps } from '../migrate/agent/detect.js';
import { isApplied } from '../migrate/state.js';
import type { DoctorDeps } from './types.js';

function tcpOpen(host: string, port: number, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = connect({ host, port });
    const done = (ok: boolean) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
  });
}

/**
 * Real probes. `installedVersion` is async to read (`readSelfVersion`), so the
 * caller resolves it and passes it in; `runDoctorCli` does this.
 */
export function createDoctorDeps(installedVersion: string = '0.0.0'): DoctorDeps {
  const detect = createDetectDeps();
  return {
    nodeVersion: process.versions.node,
    installedVersion,
    which: (binary) => detect.which(binary),
    tcpOpen,
    registry: () => loadRegistry(),
    isApplied,
    latestPublished: () => fetchLatestVersion(),
  };
}
