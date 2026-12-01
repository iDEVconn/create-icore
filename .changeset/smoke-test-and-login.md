---
'@idevconn/create-icore': patch
---

Scaffold smoke: the install mode now runs the generated project's own tests, and the boot phase probes the booted gateway with the first-user login journey (unknown user 401, register, login, session, wrong password 401) and fails fast when its port is already taken.
