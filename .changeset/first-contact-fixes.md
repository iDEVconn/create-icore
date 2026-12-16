---
'@idevconn/create-icore': patch
---

Fix first-run problems: `--yes`/`-y` and a clear error instead of a silent exit 0 when there is no TTY; generated antd/mui clients now serve on 4200 to match `CLIENT_ORIGIN`; generated projects no longer ship the Redis tests that need `redis-memory-server`; a wrong password (or an unreachable Supabase) is now 401 / 503 instead of a generic 500.
