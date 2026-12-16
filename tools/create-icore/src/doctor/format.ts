import kleur from 'kleur';
import type { CheckResult, Level } from './types.js';

const ORDER: Level[] = ['error', 'warn', 'ok'];
const LABEL: Record<Level, string> = { error: 'ERROR', warn: 'WARN', ok: 'OK' };

function colorize(level: Level, text: string, useColor: boolean): string {
  if (!useColor) return text;
  return level === 'error'
    ? kleur.red(text)
    : level === 'warn'
      ? kleur.yellow(text)
      : kleur.green(text);
}

export function formatReport(
  results: CheckResult[],
  useColor: boolean = !process.env['NO_COLOR'] && process.stdout.isTTY === true,
): string[] {
  const lines: string[] = [];
  for (const level of ORDER) {
    for (const r of results.filter((x) => x.level === level)) {
      lines.push(`${colorize(level, LABEL[level].padEnd(5), useColor)} ${r.id}: ${r.message}`);
      if (r.hint) for (const line of r.hint.split('\n')) lines.push(`      ${line}`);
    }
  }
  const errors = results.filter((r) => r.level === 'error').length;
  const warnings = results.filter((r) => r.level === 'warn').length;
  lines.push('', `${errors} errors, ${warnings} warnings`);
  return lines;
}

export function exitCodeFor(results: CheckResult[]): 0 | 1 {
  return results.some((r) => r.level === 'error') ? 1 : 0;
}
