import type { DoctorDeps } from '../types.js';

export function fakeDeps(over: Partial<DoctorDeps> = {}): DoctorDeps {
  return {
    nodeVersion: '24.1.0',
    installedVersion: '1.0.0',
    which: async (b) => `/usr/bin/${b}`,
    tcpOpen: async () => true,
    registry: async () => ({ entries: [] }) as never,
    isApplied: async () => false,
    latestPublished: async () => null,
    ...over,
  };
}
