export const AGENT_IDS = ['claude-code', 'codex', 'opencode', 'copilot'] as const;
export type AgentId = (typeof AGENT_IDS)[number];

export interface AgentDefinition {
  id: AgentId;
  displayName: string;
  /** Executable name looked up on PATH. */
  binary: string;
  /** When set, `--version` output must start with this to count as the real agent. */
  versionOutputPrefix?: string;
  /** Arguments that start an interactive session with `prompt` as the first message. */
  buildArgs(prompt: string): string[];
}

export const AGENT_DEFINITIONS: readonly AgentDefinition[] = [
  {
    id: 'claude-code',
    displayName: 'Claude Code',
    binary: 'claude',
    buildArgs: (prompt) => [prompt],
  },
  {
    id: 'codex',
    displayName: 'Codex CLI',
    binary: 'codex',
    buildArgs: (prompt) => [prompt],
  },
  {
    id: 'opencode',
    displayName: 'OpenCode',
    binary: 'opencode',
    buildArgs: (prompt) => ['--prompt', prompt],
  },
  {
    id: 'copilot',
    displayName: 'GitHub Copilot CLI',
    binary: 'copilot',
    // Other tools ship a `copilot` binary (e.g. AWS), so confirm by version banner.
    versionOutputPrefix: 'GitHub Copilot CLI ',
    buildArgs: (prompt) => ['--interactive', prompt],
  },
];
