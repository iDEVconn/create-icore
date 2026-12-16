# Support tiers: what CI proves for each option

`create-icore` offers many options and the number of combinations is far larger than anything CI
can scaffold. This page says, per option value, **what is actually checked**, so you know how much
to trust a choice. The tiers describe CI evidence only. They are not a promise of support hours.

Two facts apply to every tier:

- **No CI run calls a real provider.** Boot runs use the in-memory fakes (`FakeAuthStrategy`,
  `FakeStorageStrategy`) because the smoke has no provider keys. Provider code is covered by the
  shared contract suites (`runAuthContract`, `runStorageContract`) and unit tests with mocked SDKs.
  Your own provider keys are the first real exercise of a strategy in your project.
- **The nightly matrix runs on `main`** (scheduled workflows use the default branch), so a change on
  `dev` is first booted a day after promotion unless you dispatch the workflow by hand
  (see [Soak policy](./scaffold-smoke-tests.md#soak-policy)).

## The tiers

| Tier               | Evidence                                                                                                                                                         | What it means                                                                          |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| **1. Booted**      | Scaffolded, installed with npm, pnpm and yarn, built, linted, its own tests run, `doctor` run and the services booted every night (`scaffold-smoke-matrix.yml`). | A fresh project of this shape installs, builds and starts. Strongest evidence we have. |
| **2. Typechecked** | Scaffolded and `tsc --noEmit` on every affected PR (`pipeline.yml`, Layer A, link mode, no install of its own, no boot).                                         | The generated code compiles. Install and boot problems would not be seen.              |
| **3. Unit-tested** | Only the unit and contract tests of the strategy or generator code. No scaffold of this value exists in any CI workflow.                                         | Treat as best effort. Scaffold it and run the smoke yourself before relying on it.     |

## Per option

Values not listed in a row are not offered.

| Option           | Tier 1 (booted nightly)                                       | Tier 2 (typechecked only)      | Tier 3 (unit-tested only) |
| ---------------- | ------------------------------------------------------------- | ------------------------------ | ------------------------- |
| `--auth`         | `supabase`, `firebase`, `mongodb`, `none`                     | `postgres`                     |                           |
| `--db`           | `supabase`, `firebase`, `mongodb`, `d1`, `none`               | `postgres`                     | `sqlite`                  |
| `--upload`       | `supabase`, `firebase`, `cloudinary`, `mongodb`, `r2`, `none` |                                | `minio`                   |
| `--payment`      | `paypal`, `none`                                              |                                |                           |
| `--jobs`         | `bullmq`, `none`                                              |                                |                           |
| `--ai`           | `llm-router`, `none`                                          |                                |                           |
| `--transport`    | `tcp`, `nats`, `mqtt`, `rmq`, `kafka`                         | `redis`                        |                           |
| `--session`      | `memory`                                                      | `redis` (default, no boot leg) |                           |
| `--ui`           | `shadcn`, `antd`, `mui`, `none`                               |                                |                           |
| `--api`          | `rest`, `graphql`, `both`                                     |                                |                           |
| `--host`         | `node`, `cloudflare` (Worker smoke under `wrangler dev`)      |                                |                           |
| `--architecture` | `microservices`                                               | `monolith` (see below)         |                           |

Reading the table:

- `--session=redis` is the default, yet no nightly leg boots with a Redis service. The Redis session
  store is covered by its contract test against a real Redis in the `check` job, and `doctor` probes
  the Redis your project points at. If you run sessions on Redis, start it before the first boot.
- `--transport=redis` is typechecked per PR but never booted. The broker transports (`nats`, `mqtt`,
  `rmq`, `kafka`) are booted with the broker down, which proves "banner and retry, never exit", not
  message delivery.
- `--auth=postgres` and `--db=postgres` were checked live against `postgres:16` when they were
  written (see `AGENTS.md`), but that is not repeated in CI.
- A combination is only as strong as its weakest value. The nightly matrix is a covering set
  (every value at least once), not the product of all values: a pairing nobody listed
  (for example `--auth=mongodb --upload=r2`) is covered per value, not as a pair.
- `--architecture=monolith` starts in Tier 2: Layer A typechecks a monolith combo on every affected PR
  (`monolith-supabase`), and a nightly leg (`monolith-supabase-memory-shadcn`: install, build, lint,
  tests, `doctor`, boot of the one `monolith` service and the login probe) exists but has not run yet.
  Once that leg has passed on `main` the value moves to Tier 1; this page is not updated
  automatically. `Dockerfile.monolith` is built by the `docker-build` job of `pipeline.yml`, which
  runs only on pushes to `main` and PRs into `main`, so its first CI build is the `dev` → `main`
  promotion. A local `docker build -f Dockerfile.monolith .` on the repo succeeded on 2026-12-02 and
  the image answered a login with 401 under `NODE_ENV=development`; it was not built on a
  scaffolded project. A boot smoke with `--run` for a monolith passed once by hand
  (`--session=memory`, login probe included).
- The login probe (register, login, session, wrong password) runs on `--session=memory` legs with
  auth. The GraphQL probe runs on `--api=graphql|both` legs.

## Moving a value up

A value moves up a tier only by adding a leg: a row in the nightly `combo` list moves it to Tier 1,
a row in a Layer A shard moves it to Tier 2. Update this page in the same PR, and keep the combo
lists in `pipeline.yml` and `scaffold-smoke-matrix.yml` as the source of truth: if this page and the
workflows disagree, the workflows are right.
