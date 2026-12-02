import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { assertAuthTcpSecret } from '@icore/shared';
import { GATEWAY_SERVICES } from './app/gateway-services';
import { shouldEnableSwagger } from './should-enable-swagger';
import pkg from '@icore/package.json';

/**
 * Fail fast when the gateway proxies an auth MS without an AUTH_TCP_SECRET in
 * production (the auth=none variant has no GATEWAY auth entry, so it is skipped). `envPath` is
 * the file the error tells the operator to fix: the host's own env file.
 */
export function assertGatewayAuthSecret(envPath = 'apps/api/.env'): void {
  // The cast is for scaffolds without services, where the generated list is an empty literal
  // (`never[]`) and `s.name` would not compile.
  if ((GATEWAY_SERVICES as readonly { name: string }[]).some((s) => s.name === 'auth')) {
    assertAuthTcpSecret('gateway', envPath);
  }
}

/** App-level gateway setup shared by every host of the gateway modules. */
export function configureGateway(app: NestExpressApplication): void {
  app.setGlobalPrefix('api');
  // Single reverse proxy/load balancer in front of the gateway in production —
  // trust exactly one hop's X-Forwarded-For so express-rate-limit/@nestjs/throttler
  // key on the real client IP instead of the proxy's. `false` in dev (no proxy
  // there), since blindly trusting an untrusted hop count opens an IP-spoofing
  // rate-limit bypass.
  app.set('trust proxy', process.env['NODE_ENV'] === 'production' ? 1 : false);
  app.use(cookieParser());
  app.enableCors({
    origin: process.env['CLIENT_ORIGIN'] ?? 'http://localhost:4200',
    credentials: true,
  });

  if (shouldEnableSwagger(process.env['NODE_ENV'])) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('iCore API')
      .setDescription('iCore Gateway HTTP surface')
      .setVersion(pkg.version)
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document);
  }
}
