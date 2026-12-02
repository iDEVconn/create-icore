# `--local` preset: a project that runs with no external account

Review item 22 ("docker compose for local Postgres in one step, so `yarn dev` works without an
external account").

## Why

The no-account path exists (`--auth=postgres --db=postgres --upload=minio` plus compose
`postgres`/`minio`) but is not assembled: the generated `.env` does not match compose, nothing
tells the user to start the containers, and MinIO's S3 port is not reachable from the host where
`yarn dev` runs. A new user hits a login failure or a connection error before seeing the app.

## Goals

- `npx create-icore my-app --local`, then `docker compose up -d ...` and `yarn dev` run end to end.
- Works the same for the people who try iCore for five minutes and for local development before
  switching to Supabase/Firebase (the preset is only a set of defaults; every axis stays editable).

## Non-goals

- Local Supabase via `supabase start` (its own CLI and a stack of containers).
- New providers, new flags per axis, Windows-specific handling.

## Approaches

1. Fix credentials and hints only (no preset): smallest, but a new user must know the three flags.
2. **Preset `--local` plus the fixes (chosen, agreed with the owner)**: one flag, wizard offers it.
3. Separate `local` provider axis: new surface in every manifest and test, no gain over (2).

## Design

- `--local` sets `--auth=postgres --db=postgres --upload=minio`; an explicit flag still wins. The
  interactive wizard asks "Local (no accounts) / Choose providers" first, only when no provider
  flag is given.
- Generated env matches compose: `POSTGRES_URL=postgresql://icore:icore@localhost:5432/icore`
  (auth, upload-less root `.env`), `MINIO_SECRET_KEY=change-me-minio` (the compose default),
  `JWT_SECRET` is a random 32-byte hex per scaffold instead of `change-me-in-production`.
- `docker-compose.yml`: MinIO S3 port published on `127.0.0.1:9000`; one-shot `minio-bucket`
  service creates `${MINIO_BUCKET:-icore-uploads}` (the strategy never creates it).
- Next steps print `docker compose up -d <postgres|redis|minio minio-bucket as chosen>` before
  `yarn dev` whenever a chosen provider is local; the "plug in real creds" line only for
  Supabase/Firebase.

## Tests

Unit tests for flag parsing, env contents, next steps; golden fixtures updated for the new compose
service; docs: `local-docker.md`, README flag table, changeset.
