---
'@idevconn/create-icore': patch
---

`--auth=none --ui=shadcn` projects no longer ship the `LayoutHeader` logout test, which failed `yarn test` because the header has no logout button without auth.
