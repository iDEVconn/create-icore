# Quickstart: a running app in five minutes

No Supabase, Firebase or other account needed. You need Node 24 and Docker.

1. Scaffold a project with the local preset (Postgres auth + db, MinIO uploads):

   ```bash
   npm init @idevconn/icore@latest my-app -- --local
   # yarn create @idevconn/icore@latest my-app --local
   # pnpm create @idevconn/icore my-app --local
   ```

   Pick the defaults for everything else, or add `--yes` to accept them.

2. Start the local services:

   ```bash
   cd my-app
   docker compose up -d postgres redis minio minio-bucket
   ```

3. Start the app:

   ```bash
   yarn dev
   ```

4. Open <http://localhost:4200> and register the first account. The API docs are at
   <http://localhost:3001/api/docs>.

The scaffold's own `docs/QUICKSTART.md` repeats these steps for the providers you chose.

## Something wrong?

`npx @idevconn/create-icore doctor` (run it in the project) checks Node, ports, Redis and your
`.env` files and says what to fix.

## Next

- Your own Supabase or Firebase instead: scaffold without `--local`, then fill in the values
  listed in the project's `docs/SETUP.md`.
- All flags and what each combination generates:
  [`docs/runbooks/create-icore-blueprint-options.md`](./runbooks/create-icore-blueprint-options.md).
- Running the whole backend in Docker: [`docs/runbooks/local-docker.md`](./runbooks/local-docker.md).
- One backend process instead of several: [`docs/runbooks/monolith-architecture.md`](./runbooks/monolith-architecture.md).
