---
'@idevconn/create-icore': patch
---

Fail fast at boot when `AUTH_TCP_SECRET` is empty in production (gateway and auth MS) instead of rejecting every auth request at runtime.
