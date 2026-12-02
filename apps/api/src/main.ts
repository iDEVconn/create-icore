import 'reflect-metadata'; // Nest 12 no longer loads it itself
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { formatGatewayBanner } from '@icore/shared';
import { AppModule } from './app/app.module';
import { GATEWAY_SERVICES } from './app/gateway-services';
import { assertGatewayAuthSecret, configureGateway } from './configure-gateway';

const DEFAULT_PORT = 3001;

async function bootstrap() {
  assertGatewayAuthSecret();
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  configureGateway(app);

  const port = Number(process.env.API_PORT ?? DEFAULT_PORT);
  await app.listen(port);
}

bootstrap()
  .then(() => {
    const origin = process.env.API_ORIGIN ?? 'http://localhost';
    const port = Number(process.env.API_PORT ?? DEFAULT_PORT);
    new Logger('API-Bootstrap').log(
      formatGatewayBanner({ port, origin, services: GATEWAY_SERVICES }),
    );
  })
  .catch((err) => {
    new Logger('API-Bootstrap').error(
      'Gateway bootstrap failed',
      err instanceof Error ? err.stack : err,
    );
    process.exit(1);
  });
