### Task 1: Extract the gateway setup from `apps/api/src/main.ts`

**Files:**
- Create: `apps/api/src/configure-gateway.ts`
- Create: `apps/api/src/__tests__/configure-gateway.unit.test.ts`
- Modify: `apps/api/src/main.ts`

**Interfaces:**
- Produces: `configureGateway(app: NestExpressApplication): void` (global prefix `api`, `trust proxy` = `1` in production else `false`, `cookieParser()`, CORS from `CLIENT_ORIGIN` default `http://localhost:4200` with credentials, Swagger at `api/docs` gated by `shouldEnableSwagger`), and `assertGatewayAuthSecret(): void` (the `GATEWAY_SERVICES.some(name === 'auth')` check calling `assertAuthTcpSecret('gateway', 'apps/api/.env')`). `main.ts` calls both; behaviour of `apps/api` is unchanged.
- Consumes: `shouldEnableSwagger`, `GATEWAY_SERVICES`, `assertAuthTcpSecret`, `@icore/package.json`.

- [ ] **Step 1: Write the failing test** `configure-gateway.unit.test.ts` with a fake app recording calls (`setGlobalPrefix`, `set`, `use`, `enableCors`): sets prefix `'api'`; `trust proxy` is `1` when `NODE_ENV=production` and `false` otherwise; `enableCors` receives `{ origin: process.env.CLIENT_ORIGIN, credentials: true }` and defaults to `http://localhost:4200`; with `NODE_ENV=production` Swagger is not set up (no `SwaggerModule` call needed in the fake).
- [ ] **Step 2: Run** `yarn nx test api -- configure-gateway` and see it fail (module missing).
- [ ] **Step 3: Implement** `configure-gateway.ts` by moving the code out of `bootstrap()` in `main.ts`; `main.ts` becomes `assertGatewayAuthSecret(); const app = await NestFactory.create(AppModule); configureGateway(app); await app.listen(port)`. Keep the banner and error handling in `main.ts`.
- [ ] **Step 4: Run** `yarn nx run-many -t lint test build -p api` and see it pass; run `yarn nx run api:graphql-schema` and confirm `apps/api/schema.gql` is unchanged.
- [ ] **Step 5: Commit** `refactor(api): extract the gateway setup into configureGateway`.

