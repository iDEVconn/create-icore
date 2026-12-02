import { describe, it, expect } from 'vitest';
import { parseMigrateFlags } from '../flags.js';

describe('parseMigrateFlags', () => {
  it('defaults to dryRun false', () => {
    expect(parseMigrateFlags([])).toEqual({ dryRun: false });
  });
  it('parses --dry-run', () => {
    expect(parseMigrateFlags(['--dry-run']).dryRun).toBe(true);
  });
  it('parses --to', () => {
    expect(parseMigrateFlags(['--to=latest']).to).toBe('latest');
  });
  it('parses --agent=<id>', () => {
    expect(parseMigrateFlags(['--agent=codex']).agent).toBe('codex');
  });
  it('parses --agent=false', () => {
    expect(parseMigrateFlags(['--agent=false']).agent).toBe(false);
  });
  it('rejects an unknown agent listing the valid ids', () => {
    expect(() => parseMigrateFlags(['--agent=nope'])).toThrow(
      /claude-code, codex, opencode, copilot/,
    );
  });
  it('rejects --agent without a value', () => {
    expect(() => parseMigrateFlags(['--agent'])).toThrow(/--agent expects/);
  });
  it('accepts and ignores --continue', () => {
    expect(parseMigrateFlags(['--continue'])).toEqual({ dryRun: false });
  });
  it.each(['--dryrun', '--dry-run=true', '--dry-run=', '--dry', '-n', '--to', '--force', 'latest'])(
    'rejects the unrecognised argument %s, listing the accepted flags',
    (arg) => {
      expect(() => parseMigrateFlags([arg])).toThrow(
        /--to=<version\|latest>.*--dry-run.*--agent=<id\|false>.*--continue/s,
      );
    },
  );
  it('still parses every accepted flag together', () => {
    expect(parseMigrateFlags(['--to=0.5.0', '--dry-run', '--agent=false', '--continue'])).toEqual({
      to: '0.5.0',
      dryRun: true,
      agent: false,
    });
  });
});
