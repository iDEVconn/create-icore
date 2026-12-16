import type { BlueprintJson } from '../manifest/blueprint.js';
import type { RegistryFile } from '../migrations/build-registry.js';

export type Level = 'ok' | 'warn' | 'error';

export interface CheckResult {
  id: string;
  level: Level;
  message: string;
  hint?: string;
}

export interface DoctorDeps {
  nodeVersion: string;
  installedVersion: string | null;
  which(binary: string): Promise<string | null>;
  tcpOpen(host: string, port: number, timeoutMs: number): Promise<boolean>;
  registry(): Promise<RegistryFile>;
  isApplied(id: string, projectDir: string): Promise<boolean>;
  latestPublished(): Promise<string | null>;
}

export interface CheckContext {
  projectDir: string;
  blueprint: BlueprintJson;
}

export type Check = (ctx: CheckContext, deps: DoctorDeps) => Promise<CheckResult[]>;
