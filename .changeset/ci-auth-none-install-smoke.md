---
'@idevconn/create-icore': patch
---

CI runs two `--auth=none` combos through a real install, build and test (`scaffold-smoke-install`), because link-mode smoke cannot see a file importing a dependency the generator dropped.
