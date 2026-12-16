# `create-icore migrate --dry-run`, `--agent`, and `doctor` — design

Status: draft for approval. Source: independent review of a fresh scaffold, item 15 ("migrate is good but needs a
clean tree and manual steps; add `migrate --dry-run` and `doctor`"), plus the owner's request to let `migrate` hand a
prompt migration to an AI agent the way `nx migrate --agentic` does.

## Intent and why

`create-icore migrate` upgrades an already-scaffolded project. Today it has three gaps for the person running it:

1. **No preview.** The first thing it does is demand a clean working tree, then it commits. There is no way to see
   what a run would do before letting it touch the project.
2. **Prompt migrations are a dead end.** For an `ai-prompt` entry it prints the instruction, pauses, and waits for the
   user to apply the change by hand, commit with the exact subject `migrate: <id>`, and re-run. Most users have an AI
   agent installed; Nx already detects it and runs it.
3. **No way to ask "is my project healthy?"** A newcomer whose `yarn dev` misbehaves has nowhere to find out that Node
   is old, `node_modules` is missing, an `.env` still holds `<your-project-ref>`, or port 3001 belongs to another
   project (all real causes seen while checking this scaffold).

## What Nx does (the reference, read from `nx@24.1.0`)

A migration is a generator and/or a `prompt` markdown file. `--agentic[=claude-code|codex|opencode|copilot]` detects
installed agents (PATH plus well-known paths, with a version-output prefix check because AWS also ships a `copilot`
binary), asks once whether to use one (interactive terminal only; skipped inside another agent), and drives the whole
run from one master session with on-disk handoff files, then validates the touched projects (lint, build, test). We
take the detection, the opt-in prompt and the "terminal only" rule. We deliberately do not take the master session.

## Goals

- `migrate --dry-run`: print the plan and change nothing. Works on a dirty tree.
- `migrate` hands an `ai-prompt` entry to a chosen, installed agent, then commits the result itself and continues.
- `create-icore doctor`: a read-only health report of the current project, exit code 1 on errors.
- Keep the existing model: git history is the only state, no run ids, no lock files.

## Non-goals and anti-goals

- No auto-fix in `doctor`. It reports and says what to do. (A doctor that edits the project is a second migrate.)
- No Nx-style orchestrator: no master session, handoff files, run id, resume lock, or final lint/build/test validation.
- No simulation of codemods in `--dry-run`. It lists entries; it does not predict their diff.
- No credential validity checks (no calls to Supabase, Firebase or any provider). `doctor` checks that a value is set
  and not a placeholder, not that it works.
- No persistence of the chosen agent in v1.
- No Windows agent launching in v1 (Windows shims need special quoting). On win32 the agent step is skipped and the
  instructions are printed, as in a non-interactive run.
- Anti-goal: an agent that commits on its own, writes outside the project, or runs without the user seeing it. A
  change that makes `migrate` more automatic but less reviewable is a failure.
- Not changing today's rule that an empty plan does not bump `generatorVersion`.

## Constraints

- Node >= 22, ESM, TypeScript; code under `tools/create-icore/src/`, bundled by tsup. New runtime dependencies only if
  unavoidable (`semver`, `kleur`, `@clack/prompts` are already used).
- All process, filesystem and network effects behind injected interfaces, as `migrate` already does (`CodemodDeps`),
  so tests never spawn a real agent or bind a real port.
- The registry and prompt text come from the installed `create-icore` package, so they are trusted input. The project
  directory is the agent's working directory; the agent runs under its own default permission mode (we pass no allow
  or bypass flags), so the user approves its actions exactly as in a normal session.
- Interactive terminal only for anything that prompts or launches an agent (`process.stdin.isTTY` and
  `process.stdout.isTTY`), the same rule `collectOptions` now follows.

## Approaches considered

|                | What                                                                                                                                                                                     | Trade-off                                                                                                                                                  |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A              | Write the prompt to a file and print a ready command per agent. We never launch it.                                                                                                      | Smallest and safest; the user still has to run the agent and commit by hand, which is the friction we are removing.                                        |
| **B (chosen)** | Detect agents, ask, launch the chosen one interactively with the prompt; when the session ends, show the diff, ask for confirmation and commit `migrate: <id>` ourselves, then continue. | Delivers "choose an AI and run through it" while keeping git as the only state. We own the commit, so no reliance on the agent producing an exact message. |
| C              | Nx-style master session, handoffs, run ids, final validation.                                                                                                                            | Most automation, but a large orchestrator and a second state store for a registry that has one entry today.                                                |

The owner picked B.

## Design

### CLI surface

```
create-icore migrate [--to=<version|latest>] [--dry-run] [--agent=<id>|false]
create-icore doctor
```

`--agent` takes `claude-code`, `codex`, `opencode`, `copilot`, or `false`. Unknown values fail with the allowed list.
`--continue` stays an accepted no-op.

### `migrate --dry-run`

Computes the same plan as a real run (`computePlan`) and, per entry, asks `isApplied`. Lists **every** entry in the
plan, in order. Prints, for each: id, version, kind, affected globs, and one of `already applied`,
`would run codemod`, `would pause for an AI prompt` (and, with an agent available, `would hand to <agent>`). A real
run stops at the first pending `ai-prompt`, so every pending entry after it is marked `after the pause: runs once the
prompt step is done` instead of claiming it would run now. Ends with the target version and a count. Never writes, never commits,
never bumps `generatorVersion`, does not require a clean tree. Exit code 0. An empty plan prints the same "Already up
to date" as today.

### Agent hand-off

New module `src/migrate/agent/`:

- `definitions`: the four ids, binary names, and for `copilot` the `GitHub Copilot CLI ` version-output prefix.
- `detect`: resolve each binary on `PATH` (no shell), verify identity where a prefix is defined, return the usable
  agents. Injected so tests supply a fake list.
- `select`: `--agent=<id>` picks it (error if not installed); `--agent=false` or no TTY or win32 or none installed
  means no agent. Otherwise one `clack` select (agents plus "No, print the instructions"), asked once per `migrate` run
  and reused for every prompt entry in it.
- `invoke`: spawn the agent interactively in the project directory with inherited stdio, passing the prompt as the
  initial message. The prompt is built from the entry's `description` and `diff` and tells the agent to apply the
  change adapting to local customisation, **not to commit**, and not to run `create-icore`.

`runMigrate` changes minimally: the `ai-prompt` callback may now return a promise of `'applied' | 'paused'`.
`'applied'` means the change was made and committed, so the loop continues; `'paused'` keeps today's behaviour.

The callback for an entry:

1. no agent selected: print the existing instructions, return `'paused'`;
2. agent selected: invoke it; on exit check the tree. A clean tree means the agent changed nothing: say so and return
   `'paused'`. A dirty tree: print `git status --short` (so untracked files the agent created are visible, which
   `git diff --stat` would hide) plus `git diff --stat`, and ask "Commit these changes as `migrate: <id>`?" (yes / no,
   leave the changes). Yes: `deps.commit(...)` (which stages everything, `git add -A`, as the codemod path already
   does; the confirmation after seeing the full list is the review), return `'applied'`. No: return `'paused'` with
   the changes left in the tree (the next run will refuse a dirty tree, which is correct: the user decides).
3. The commit runs the project's own hooks (no `--no-verify`, which the repo forbids). If the commit fails, for
   instance a failing pre-commit hook, report the error, leave the changes in the tree and return `'paused'`.

An agent that exits non-zero is reported and treated as `'paused'`, never as applied.

**Passing the prompt.** Inline as the agent's initial-message argument, never through a shell. A single argument is
capped at 128 KiB on Linux, so the prompt is kept under 100,000 bytes: if the entry's `diff` would exceed it, the
diff is truncated with a visible "(diff truncated)" note. The builder verifies each agent's flag for an initial
prompt against its `--help` (do not guess); an agent that cannot take an initial prompt non-interactively is left
out of the supported list rather than launched without the prompt.

**Exit codes and terminals.** `migrate` keeps today's exit code 0 when it pauses (that is not a failure of the
command). `--agent=<id>` without a TTY (or on win32) is an error, exit 1 ("an agent needs an interactive terminal"),
because an explicit request cannot be honoured; `--agent=false` and an unset `--agent` fall back to printing the
instructions.

### `doctor`

Run in a project directory. Each check returns `ok`, `warn` or `error` with a message and, for non-ok, a hint. Output
is a grouped list; exit code 1 if any `error`, else 0.

| Check             | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Node              | `error` below 22; `warn` if the project's `.nvmrc` major differs from the running Node.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Blueprint         | `error` if `blueprint.json` is missing or unparsable ("not a create-icore project").                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Dependencies      | `error` if `node_modules` is missing at the root.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Package manager   | `warn` if the blueprint's package manager binary is not on `PATH`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Env files         | For every `.env.example` in the root, `apps/api` and `apps/microservices/*` (the scaffold writes the matching `.env` files itself, so a missing one is a real problem): `error` if the sibling `.env` is missing, except for a microservice that falls back to the root `.env` (`jobs`, whose `app.module.ts` loads its own `.env` then the root one and gets none from the scaffold): its missing `.env` is an `ok` note, not an error. Otherwise look only at keys that are **present** in the `.env`: a key the scaffold removed for a feature that was not chosen (`UPLOAD_*`, `PAYMENT_*`, `AI_*`, `SESSION_REDIS_URL` with `--session=memory`, ...) is not applicable and is skipped, never reported as empty. Among the present keys, those that are empty or still a `<placeholder>` where the example has a non-empty value or a placeholder are reported in **one `warn` per `.env` file** (key names only, never values; the first five names then "and N more"), not one line per key. A file with no such keys is one `ok`. Provider-specific keys are not filtered by the chosen provider (that would need a provider table): a Supabase project's `auth/.env` still lists the Firebase placeholders the scaffold leaves there. |
| `AUTH_TCP_SECRET` | Only when `apps/microservices/auth` exists: compare `apps/api/.env` with `apps/microservices/auth/.env`. `warn` if either is empty ("required in production") or they differ ("the two must match").                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Ports             | Parse `API_PORT` and each `*_PORT` from the `.env` files; `warn` if one is already accepting connections ("in use by another process, or by this project's own dev server").                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Redis             | Skipped when the blueprint `host` is `cloudflare`. Otherwise needed when `SESSION_STORE` in `apps/api/.env` is unset or `redis` (unset means redis; the blueprint has no `session` field and none is added, so no migration), or the blueprint transport is `redis`, or `jobs` is `bullmq`. For each needed one, take its `*_REDIS_URL` value from the `.env` files and `warn` if host:port does not accept a TCP connection within 1 s.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Generator version | Compare `generatorVersion` with the installed CLI and with the pending applicable registry entries: `warn` "N migrations pending, run `create-icore migrate`" when the plan is non-empty; `ok` otherwise (a project whose version is behind but has nothing pending is not drift). The npm "latest" lookup is optional, 1.5 s timeout, silently skipped offline.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |

A missing optional feature (no auth service, no Redis need) skips its check rather than reporting ok.

`doctor` works from the current directory only, like `migrate`: no `blueprint.json` there is the "not a create-icore
project" error. It does not search parent directories.

## Testing

- Unit: dry-run output and no-write guarantee (tree dirty, no commits, blueprint unchanged); `select` over flag, TTY,
  win32, none-installed; `detect` with fake PATH and the copilot prefix check; the agent callback for applied, clean
  tree, non-zero exit, declined commit; `runMigrate` continuing after `'applied'` and stopping on `'paused'`; each
  `doctor` check with an in-memory project and injected port/redis/node probes.
- Integration: a temp git repo, a fake agent (an executable script on a temp `PATH` that edits a file), and a
  registry with one `ai-prompt` entry: migrate hands over, shows the diff, commits `migrate: <id>`, bumps the version.
  And the same with an agent that changes nothing: migrate pauses.
- The smoke matrix is not extended; `doctor` is run once against a freshly scaffolded project in the install smoke,
  after install and **before** the boot phase (so the project's own ports are free), and its exit code must be 0.
  Warnings are allowed (a fresh project legitimately has placeholder provider credentials); only errors fail it.

## Left to the builder

Exact output wording and layout, how `doctor` groups its report, the structure of the injected deps, the precise
prompt text sent to the agent, and which `.env` keys count as a placeholder beyond the `<...>` form.

## Documentation

`tools/create-icore/README.md` (migrate section, `doctor`), `docs/runbooks/authoring-a-migration.md` (what a user now
sees for an `ai-prompt` entry), `AGENTS.md` if a rule other contributors need emerges, and a changeset (minor: new
commands).

## Calls made without the owner (to check while reading)

These were open after the builder check and settled by me; none changes what is built in a way only the owner can
decide:

1. `--dry-run` lists every entry and marks those after the first pending prompt as running after the pause.
2. The agent step shows `git status --short` (with untracked files) and `git diff --stat`, then stages everything
   (`git add -A`) after confirmation; a failing commit hook means `'paused'` with the changes left in the tree.
3. The prompt goes inline as an argument, capped under 100,000 bytes (diff truncated with a note); per-agent flags are
   verified against each CLI's `--help`, not guessed.
4. `migrate` keeps exit 0 when it pauses; `--agent=<id>` without a TTY is an error; `--agent=false` falls back.
5. `doctor` and `migrate` use the current directory only.
6. Redis is read from `SESSION_STORE` in `apps/api/.env` (no blueprint field, no migration) and skipped on
   `host=cloudflare`; a missing `.env` is an `error` because the scaffold writes them.
7. Smoke runs `doctor` once, before the boot phase, and asserts exit 0 (warnings allowed).
8. The `ai-prompt` text for the agent tells it not to commit and not to run `create-icore`; `create-icore` commits.
9. (Added during execution, after the first real `doctor` run on a fresh scaffold produced 18 env warnings, most of them noise.) The env check skips keys absent from `.env` and reports one `warn` per file, not per key. The first spec wording treated an absent key as empty, but the generator removes keys for unchosen features while leaving `.env.example` complete.
