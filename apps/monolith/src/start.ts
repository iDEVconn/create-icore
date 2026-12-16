// Monolith host: the gateway (`apps/api`'s full `AppModule`) and the microservices listed in
// `hosted-apps.ts`, in one Node process over the in-process `local` transport.
//
// - `local` is set in code for every hosted prefix, never in an env file, so `apps/api` and the
//   microservices keep their real transport and a service splits out without an env edit.
//   Services not hosted here (payment, jobs, ai) keep their own transport from the env.
// - One env file, `apps/monolith/.env`, loaded when present; it never overrides variables that
//   are already set. Each hosted module's `ConfigModule` still reads its own `.env` afterwards
//   (first value wins).
// - Request signing is unchanged: the gateway signs, the auth service's `HmacAuthGuard` verifies,
//   and `assertGatewayAuthSecret` fails fast in production without `AUTH_TCP_SECRET`.
// - Not taken from the services' own `main.ts`: `bootstrapMicroservice`'s retry loop (it only
//   waits for an unreachable broker; `local` has none) and the auth service's own secret check
//   (the gateway's covers the same variable in the same process).
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { NestFactory } from '@nestjs/core';
import type { INestMicroservice } from '@nestjs/common';
import type { MicroserviceOptions } from '@nestjs/microservices';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { buildTransportMS, formatGatewayBanner } from '@icore/shared';
import { AppModule } from '../../api/src/app/app.module';
import { GATEWAY_SERVICES } from '../../api/src/app/gateway-services';
import { assertGatewayAuthSecret, configureGateway } from '../../api/src/configure-gateway';
import { shouldEnableSwagger } from '../../api/src/should-enable-swagger';
import { MICROSERVICES } from './hosted-apps';

export const DEFAULT_PORT = 3001;

// Nest's default turns a failed bootstrap into `process.exit(1)`; throw instead so the caller
// decides (main.ts logs and exits, a test reports the error).
const NEST_OPTIONS = { abortOnError: false };

export interface Monolith {
  app: NestExpressApplication;
  close(): Promise<void>;
}

export async function startMonolith(): Promise<Monolith> {
  const envFile = join(process.cwd(), 'apps/monolith/.env');
  if (existsSync(envFile)) process.loadEnvFile(envFile);

  for (const { prefix } of MICROSERVICES) {
    process.env[`${prefix}_TRANSPORT`] = 'local';
  }
  assertGatewayAuthSecret('apps/monolith/.env');

  const microservices: INestMicroservice[] = [];
  const closeMicroservices = async () => {
    for (const ms of [...microservices].reverse()) await ms.close();
  };

  try {
    for (const { prefix, module } of MICROSERVICES) {
      const ms = await NestFactory.createMicroservice<MicroserviceOptions>(module, {
        ...buildTransportMS(prefix),
        ...NEST_OPTIONS,
      });
      microservices.push(ms);
      await ms.listen();
    }

    const app = await NestFactory.create<NestExpressApplication>(AppModule, NEST_OPTIONS);
    try {
      configureGateway(app);
      await app.listen(Number(process.env['API_PORT'] ?? DEFAULT_PORT));
    } catch (err) {
      await app.close();
      throw err;
    }

    return {
      app,
      close: async () => {
        try {
          await app.close();
        } finally {
          await closeMicroservices();
        }
      },
    };
  } catch (err) {
    await closeMicroservices();
    throw err;
  }
}

/** The gateway banner; hosted services read `local` because `startMonolith` set it. */
export function formatMonolithBanner(port: number): string {
  const origin = process.env['API_ORIGIN'] ?? 'http://localhost';
  return formatGatewayBanner({
    port,
    origin,
    services: GATEWAY_SERVICES,
    swagger: shouldEnableSwagger(process.env['NODE_ENV']),
  });
}
