# Task 5 report: env file, `dev` scripts and AI/README text for the monolith

Status: DONE_WITH_CONCERNS (minor, see Concerns). Commit: `1e58c7c feat(create-icore): monolith env file and dev scripts` (local, not pushed).

## Implemented

- `scaffold-env.ts`
  - `rewriteRootPackageJson`: for a monolith (`architectureOf === 'monolith'` and not cloudflare), `dev` = template `dev` + ` -p monolith[,client][,payment][,jobs][,ai-orchestrator]`; `dev:services` = template `dev` + ` --exclude=monolith`. Both derive from the template's `dev` string, so the `NX_DAEMON=false NX_ISOLATE_PLUGINS=false` prefix stays in sync. Microservices projects are untouched (no new key).
  - New `writeMonolithEnv(targetDir, opts)`: writes `apps/monolith/.env.example` and `apps/monolith/.env` (identical content). It reads the scaffold's own `apps/api/.env` and each hosted service's `apps/microservices/{auth,upload,notes}/.env` exactly as the existing writers produced them, so no key list is repeated. Then it:
    - drops the hosted prefixes' transport keys (`<P>_TRANSPORT|HOST|PORT|<REDIS|NATS|MQTT|RMQ|KAFKA>_*`, commented or not) and their "MS transport" comments;
    - dedupes active keys across files, first file wins (gateway, auth, upload, notes);
    - works per paragraph, so a comment block whose keys were all dropped goes too (e.g. the auth service's duplicate AUTH_TCP_SECRET block, notes' empty "mirror the auth MS" credentials);
    - adds `SESSION_STORE=redis` above `SESSION_REDIS_URL` when auth is on and `--session=redis`. With `--session=memory` the gateway writer's `SESSION_STORE=memory` is used as is;
    - writes `DB_PROVIDER=<opts.dbProvider>`. The notes template hardcodes `supabase`, and the monolith file would otherwise win over the root `.env`.
    PAYMENT_/AI_ keys come from the gateway `.env`, which `cleanupUnusedFeatures` → `stripGatewayTransport` already trims per feature. They keep the project's `--transport`. No line says `local`.
- `scaffold.ts`: calls `writeMonolithEnv` right after `writeMonolithWiring`, which runs after the feature cleanup.
- `scaffold-pkg.ts` `writeAiFiles`, monolith only, gated by a `mono` flag. Default text is unchanged, and a sha256 pin in the test proves it.
  - README: quick start points at `apps/monolith/.env`; "Start everything (one process: gateway + auth, upload, notes)"; a new "## One process (monolith)" section names the separate services and the `dev:services` split; the session note names `apps/monolith/.env`.
  - AGENTS: tree has `monolith/` (one process, :3001); the hosted services are marked "hosted in monolith/ (own process only after a split)", and payment/jobs/ai-orchestrator are marked "separate process". Env layering, Commands (`dev`, `dev:services`, `nx run monolith:serve`) and the .env table (one `apps/monolith/.env` row) are monolith-aware. No 4001/4002/4004 anywhere.
- Fixtures: `monolith-full-shadcn.txt` and `monolith-minimal-shadcn.txt` gain `apps/monolith/.env`. This is expected: other apps' `.env` files are already in the goldens. Default and cloudflare goldens are unchanged.

## TDD evidence

- Ran `node tools/create-icore/scripts/snapshot-templates.mjs` first.
- RED (before implementation): `npx vitest run src/lib/__tests__/scaffold-monolith-env.unit.test.ts` gave 9 failed, 3 passed. The 3 passing tests pin today's behaviour: microservices scripts are byte-identical, no monolith env for microservices, and the README/AGENTS sha256 pins, which were captured from today's output before any change.
- GREEN: 12/12 passed.
- Full gate: `yarn nx run-many -t lint test build -p create-icore --skip-nx-cache` succeeded. Tests: 85 files, 923 passed. Lint: 0 errors, 10 pre-existing warnings in untouched doctor/migrate tests. Build is green. Prettier check is clean on the touched .ts files.

## Real-scaffold check (link mode)

`smoke-scaffold.mjs` has no `--architecture` flag yet (Task 8), and it deletes its dir after typechecking. So I did the link-mode equivalent by hand:
1. Scaffolded the monolith (supabase/supabase/supabase, payment=paypal, jobs=bullmq, ui=shadcn, notes) with the source `scaffold()` into `mktemp -d /tmp/icore-smoke-XXXXXX`.
2. Symlinked the repo's `node_modules`.
3. Ran `NX_DAEMON=false NX_ISOLATE_PLUGINS=false node node_modules/nx/dist/bin/nx.js show projects`.

The project list includes `monolith`, `client`, `payment` and `jobs`, the names in `dev` (`... -p monolith,client,payment,jobs`). `nx show project <p> --json` confirms each of the four has a `serve` target. `ai-orchestrator` comes from the repo's own project.json name, and the test covers the generated value. I deleted the tmp dir afterwards, and no `/tmp/icore-*` dirs or processes are left.

## Files changed

- /home/vladimir-tkach/Projects/22/tools/create-icore/src/lib/scaffold-env.ts
- /home/vladimir-tkach/Projects/22/tools/create-icore/src/lib/scaffold-pkg.ts
- /home/vladimir-tkach/Projects/22/tools/create-icore/src/lib/scaffold.ts
- /home/vladimir-tkach/Projects/22/tools/create-icore/src/lib/__tests__/scaffold-monolith-env.unit.test.ts (new)
- /home/vladimir-tkach/Projects/22/tools/create-icore/src/lib/__tests__/fixtures/monolith-full-shadcn.txt
- /home/vladimir-tkach/Projects/22/tools/create-icore/src/lib/__tests__/fixtures/monolith-minimal-shadcn.txt

## Self-review

- The spec's reuse requirement is met by consuming the writers' output, not by refactoring them. That kept the default path byte-identical with zero risk.
- First-wins dedupe matches the spec ("shared keys once").
- `.env` and `.env.example` hold the same content: placeholders only, never real secrets. The scaffold's `.gitignore` already ignores `.env`.
- Docs (runbook, AGENTS bullet) are left to Task 8 per the plan.

## Concerns (minor)

1. Some keys differ per service in a split project but collapse to one value in the monolith. Example: `MONGODB_URI` is `icore-auth` in the auth service and `icore-upload` in the upload service, and the monolith gets `icore-auth` for both. That is the spec's first-wins choice, and Task 7's doctor check is meant to surface it.
2. The monolith env carries every provider block a service `.env` carries (e.g. Firebase placeholders with `--auth=supabase`), the same as the split project's `.env` files. It is not pruned per provider.
3. The README's "Provider setup (email links)" text comes from the shared `authEmailNotice`, and it still says "CLIENT_ORIGIN in apps/api/.env". In a monolith, the file that is read is `apps/monolith/.env`. I did not touch it because the helper is shared. Candidate for final triage.
4. The gateway's AUTH_TCP_SECRET comment, which is the copy kept, still says "Must match apps/microservices/auth/.env". In the monolith both read the same single key, so it is harmless but slightly misleading. This is the same family as the deferred T3 minor about the HMAC warning text.
