# SDD ledger — plan: /home/vladimir-tkach/Projects/22/docs/superpowers/plans/2026-12-01-migrate-dry-run-doctor-agent.md

Spec: docs/superpowers/specs/2026-12-01-migrate-dry-run-doctor-agent-design.md (read, binding)
Branch: feature/migrate-dry-run-doctor-agent (cut from origin/dev). BASE0 = 2456fe8 (spec+plan docs commit).
Workspace rule: no worktree (owner's global rule: worktrees only on request); branch is not main/dev.
Git rule for subagents: commit to this branch allowed, NEVER push, never switch branches, verify `git branch --show-current` before commit. Controller pushes and opens the PR to dev at the end.

## Pre-flight table
Pairs sharing a file or interface:
| Tasks | Produces -> consumes | Found |
|-|-|-|
| T1 -> T2 | AgentId/AGENT_IDS -> parseMigrateFlags validation | consistent |
| T1 -> T4 | InstalledAgent, detectInstalledAgents/createDetectDeps -> selectAgent/createSelectDeps | consistent |
| T1,T5 -> T6 | InstalledAgent, buildAgentPrompt, invokeAgent/InvokeResult -> HandoffDeps/createAiPromptHandler | consistent |
| T2 -> T6 | AiPromptOutcome in run.ts -> handler return type | consistent |
| T2,T3,T6,T10 share migrate-cli.ts | sequential edits (parse flags, dry-run, wiring, helper move) | no overlap; each task re-reads the file |
| T3 <-> T6 | both mention showing explicit --agent in dry-run | duplicate -> Ruling 2 |
| T7 -> T8,T9,T10 | Check/CheckContext/DoctorDeps/runDoctor -> new checks | default check list must be extended by each -> Ruling 1 |
| T8 -> T9 | readEnv/envDirs/parseEnv -> checkPorts/checkRedis | consistent |
| T7 -> T10 | loadRegistry export from migrate-cli; T10 moves highestVersion/projectAxes from migrate-cli to plan.ts | consistent, T10 re-reads migrate-cli |
| T7 -> T11 | dist/cli.js doctor exit codes -> smoke step | consistent |
Per-task self-consistency: T1-T11 each: tests specified vs code specified agree; files created vs later touched agree except the registration gap (Ruling 1).
Rubric defects mandated by plan: none (every test has assertions; no verbatim duplication mandated).

## Rulings
Ruling 1: each of T8, T9, T10 must append its check(s) to the default check list in doctor/run.ts (DEFAULT_CHECKS, exported by T7) and add one test that runDoctor includes them — plan T7 says "every check runs in order" but never says who registers later checks — costs: a check that exists but never runs.
Ruling 2: explicit --agent=<id> shown on the would-pause dry-run row is implemented in T3 (flags are available there); T6 only verifies it — duplicated sentence in plan — costs: none.
Ruling 3: runDoctorCli ignores unknown flags (plan T7 wording "rejects unknown flags none needed" is ambiguous) — matches migrate parser — costs: none.
Ruling 4: models: implementers/reviewers on sonnet (plan gives signatures, not bodies = prose-like work); final whole-branch review on fable.

## Tasks
Task 1: dispatched (BASE 2456fe8, implementer agent a45a82e4a8b59d861, sonnet)
Task 1: implemented (commits 6c36286, d5ea702), review dispatched (agent a3a5502650ceaa901)
Task 1: complete (commits 2456fe8..d5ea702, review clean)
Task 1: minor (deferred): createDetectDeps ignores PATHEXT on win32 (agent step is skipped on win32 anyway)
Task 1: minor (deferred): versionOutput swallows errors silently (spec'd); test helper def(id: string) loosely typed; detect.unit.test.ts:80 unguarded index
Task 2: dispatched (BASE d5ea702, implementer aaa9d7d69717358bd, sonnet)
Task 2: implemented (commit e0a3790; concern: flags tests never observed RED), review dispatched
Task 2: complete (commits d5ea702..e0a3790, review clean)
Task 2: minor (deferred): run.ts:205 doc comment is one over-long line (reflow); bare `--agent` vs `--agent=` share an error message, empty-value untested; no combined-flags test
Task 3: dispatched (BASE e0a3790, sonnet)
Task 3: implemented (commit c920c24), review dispatched
Task 3: complete (commits e0a3790..c920c24, review clean)
Task 3: minor (deferred): dry-run labels terser than spec wording ("would run"/"would pause [agent: x]"/"after the pause" vs "would run codemod"/"would hand to <agent>"/"after the pause: runs once the prompt step is done"); formatDryRun empty-plan branch effectively dead (CLI prints outro itself); no CLI-level test for --dry-run --agent=<id> or an applied entry
Task 4: dispatched (BASE c920c24, sonnet)
Task 4: implemented (commit a74cf07), review dispatched
Task 4: complete (commits c920c24..a74cf07, review clean)
Task 4: minor (deferred): no-tty/win32/explicit-rejection tests don't assert detect/choose not called; no win32+no-tty precedence test; cancelled clack prompt = declined is silent (add a comment)
Task 5: dispatched (BASE a74cf07, sonnet)
Task 1: minor (deferred, confirmed by controller tsc -p tsconfig.spec.json): detect.unit.test.ts:24 TS2532 possibly undefined (fix in final cleanup)
Task 5: implemented (commit 9002115; DONE_WITH_CONCERNS about test typecheck: controller verified spec tsc clean for new tests), review dispatched
Task 5: complete (commits a74cf07..9002115, review clean)
Task 5: minor (deferred): truncateUtf8 grow loop O(n) rescans (binary search possible); budget clamps to 0 if head alone exceeds cap; signal-terminated child resolves exitCode null (callers must treat null as failure, untested); no tests for empty diff / exactly-at-cap / emoji at the cut; invoke tests leave temp dirs (TMPDIR cleanup covers them)
Task 6: dispatched (BASE 9002115, sonnet)
Ruling 5: createHandoffDeps lives in agent/handoff.ts instead of migrate-deps.ts (implementer cites a circular import) — the brief fixes its signature not its file; behaviour is identical — costs: a re-export if a later task expects it in migrate-deps. Reviewer to confirm no circularity workaround is hiding a design problem.
Task 6: implemented (commit ba035f4; DONE_WITH_CONCERNS: tests not written first, RED shown afterwards by moving handoff.ts away), review dispatched on opus (code spawns a process and commits to the user's project)
Task 6: review clean (opus: 0 critical, 0 important)
Ruling 6: Task 6 Minor 1 (agent commits on its own is mis-reported as "nothing changed"; a `migrate: <id>` subject made by the agent would be taken by isApplied) is promoted to a fix, together with Minors 2-4 — the spec names "an agent that commits on its own" as an anti-goal, so it is not polish — costs: one more small round on Task 6. Minors 5,7,8 deferred; Minor 6 (circularity claim false) noted: location kept, rationale in the report was inaccurate.
Task 6: minor (deferred): Ctrl-C at confirm = "no" (safe, arguably should abort); duplicated git execFile helper + status --porcelain clean check between handoff.ts and migrate-deps.ts; no test that select is skipped when no ai-prompt entry, no test that --agent=<id> rejection propagates out of runMigrateCli, commit-rejects test does not assert confirm/statusShort called first
Task 6: fix round 1/5 dispatched for re-review (4 findings, commit 862e8b2)
Task 6: fix round 1/5 (4 addressed, 0 open — self-commit detection, leftover changes on non-zero exit, diff HEAD --stat, STAGED wording; commits ba035f4..862e8b2)
Task 6: complete (commits 9002115..862e8b2, review clean after 1 fix round)
Task 6: minor (deferred): headSha throws on an unborn HEAD (repo with no commits) outside any try/catch; e2e self-commit test does not assert the 'paused' return (unit tests do); no test pins `git diff HEAD --stat` output
Task 7: dispatched (BASE 862e8b2, sonnet; carries Rulings 1 and 3, exports of loadRegistry/fetchLatestVersion)
Task 7: implemented (commit 4a318bc; DONE_WITH_CONCERNS: observations only — createDoctorDeps takes optional installedVersion because readSelfVersion is async; crashing check named by check.name). TODO at the end: memory says commit .superpowers/sdd records into the branch (gitignored -> git add -f).
Task 7: review dispatched
Task 7: review: 1 important (installedVersion silently falls back to '0.0.0' -> Task 10 would report bogus drift), fix round 1 dispatched. Task 10 dispatch must carry: DoctorDeps.installedVersion is string | null; the generator check skips the "newer than the CLI" comparison when null.
Task 7: minor (deferred): crash id uses function name vs normal ids (give Check an explicit id); unreadable/non-numeric .nvmrc treated as absent; no test for v24.1.0 or non-numeric .nvmrc, colour branch, runDoctorCli exit code; packageManager assumed string
Task 7: fix round 1/5 dispatched for re-review (commit d011621)
Task 7: fix round 1/5 (2 addressed, 0 open — installedVersion string|null, which-arg pin; commits 4a318bc..d011621)
Task 7: complete (commits 862e8b2..d011621, review clean after 1 fix round)
Task 8: dispatched (BASE d011621, sonnet; carries Ruling 1)
Task 8: implemented (commit b5f6765, no concerns), review dispatched
Task 8: complete (commits d011621..b5f6765, review clean)
Task 8: minor (deferred): readEnv turns every read error into null (non-ENOENT reported as "missing .env", should rethrow); inline `# comment` after an empty value counts as filled; relative() label has backslashes on win32; duplicate key keeps last (dotenv keeps first); symlinked microservice dirs skipped; secret.ts nested ternaries
Task 9: dispatched (BASE b5f6765, sonnet; carries Ruling 1; no passwords/URLs in messages)
Task 9: implemented (commit d911abf, no concerns), review dispatched
Task 9: review: 0 critical, 0 important (reviewer listed the spec line as "all minor")
Ruling 7: fix three of Task 9's minors now in one small round: IPv6 bracket host gives a false warn; the dedupe test does not exercise dedupe (a no-dedupe implementation would pass); Redis needed but no usable *_REDIS_URL is silent although that is exactly the state in which the gateway cannot boot — a diagnostic tool must not be silent there — costs: one small round. Remaining minors deferred.
Task 9: minor (deferred): where-string parsed back into host/port (keep {host,port} in the map); ports.ts and redis.ts locate .env files differently (ports without .env.example, redis via envDirs); no test for SESSION_STORE=redis explicitly or for several *_REDIS_URL keys
Task 9: fix round 1/5 dispatched for re-review (commit 7c4d6f0)
Task 9: fix round 1/5 (3 addressed, 0 open — IPv6 brackets, dedupe test, no-URL warn; commits d911abf..7c4d6f0)
Task 9: complete (commits b5f6765..7c4d6f0, review clean after 1 fix round)
Task 9: note: dedupe is structural (Map keyed by port), so removing the has() guard alone would not break the dedupe test; the test pins observable behaviour (one probe, one warn)
Task 10: dispatched (BASE 7c4d6f0, sonnet; carries Ruling 1 and the installedVersion string|null contract)
Task 10: implemented (commit 0bcccad, no concerns), review dispatched
Task 10: complete (commits 7c4d6f0..0bcccad, review clean)
Task 10: minor (deferred): generator tests assert only level==='ok' for ok cases; null-installed test does not assert the pending warn still fires; no tests for missing/'0.0.0'/unparsable generatorVersion, empty registry, latestPublished/isApplied/registry rejecting; malformed generatorVersion makes semver.gt throw inside computePlan (migrate has the same behaviour; runIsolated reports it); `const pending = []` implicit type
Task 11: dispatched (BASE 0bcccad, sonnet). Ports 3001/4001 held by the owner's crawler-nx project (pid 2355019/2355020, started 21:40:58): not touched; real smoke verification runs WITHOUT --run (doctor step precedes the boot phase). Full boot smoke with --run is a TODO once the owner frees the ports.
Task 11: BLOCKED report: (a) lint error: unused `import semver` at migrate-cli.ts:3 left by Task 10's move (Task 10 never ran lint) -> defect of Task 10; (b) work otherwise done and uncommitted (AGENTS.md, 2 runbooks, README, smoke-scaffold.mjs, changeset); real install smoke (no --run) printed the doctor report and ended `✓ smoke OK`.
Ruling 8: the real doctor run on a fresh scaffold gave 18 env warnings, mostly noise: the generator REMOVES keys for unchosen features from `.env` (UPLOAD_*, PAYMENT_*, AI_*, MAX_FILE_SIZE_KB, SESSION_REDIS_URL with memory) but keeps `.env.example` complete; the spec's per-key rule treated absent as empty. Spec edited (Env files row + call 9): skip keys absent from .env; one warn per .env file with up to five key names then "and N more". Task 8 gets a fix round. Provider-specific noise (FB_ADMIN_* placeholders in a Supabase project's auth/.env) is NOT filtered (needs a provider table) — deferred.
Sequence (one implementer at a time, shared tree): 1) Task 10 implementer removes the unused semver import; 2) Task 8 implementer: env check grouping; commits only its own files (git add <paths>, never -A: Task 11's changes sit uncommitted in the tree); 3) Task 11 implementer finalises (docs wording, re-verify, commit incl. the edited spec).
Task 11: BLOCKED report: (a) lint error: unused `import semver` at migrate-cli.ts:3 left by Task 10's move (Task 10 never ran lint) -> defect of Task 10; (b) work otherwise done and uncommitted (AGENTS.md, 2 runbooks, README, smoke-scaffold.mjs, changeset); real install smoke (no --run) printed the doctor report and ended `✓ smoke OK`.
Ruling 8: the real doctor run on a fresh scaffold gave 18 env warnings, mostly noise: the generator REMOVES keys for unchosen features from `.env` (UPLOAD_*, PAYMENT_*, AI_*, MAX_FILE_SIZE_KB, SESSION_REDIS_URL with memory) but keeps `.env.example` complete; the spec's per-key rule treated absent as empty. Spec edited (Env files row + call 9): skip keys absent from .env; one warn per .env file with up to five key names then "and N more". Provider-specific noise (FB_ADMIN_* placeholders in a Supabase project's auth/.env) is NOT filtered (needs a provider table) — deferred.
Sequence (one implementer at a time, shared tree): 1) Task 10 implementer removes the unused semver import; 2) Task 8 implementer: env check grouping; commits only its own files (git add <paths>, never -A: Task 11's changes sit uncommitted in the tree); 3) Task 11 implementer finalises (docs wording, re-verify, commit incl. the edited spec).
Task 8: fix round 2 (Ruling 8) commit 51e6738, re-review pending
Task 10: fix round (lint) commit dd249ed: unused semver import removed, lint 0 errors
Task 8: fix round 2 (Ruling 8) re-review clean: 3 addressed, 0 open (commit 51e6738)
Task 8: minor (deferred): env.unit.test.ts:54 expect(...).toContain('B') is vacuous (SUPABASE_URL contains B) — use a distinctive key name
Task 11: finalized (commit 65cda67; real smoke without --run: doctor 0 errors, 4 warnings (was 18), smoke OK; lint/test/build 5/5), review dispatched
Task 11: review: 1 important (authoring-a-migration.md:75 claims "re-running resumes" for paused-with-changes states; the next run refuses a dirty tree, a failed commit leaves changes STAGED) + minors (AGENTS.md bullet omits commit-hook/own-commit cases; scaffold-smoke-tests.md historical "Verified with a real run" claim) -> fix round 1/5 dispatched
Task 11: fix round 1/5 commit 013a372, re-review dispatched
Task 11: fix round 1/5 (3 addressed, 0 open; commit 65cda67..013a372)
Task 11: complete (commits 51e6738..013a372, review clean after 1 fix round)
Task 11: minor (deferred): authoring-a-migration.md says "message containing `migrate: <id>`" but isApplied matches the subject EXACTLY (fix: "subject exactly"); own-commit case: a kept agent commit only counts if its subject is exactly migrate: <id>; `git restore .` does not remove untracked files
All 11 tasks complete. Final whole-branch review next (fable); then ONE fix wave if needed.
Final whole-branch review dispatched (fable) on 60078e3..013a372
Final review (fable): NOT ready — 1 critical, 3 important, 12 minors. Verified C1 for real: a --jobs=bullmq scaffold has apps/microservices/jobs/.env.example but NO .env; jobs/app.module.ts deliberately falls back to the root .env; doctor reports a false ERROR (exit 1) and the new smoke doctor step would turn the 3 jobs legs of the nightly matrix red. Spec premise "scaffold writes every .env" was false for jobs.
Ruling 9 (C1): fix on the DOCTOR side only; no scaffold change (generating a jobs .env would be a generator behaviour change = owner's call). A service whose .env is absent but which falls back to the root .env (named set: jobs) reports an ok-level note instead of the missing-.env error; a missing .env for root, apps/api and every other service stays an error — costs: a service created later with the same fallback needs adding to that set.
Ruling 10 (I1): migrate rejects unknown `--…` arguments (accepted: --to=, --dry-run, --agent=, --continue) — a mistyped safety flag (--dryrun, --dry-run=true, -n) must not silently perform a real run — costs: scripts that passed junk flags to migrate now fail loudly.
Ruling 11 (I2, I3 + triage): status uses --untracked-files=all; every agent pause path logs the concrete next step; docs say the commit subject must be EXACTLY `migrate: <id>`; agent-pause outro differs from the instructions outro; --agent=<id> is validated BEFORE any codemod runs when the plan has a pending ai-prompt entry (and its rejection-propagation is tested); dry-run labels/closing count per spec; plus the cheap safe minors: branch-switch detection, ports check skips when nothing found, generator check warns (not errors) on non-git/malformed version, doctor summary line, "never prints secrets" wording, PATHEXT on win32, readEnv rethrows non-ENOENT, "Committing…" log, codex/copilot arg-form note, two test nits. DEFERRED: confirm-to-commit gap (agent exited before the prompt; only stray background writers), loadRegistry layering, duplicated git helper, provider-specific env noise — costs: listed in the final message.
ONE fix wave, one fixer (opus), then ONE scoped re-review.
Final fix wave dispatched (opus, brief final-fix-brief.md). HEAD before: 013a372 (013a372)
Final fix wave done by opus: commits 95530db (doctor: jobs env fallback, ports skip, summary, generator warn, readEnv rethrow...), f675c3b (strict flags, agent pauses, dry-run labels, early --agent validation...), fd019e0 (docs). Self-reported: 186 tests, lint/test/build 5/5, real jobs smoke: doctor `0 errors, 5 warnings`, jobs note ok, smoke OK. Trailer in these commits says Claude Opus 5.5 (not the Sonnet line) - cosmetic.
Ruling 12 (parked, residual after the one allowed wave): on a --jobs=bullmq project doctor warns "Redis is needed but no usable *_REDIS_URL was found" — the jobs service reads JOBS_REDIS_URL, whose default lives only in apps/microservices/jobs/.env.example (it has no .env), and the hint names SESSION_REDIS_URL. A warn, not an error: smoke passes — costs: noise on every jobs project until doctor reads the jobs default (or probes redis://localhost:6379 when only jobs needs Redis). Surfaced to the owner.
Scoped re-review of the wave dispatched (opus) 013a372..HEAD.
