### Task 9: Doctor ports and Redis

**Files:**

- Create: `tools/create-icore/src/doctor/checks/ports.ts`, `redis.ts`
- Test: `tools/create-icore/src/doctor/__tests__/{ports,redis}.unit.test.ts`

**Interfaces:**

- Consumes: `readEnv`, `DoctorDeps.tcpOpen`.
- Produces:

```ts
export const checkPorts: Check;
export function parseRedisUrl(url: string): { host: string; port: number } | null;
export const checkRedis: Check;
```

- [ ] **Step 1: Write the failing tests.** `ports`: `apps/api/.env` `API_PORT=3001` and `apps/microservices/auth/.env` `AUTH_PORT=4001` with a fake `tcpOpen` true for 3001 → one `warn` naming 3001 and mentioning `dev server`; all false → `ok`; a microservice `.env` with `MINIO_PORT=9000` (an external service, not a port the project binds) is **not** probed; `AUTH_PORT` appearing in both `apps/api/.env` and the auth `.env` is probed once. `parseRedisUrl`: `redis://localhost:6379` → `{localhost,6379}`; `redis://:pw@host:6380/1` → `{host,6380}`; `rediss://h` → `{h,6379}`; `not a url` → `null`. `redis`: blueprint `host:'cloudflare'` → no results; `SESSION_STORE=memory` and transport `tcp`, jobs `none` → no results; `SESSION_STORE` unset (default redis) with `SESSION_REDIS_URL=redis://localhost:6379` and `tcpOpen` false → `warn` containing `6379`; open → `ok`; `jobs:'bullmq'` and, separately, blueprint `transport:'redis'` each make Redis needed even with `SESSION_STORE=memory`.
- [ ] **Step 2: Run** `npx vitest run src/doctor` — Expected: FAIL.
- [ ] **Step 3: Implement.** Probed ports: `API_PORT` from `apps/api/.env` plus, from each `apps/microservices/<d>/.env`, only keys `AUTH_PORT|UPLOAD_PORT|NOTES_PORT|PAYMENT_PORT|AI_PORT|JOBS_PORT`; dedupe by number; host `127.0.0.1`, 1000 ms. Redis needed per the spec row; URL keys `SESSION_REDIS_URL` plus any `*_REDIS_URL` found in the `.env` files; `parseRedisUrl` via `new URL`, default port 6379.
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(create-icore): doctor port and redis checks"`.

---

