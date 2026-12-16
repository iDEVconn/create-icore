import type { RegistryEntry } from '../../migrations/build-registry.js';

/** Upper bound (UTF-8 bytes) for the single inline prompt argument. */
export const MAX_PROMPT_BYTES = 100_000;

const INSTRUCTIONS = [
  'You are applying one iCore migration to this project.',
  'Apply the change described below to the files in the current directory.',
  'Adapt the change to any local customization: this project may differ from the template, so keep its own code and intent intact.',
  'Do not commit, push or stage anything; leave the changes in the working tree for the owner to review.',
  'Do not run create-icore or any migration command; make the edits by hand.',
  'Finish by summarizing which files you changed and anything you skipped.',
].join('\n');

const TRUNCATED_NOTE = '\n(diff truncated)';

/** Longest prefix of `text` whose UTF-8 size is at most `maxBytes`, cut on a character boundary. */
function truncateUtf8(text: string, maxBytes: number): string {
  if (Buffer.byteLength(text) <= maxBytes) return text;
  let end = Math.min(text.length, maxBytes);
  while (end > 0 && Buffer.byteLength(text.slice(0, end)) > maxBytes) {
    end = Math.floor(end * 0.9);
  }
  // Grow back toward the limit in small steps.
  while (end < text.length && Buffer.byteLength(text.slice(0, end + 1)) <= maxBytes) {
    end += 1;
  }
  // Never end on a lone high surrogate.
  const last = text.charCodeAt(end - 1);
  if (last >= 0xd800 && last <= 0xdbff) end -= 1;
  return text.slice(0, end);
}

export function buildAgentPrompt(entry: RegistryEntry): string {
  const head = `${INSTRUCTIONS}\n\nMigration: ${entry.id}\n${entry.description}\n\nDiff:\n`;
  const full = head + entry.diff;
  if (Buffer.byteLength(full) <= MAX_PROMPT_BYTES) return full;
  const budget = MAX_PROMPT_BYTES - Buffer.byteLength(head) - Buffer.byteLength(TRUNCATED_NOTE);
  return head + truncateUtf8(entry.diff, Math.max(0, budget)) + TRUNCATED_NOTE;
}
