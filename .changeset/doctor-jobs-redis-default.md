---
'@idevconn/create-icore': patch
---

doctor: on `--jobs=bullmq` projects probe the jobs default `redis://localhost:6379` when `JOBS_REDIS_URL` is unset instead of warning that no Redis URL exists.
