# Contributing to iCore

Thanks for helping. iCore is the monorepo behind [`@idevconn/create-icore`](https://www.npmjs.com/package/@idevconn/create-icore),
a generator: a change here is a change in every project scaffolded from it, so the bar for tests is
"does a freshly generated project still work", not only "does this file compile".

By taking part you agree to the [Code of Conduct](./CODE_OF_CONDUCT.md). Security problems do **not** go in
a public issue: see [`SECURITY.md`](./SECURITY.md).

## Setup

- Node 24 (`.nvmrc`) and yarn 4 (node-modules linker, not PnP).
- `yarn install`, then everything runs through Nx: `yarn nx <target> <project>`.
- The architecture is in [`docs/architecture.md`](./docs/architecture.md); how the generator picks and
  strips files is in [`docs/runbooks/create-icore-blueprint-options.md`](./docs/runbooks/create-icore-blueprint-options.md).

## Branches and pull requests

1. `dev` is the working branch, `main` is the deploy and publish target. Cut `feature/<name>` (or
   `bug/<name>` for a fix) **from `dev`**.
2. Open the pull request **against `dev`**, never `main`. The maintainers promote `dev` to `main` by hand.
3. Add a changeset: `.changeset/<kebab-slug>.md` with the frontmatter
   `'@idevconn/create-icore': patch` (`minor` for a feature, `major` for a breaking change) and a
   one-line description. Every PR needs one, including tests and docs; without it the release workflow
   has nothing to publish.
4. Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/)
   (`fix(auth): ...`, `feat(create-icore): ...`, `docs: ...`, `test: ...`).
5. Maintainers merge. Please do not merge your own PR.

## Before you push

Run the checks for the projects you touched (the pre-commit hook runs `lint-staged` and
`nx affected -t lint test`, never bypass it with `--no-verify`):

```bash
npx prettier --write <the files you changed>
yarn nx run-many -t lint test build -p <project> [<project> ...]
```

CI runs `prettier --check`, so unformatted files fail it.

Describe the problem, the solution and how you tested it in the PR description. Behaviour changes need a
test; a bug fix needs a test that fails without the fix.

## Things that bite

- **Tests are Vitest** (`*.unit.test.ts(x)`, in a `__tests__` folder next to the code). Test behaviour, not
  implementation. Every auth, storage and db strategy must pass the shared contract suite
  (`runAuthContract`, `runStorageContract`).
- **`tools/create-icore/templates/` is a build artifact** (gitignored). The generator tests read it, so after
  you change anything under `apps/`, `libs/` or `tools/` regenerate it before running them:
  `node tools/create-icore/scripts/snapshot-templates.mjs`. A stale snapshot gives green tests locally and a
  red CI.
- **Adding or removing a file under `libs/` or `apps/` changes the generated project.** The golden file lists
  in `tools/create-icore/src/lib/__tests__/fixtures/` must match; update the `rest-*baseline*.txt`
  files (and the `.dirs.txt` ones when a directory appears or disappears) in the same PR.
- **Provider errors cross a transport.** An auth strategy must throw `RpcException(code)`, never a plain
  `Error`: Nest scrubs a plain error to "Internal server error" and the gateway answers 500.
- **Use the Nx generators** (`yarn nx g @nx/<plugin>:<schematic>`) to create a project or library; do not
  hand-write `project.json` or tsconfig stacks.
- **Dependency bumps:** after changing a dependency in the root `package.json`, run
  `node tools/create-icore/scripts/sync-template-shell.mjs` and commit `yarn.lock`; generated projects must
  not drift from this repo.
- **React 19 event types:** use `SyntheticEvent<HTMLFormElement>` for form submit handlers, not the
  deprecated `FormEvent`. One React component per file under `components/`.
- **GitHub Actions** must pin versions that run on Node 24 (check an action's latest release before adding it).

## Trying your change as a user would

```bash
yarn nx build create-icore
node tools/create-icore/scripts/snapshot-templates.mjs
node tools/create-icore/scripts/smoke-scaffold.mjs --auth=supabase --db=supabase --upload=none \
  --session=memory --pm=yarn --mode=install --run --run-seconds=90
```

That scaffolds a project, installs it, builds and lints it, runs its own tests and boots the services. Free
ports 3001 and 4001 first. Details: [`docs/runbooks/scaffold-smoke-tests.md`](./docs/runbooks/scaffold-smoke-tests.md).

## Documentation

Behaviour changes update the relevant page under `docs/` (new runbooks go in `docs/runbooks/`) and, when it
is a rule other contributors must know, [`AGENTS.md`](./AGENTS.md).
