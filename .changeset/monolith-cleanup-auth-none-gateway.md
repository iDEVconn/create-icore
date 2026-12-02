---
'@idevconn/create-icore': patch
---

Fix `--auth=none` projects failing to build (`TS2307: Cannot find module 'cookie-parser'` in `configure-gateway.ts`); they now share the full gateway's `main.ts` and setup minus the cookie parser. One `isMonolith` / `hostedServices` helper replaces the copies of the monolith rules in the generator.
