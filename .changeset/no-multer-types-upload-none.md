---
'@idevconn/create-icore': patch
---

fix: `--upload=none` projects no longer list the `multer` ambient types in the api/monolith/worker tsconfigs. `@types/multer` is stripped from the dependencies in that mode, and the leftover `types` entry broke the build with `TS2688` as soon as a dependency update stopped hoisting the package by accident.
