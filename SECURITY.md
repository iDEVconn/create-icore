# Security policy

iCore generates authentication, session and authorization code for your project, so a flaw
in the generator or in the template becomes a flaw in every project scaffolded from it. We
take reports seriously.

## Reporting a vulnerability

**Please do not open a public issue or pull request for a security problem.**

Report it privately through GitHub:

1. Open the [Security tab](https://github.com/iDEVconn/create-icore/security) of this repository.
2. Choose **Report a vulnerability** (GitHub private vulnerability reporting).

Include what you can of:

- the affected `@idevconn/create-icore` version (shown in the CLI banner) and the flags used
  (`--auth`, `--db`, `--upload`, `--host`, `--session`, ...),
- the file or behaviour in the generated project (or in this repository) that is affected,
- steps to reproduce, and the impact you expect.

## Scope

In scope:

- the published CLI `@idevconn/create-icore` and the files it generates, including the
  gateway, the microservices, the BFF session and CSRF layer, the HMAC signing between
  gateway and auth microservice, the CASL authorization rules, and the strategy
  implementations (`libs/auth-strategies`, `libs/storage-strategies`, `libs/db-strategies`),
- the Cloudflare Workers host (`apps/worker`),
- the GitHub Actions workflows and Dockerfiles shipped in this repository and in generated
  projects.

Out of scope:

- misconfiguration of your own provider account (Supabase, Firebase, Cloudinary, ...) or of
  your own deployment, including secrets you committed,
- vulnerabilities in a third-party dependency that have no effect on iCore. Report those
  upstream; they are tracked here through Dependabot and the weekly
  [`security-audit`](./.github/workflows/security-audit.yml) workflow.

## Supported versions

Only the latest published release of `@idevconn/create-icore` receives fixes. A fix ships as
a new release; projects scaffolded earlier can pull generator and template fixes with
`npx @idevconn/create-icore migrate --to=latest` (see
[`tools/create-icore/README.md`](./tools/create-icore/README.md)).

## Disclosure

We will confirm the report, work on a fix, and coordinate the disclosure with you. Please give
us a reasonable chance to release a fix before you publish details.

## Hardening you should know about

Things the generated project already does, and what you must provide:

- Auth is a BFF session model: the browser holds only an opaque `httpOnly` cookie, never a
  provider token. CSRF protection covers every mutating route.
- `AUTH_TCP_SECRET` (the HMAC secret shared by the gateway and the auth microservice) is
  **required in production**; the gateway and the auth microservice refuse to start without it.
- Swagger, GraphQL introspection and unmasked errors are off when `NODE_ENV=production`.
  Every deployed gateway must set it.
- Rotating secrets (provider keys, `AUTH_TCP_SECRET`, `JWT_SECRET`) is on you; the
  per-provider setup notes are in [`AGENTS.md`](./AGENTS.md) and `docs/runbooks/`.
