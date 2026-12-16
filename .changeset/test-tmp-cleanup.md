---
'@idevconn/create-icore': patch
---

Tests: run each create-icore test run inside one temp root that is removed afterwards, instead of leaving ~60 generated projects per run in /tmp.
