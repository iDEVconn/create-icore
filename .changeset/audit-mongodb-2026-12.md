---
'@idevconn/create-icore': patch
---

deps: resolve the `mongodb` driver pulled in by `mongodb-memory-server-core` (7.5.0) to the 7.9 line, clearing critical advisory GHSA-qmhq-mh7j-xr7c (SRV validation) in the security audit.
