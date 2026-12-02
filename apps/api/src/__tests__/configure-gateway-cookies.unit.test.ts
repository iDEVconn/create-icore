import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { configureGateway } from '../configure-gateway';

// Not generated with --auth=none: that gateway has no sessions, so no cookie parser (and no
// cookie-parser dependency).
describe('configureGateway cookies', () => {
  const nodeEnv = process.env['NODE_ENV'];
  afterEach(() => {
    if (nodeEnv === undefined) delete process.env['NODE_ENV'];
    else process.env['NODE_ENV'] = nodeEnv;
  });

  it('installs cookie parsing', () => {
    // Production: no Swagger, which would need a real Nest app.
    process.env['NODE_ENV'] = 'production';
    const app = { setGlobalPrefix: vi.fn(), set: vi.fn(), use: vi.fn(), enableCors: vi.fn() };
    configureGateway(app as unknown as NestExpressApplication);
    expect(app.use).toHaveBeenCalledTimes(1);
  });
});
