import { describe, expect, it } from 'vitest';
import { checkGeneratorVersion } from '../checks/generator.js';
import { DEFAULT_CHECKS } from '../run.js';
import type { BlueprintJson } from '../../manifest/blueprint.js';
import type { RegistryEntry } from '../../migrations/build-registry.js';
import { fakeDeps } from './helpers.js';

const bp = (o: Partial<BlueprintJson> = {}): BlueprintJson =>
  ({
    generatorVersion: '1.0.0',
    authProvider: 'supabase',
    dbProvider: 'supabase',
    upload: 'none',
    payment: 'none',
    jobs: 'none',
    example: 'notes',
    ui: 'shadcn',
    transport: 'tcp',
    ...o,
  }) as unknown as BlueprintJson;

const entry = (over: Partial<RegistryEntry> = {}): RegistryEntry => ({
  id: 'm1',
  kind: 'codemod',
  affectedAxes: ['ui:shadcn'],
  affectedGlobs: [],
  commitRange: 'a..b',
  description: 'd',
  version: '1.1.0',
  diff: '',
  ...over,
});

const ctx = (blueprint: BlueprintJson) => ({ projectDir: '/p', blueprint });

describe('checkGeneratorVersion', () => {
  it('warns about a pending migration and names the command', async () => {
    const deps = fakeDeps({ registry: async () => ({ entries: [entry()] }) });
    const res = await checkGeneratorVersion(ctx(bp()), deps);
    const w = res.find((r) => r.level === 'warn');
    expect(w?.message).toContain('1 migration');
    expect(`${w?.message} ${w?.hint ?? ''}`).toContain('create-icore migrate');
  });

  it('pluralises', async () => {
    const deps = fakeDeps({
      registry: async () => ({ entries: [entry(), entry({ id: 'm2', version: '1.2.0' })] }),
    });
    const res = await checkGeneratorVersion(ctx(bp()), deps);
    expect(res.find((r) => r.level === 'warn')?.message).toContain('2 migrations');
  });

  it('is ok when the entry is already applied', async () => {
    const deps = fakeDeps({
      registry: async () => ({ entries: [entry()] }),
      isApplied: async () => true,
    });
    const res = await checkGeneratorVersion(ctx(bp()), deps);
    expect(res.every((r) => r.level === 'ok')).toBe(true);
  });

  it('ignores entries for another axis', async () => {
    const deps = fakeDeps({
      registry: async () => ({ entries: [entry({ affectedAxes: ['payment:paypal'] })] }),
    });
    const res = await checkGeneratorVersion(ctx(bp()), deps);
    expect(res.every((r) => r.level === 'ok')).toBe(true);
  });

  it('a behind generatorVersion with nothing pending is not drift', async () => {
    const deps = fakeDeps({ registry: async () => ({ entries: [] }), installedVersion: '5.0.0' });
    const res = await checkGeneratorVersion(ctx(bp({ generatorVersion: '0.1.0' })), deps);
    expect(res.length).toBeGreaterThan(0);
    expect(res.every((r) => r.level === 'ok')).toBe(true);
  });

  it('warns to update the CLI when the project is newer than the CLI', async () => {
    const deps = fakeDeps({ installedVersion: '1.0.0' });
    const res = await checkGeneratorVersion(ctx(bp({ generatorVersion: '2.0.0' })), deps);
    const w = res.find((r) => r.level === 'warn');
    expect(w?.message).toMatch(/newer than/i);
    expect(`${w?.message} ${w?.hint ?? ''}`).toMatch(/update/i);
  });

  it('warns when a newer version is on npm', async () => {
    const deps = fakeDeps({ installedVersion: '1.0.0', latestPublished: async () => '1.5.0' });
    const res = await checkGeneratorVersion(ctx(bp()), deps);
    expect(res.some((r) => r.level === 'warn' && r.message.includes('1.5.0'))).toBe(true);
  });

  it('adds nothing when offline (latestPublished null)', async () => {
    const deps = fakeDeps({ latestPublished: async () => null });
    const res = await checkGeneratorVersion(ctx(bp()), deps);
    expect(res.every((r) => r.level === 'ok')).toBe(true);
  });

  it('skips installed-version comparisons when installedVersion is null', async () => {
    const deps = fakeDeps({
      installedVersion: null,
      latestPublished: async () => '9.9.9',
      registry: async () => ({ entries: [entry()] }),
    });
    const res = await checkGeneratorVersion(ctx(bp({ generatorVersion: '2.0.0' })), deps);
    expect(res.some((r) => /newer than|9\.9\.9/.test(r.message))).toBe(false);
    const none = await checkGeneratorVersion(
      ctx(bp({ generatorVersion: '2.0.0' })),
      fakeDeps({ installedVersion: null, latestPublished: async () => '9.9.9' }),
    );
    expect(none.every((r) => r.level === 'ok')).toBe(true);
  });

  it('warns (never errors) when isApplied throws, e.g. outside a git repository', async () => {
    const deps = fakeDeps({
      registry: async () => ({ entries: [entry()] }),
      isApplied: async () => {
        throw new Error('not a git repository');
      },
    });
    const res = await checkGeneratorVersion(ctx(bp()), deps);
    expect(res.some((r) => r.level === 'error')).toBe(false);
    const w = res.find((r) => r.level === 'warn');
    expect(w?.message).toContain('not a git repository');
  });

  it('warns (never errors) on a malformed generatorVersion', async () => {
    const deps = fakeDeps({ registry: async () => ({ entries: [entry()] }) });
    const res = await checkGeneratorVersion(ctx(bp({ generatorVersion: 'banana' })), deps);
    expect(res.some((r) => r.level === 'error')).toBe(false);
    expect(res.some((r) => r.level === 'warn' && r.message.includes('banana'))).toBe(true);
  });

  it('is part of DEFAULT_CHECKS', () => {
    expect(DEFAULT_CHECKS).toContain(checkGeneratorVersion);
  });
});
