### Task 3: `apps/monolith` host

**Files:**
- Create via generator: `apps/monolith` (`yarn nx g @nx/nest:app --name=monolith --directory=apps/monolith`, matching `apps/api`'s bundler, test runner and tsconfig stack; then align `webpack.config.js` with `apps/api/webpack.config.js`)
- Create: `apps/monolith/src/hosted-apps.ts`, `apps/monolith/src/main.ts`, `apps/monolith/src/start.ts`, `apps/monolith/.env.example`
- Test: `apps/monolith/src/__tests__/monolith.unit.test.ts`

**Interfaces:**
- `hosted-apps.ts` exports `MICROSERVICES: { prefix: string; module: Type<unknown> }[]` (AUTH, UPLOAD, NOTES), the only file importing other apps' sources besides `start.ts`'s import of `AppModule` from `apps/api`.
- `start.ts` exports `startMonolith(): Promise<{ app: NestExpressApplication; close(): Promise<void> }>`: (1) `process.loadEnvFile('apps/monolith/.env')` when the file exists (does not override variables already set), (2) set `<PREFIX>_TRANSPORT=local` for every hosted prefix, (3) `assertGatewayAuthSecret()`, (4) for each entry `NestFactory.createMicroservice(module, buildTransportMS(prefix))` then `listen()`, (5) `NestFactory.create(AppModule)` from `apps/api`, `configureGateway(app)`, `listen(API_PORT ?? 3001)`. `main.ts` calls it with the error handling and banner pattern of `apps/api/src/main.ts`.
- Consumes: `configureGateway`, `assertGatewayAuthSecret` (Task 1).

- [ ] **Step 1: Write the failing test**: `startMonolith()` with `API_PORT=0`, `SESSION_STORE=memory`, no provider env, `NODE_ENV=test`: `POST /api/auth/login` for an unknown user answers `401` with `message: 'invalid_credentials'`; `GET /api/health`-style public route answers 200; `process.env.AUTH_TRANSPORT === 'local'` after start; and a second case with `UPLOAD_TRANSPORT=tcp` set beforehand still ends `local` (code wins). Close the app in `afterAll`.
- [ ] **Step 2: Run** `yarn nx test monolith` and see it fail.
- [ ] **Step 3: Implement** `hosted-apps.ts`, `start.ts`, `main.ts`; `.env.example` holds the union of the hosted services' `.env.example` keys (shared keys once) plus `API_PORT`, `CLIENT_ORIGIN`, `AUTH_TCP_SECRET`, `SESSION_STORE`. Check that the gateway banner (`GATEWAY_SERVICES`) does not print tcp ports for hosted services; adjust the banner input if it does.
- [ ] **Step 4: Run** `yarn nx run-many -t lint test build -p monolith api`; `node dist/apps/monolith/main.js` boots (Ctrl-C after the banner), then re-run `snapshot-templates.mjs`.
- [ ] **Step 5: Commit** `feat(monolith): add the Node host for the in-process gateway and microservices`.

