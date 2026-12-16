# Task 11 report

Status: DONE.

- Smoke: install-mode doctor step added to tools/create-icore/scripts/smoke-scaffold.mjs (after tests, before boot; non-zero exit fails the smoke).
- Docs: README (migrate --dry-run/--agent, doctor section matching the new env check), authoring-a-migration, scaffold-smoke-tests, AGENTS.md bullet, spec env row; changeset (minor).
- Real smoke (install, no --run), after rebuilding dist with the env fix (first re-run used a stale dist and showed the old 18 warnings; rebuilt and re-ran):

```
WARN  env: apps/microservices/auth/.env: 7 key(s) are empty or still placeholders: SUPABASE_URL, FB_ADMIN_PROJECT_ID, FB_ADMIN_PRIVATE_KEY_ID, FB_ADMIN_CLIENT_EMAIL, FB_ADMIN_CLIENT_ID and 2 more
WARN  auth-secret: AUTH_TCP_SECRET is empty in apps/api/.env and apps/microservices/auth/.env; set it before production
WARN  ports: port 3001 (API_PORT) is already in use ...
WARN  ports: port 4001 (AUTH_PORT) is already in use ...
OK    node, dependencies, package-manager, env apps/api/.env, env apps/microservices/notes/.env, generator
✓ smoke OK
```
- Verification: `nx run-many -t lint test build -p create-icore` 5/5 green; prettier clean; no template drift; /tmp/icore-smoke-* removed.

## Review round 1 fixes
- authoring-a-migration.md: pause outcomes rewritten by cause (own commit, non-zero with/without edits, nothing changed, declined, commit failed = staged), each stating what to do before re-running (next run refuses a dirty tree).
- AGENTS.md bullet: added declined confirmation and failing commit hook, pointer to the runbook.
- scaffold-smoke-tests.md: dropped the "Verified with a real install run" sentence.
- prettier --check: All matched files use Prettier code style!
