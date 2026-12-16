# SDD ledger — plan: docs/superpowers/plans/2026-12-02-monolith-architecture.md

Spec: docs/superpowers/specs/2026-12-02-monolith-architecture-design.md (approved by owner 2026-12-02: "продолжай").
Branch: feature/monolith-architecture (cut from dev). No worktree (owner rule: only when asked).
Execution: subagent-driven, chosen by owner. PR per finished feature (owner standing rule); owner merges.

## Pre-flight scan

Pairs sharing a file or interface:
| Tasks | Produces / consumes | Finding |
|---|---|---|
| 1 -> 3 | `configureGateway`, `assertGatewayAuthSecret` (apps/api) used by `start.ts` | consistent |
| 2 -> 4,5,6,7,8 | `architectureOf`, `architecture` option, `BlueprintJson.architecture` | consistent; T7 reads blueprint.architecture written by T2 |
| 3 -> 4 | `apps/monolith` must exist in templates snapshot for T4's scaffold tests | order fine; snapshot must be re-run (global constraint) |
| 3 -> 5 | T3 ships the repo's own `apps/monolith/.env.example`; T5 generates a per-feature one into the scaffold | T5's file overwrites the copied one; fine |
| 4,5,6 -> scaffold.ts / scaffold-env.ts | shared edits to call order | sequential, no conflict |
| 6 -> golden fixtures | root `Dockerfile.monolith` joins the template snapshot | must be excluded unless monolith, else default fixtures change (T6 test pins it) |
| 4 -> golden fixtures | `apps/monolith` in snapshot | must be excluded when inactive (T4 test pins it) |

Per task self-consistency:
| Task | Finding |
|---|---|
| 1 | consistent |
| 2 | consistent; conflict (c) text fixed in plan |
| 3 | test asks a public "health-style" REST route to answer 200: apps/api has only a GraphQL `health`, no REST health route (see Ruling 2) |
| 4 | consistent |
| 5 | consistent |
| 6 | consistent; gateway service name in compose to be read from the file |
| 7 | consistent |
| 8 | step 1 needs ports 3001/4001 free: stop and ask if busy |

## Rulings
Ruling 1: Subagents commit locally (one commit per task) and never push — plan's Global Constraints said "do not commit", steps said "Commit"; global CLAUDE.md "never commit" is outdated per memory (feedback-git-actions-allowed) and the previous feature did the same — plan text edited (commit "subagents commit locally") — cost if wrong: owner rewrites commits.
Ruling 2: In Task 3's test, assert 401 invalid_credentials on login and `process.env.AUTH_TRANSPORT === 'local'`; drop the "public route answers 200" assertion unless a REST public route exists (implementer checks) — plan text mandates a route the repo may not have — cost if wrong: one weaker assertion.
Ruling 3: Gateway setup lives in apps/api/src/configure-gateway.ts, not libs/shared (spec allows builder to choose the place; libs/shared lacks the deps) — cost if wrong: move the file.
Ruling 4: Task 2 (b), the "nothing to host" conflict, is not in the spec — added by me in the plan; if the owner objects it is one validateOptions branch.

## Tasks
BASE T1: 70a7207
Task 1: complete (commits 70a7207..f1bc086, review clean; 3 Minor test-strength nits parked: cookieParser assertion, swagger args, assertGatewayAuthSecret untested)
BASE T2: f1bc086
Task 2: minor (deferred): none beyond those sent in fix round 1. Task 2: fix round 1 dispatched (2 Important: arch required w/o TTY; cloudflare+monolith silently dropped). FIX_BASE=ba6823e
Task 2: fix round 1/5 (2 addressed, 0 open; commits ba6823e..c914390). Task 2: complete (commits f1bc086..c914390, review clean). Note: Task 2 also added configure-gateway paths to golden NEUTRAL_HTTP (Task 1 left golden red).
BASE T3: c914390
Task 3 carry-forward (for Task 4/5): snapshot-templates.mjs explicit app list lacks apps/monolith (T4 must add); monolith .env.example needs PAYMENT_/AI_ HOST/PORT only when those features exist (T5 generates per feature); HMAC guard warning text names apps/microservices/auth/.env, wrong in a monolith (deferred minor).
Task 3: minor (deferred): tsconfig.spec.json lacks "multer" in types (spec typecheck error only in IDE; no CI target); start.ts close() should try/finally the gateway close and use [...microservices].reverse(); ECONNREFUSED :6379 log noise from JobsClientService in the monolith test; secret hint names apps/api/.env and the HMAC guard warning names apps/microservices/auth/.env (wrong in a monolith); env path is process.cwd()-relative (Docker/dev must keep cwd at the project root).
Task 3: complete (commits c914390..f9cb419, review clean, 5 minors deferred to final review triage)
BASE T4: f9cb419
Ruling (T4): apps/monolith/src/__tests__ is maintainer-only (asserts UPLOAD/NOTES local, needs all three services): exclude it from generated projects like the redis tests (manifest/resolve.ts excludedPaths) — else a monolith scaffold without upload/notes ships a red yarn test. Handled in T4 fix round together with review findings.
Task 4: review: 1 Important (monolith test ships red in scaffolds, same as my ruling) + 3 Minor (doc comment wrap, writeHostWiring early-return, large fixtures). Task 4: fix round 1 dispatched. FIX_BASE=f04ed1d
Task 4: fix round 1/5 (2 addressed, 0 open; commits f04ed1d..bef8022). Task 4: complete (commits f9cb419..bef8022, review clean).
BASE T5: bef8022
Task 5: minor (deferred): scaffold-monolith-env.unit.test.ts:~142 strict TS2532 (scripts['dev'] noUncheckedIndexedAccess; vitest/lint miss it; fix with optional chaining); first-file-wins MONGODB_URI collapses per-service DB names in monolith env (silent change after a split; doctor shared-key warning in T7 is the mitigation, add note to runbook); AUTH_TCP_SECRET comment in monolith env says "must match apps/microservices/auth/.env"; auth-email-notice.ts:12 says CLIENT_ORIGIN lives in apps/api/.env — wrong in a monolith (most user-visible; final fix wave candidate).
Task 5: complete (commits bef8022..1e58c7c, review clean, 4 minors deferred to final review triage)
BASE T6: 1e58c7c
Task 6 carry-forward (T8 runbook): gateway (profile services) and monolith both publish 3001, so 'docker compose --profile services up' collides; to split run e.g. 'docker compose up monolith auth' — runbook must say so. No manual-deploy.yml exists in this repo (nothing to pair). docker build of Dockerfile.monolith NOT run (daemon down).
Task 6: review: 1 Important (17 strict TS errors in new compose spec; compose/Dockerfile logic fine) + minors (jobs+memory redis test missing; port 3001 doc for T8). Task 6: fix round 1 dispatched, scope extended to type-clean all spec files added on branch (incl. T5's TS2532 and apps/monolith tsconfig.spec multer types). FIX_BASE=345f774
Task 6: fix round 1/5 (2 addressed, 0 open; commits 345f774..344aed6; also resolved T5 minor TS2532 and T3 minor multer tsconfig.spec types). Task 6: complete (commits 1e58c7c..344aed6, review clean).
BASE T7: 344aed6
Task 7: minor (deferred): 'warns when empty' secret test lacks a JSON.stringify leak assertion; MONGODB_URI hint sentence appears on every warning (could be MONGODB_URI-only).
Task 7: complete (commits 344aed6..460fef0, review clean, 2 minors deferred)
BASE T8: 460fef0
Task 8: review: 3 Important (runbook states unverified split flows as fact; compose 'up monolith auth' misleading; partial-split advice contradicts start.ts forcing local) + minor (ports wording). Task 8: fix round 1 dispatched. FIX_BASE=3c5667c
Task 8: minor (deferred): runbook compose example lists 'notes' which has no compose service (and cites ai); AGENTS.md bullet says gateway/auth/upload/notes sit behind profile services though notes has no compose service. Task 8: fix round 1/5 (4 addressed, 0 open; commits 3c5667c..027d68d). Task 8: complete (commits 460fef0..027d68d, review clean). ALL TASKS COMPLETE; next: final whole-branch review.
Final review (opus): Ready to merge: With fixes. 4 Important (cli.ts next-steps name apps/microservices/auth/.env and describe split processes; assertGatewayAuthSecret hint names apps/api/.env which cannot fix it in a monolith; tools/create-icore/README.md:25 says split needs no code change; auth-email-notice.ts says CLIENT_ORIGIN in apps/api/.env) + T8 compose example lists notes (no compose service) + cheap doc fixes (support-tiers 'never built in CI' inaccurate since pipeline docker-build maps monolith; monolith-architecture.md:51 env source). One fix wave dispatched, then one scoped re-review.
Ruling 5: Parked from final review (Minor): rule duplication in 5+ places (isMonolith / hostedServices should be single helpers; unit named MANIFEST.host.monolith although it is an architecture) — real but nothing downstream builds on it; refactor later — cost if wrong: drift when a hosted feature is added.
Ruling 6: Parked (Minor): the auth=none overlay gateway main.ts (scaffold-auth-none.ts) does not call configureGateway, so with --auth=none --upload=<x> the monolith (which does) and apps/api differ (CORS, cookie parser, trust proxy, Swagger always on) — narrow combo, pre-existing overlay behaviour — cost if wrong: one remaining copy of gateway setup in an uncommon combo.
Ruling 7: Accepted (spec tension flagged by reviewer): partial split (one service out, monolith kept) needs a code change because start.ts forces local; documented as unsupported; spec reading 'stop monolith, run api + microservices' holds — cost if wrong: owner may want a per-prefix opt-out env (e.g. MONOLITH_REMOTE=auth) in a follow-up.
Ruling 8: Accepted: boot smoke (--run), hot-reload check and docker build were not run (ports 3001/4001/4200 held by another project, Docker down); labelled as unverified in docs; owner to run — cost if wrong: first real boot/Docker build happens at dev->main promotion (docker-build job maps monolith).
FIX BASE (final): 027d68d
Final re-review of the fix wave: Approved (9/9 addressed; cli.ts line 74 diagnostic stale, nodeMajor error pre-existing). Self-verification: nx run-many -t lint test build -p create-icore api monolith: 30 tasks, 30 succeeded.
