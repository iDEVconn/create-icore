import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const swagger = vi.hoisted(() => ({
  createDocument: vi.fn(() => ({})),
  setup: vi.fn(),
}));

vi.mock('@nestjs/swagger', async () => {
  const actual = await vi.importActual<typeof import('@nestjs/swagger')>('@nestjs/swagger');
  return {
    ...actual,
    SwaggerModule: {
      createDocument: swagger.createDocument,
      setup: swagger.setup,
    },
  };
});

import { assertGatewayAuthSecret, configureGateway } from '../configure-gateway';

function fakeApp() {
  const app = {
    setGlobalPrefix: vi.fn(),
    set: vi.fn(),
    use: vi.fn(),
    enableCors: vi.fn(),
  };
  return { app, asNest: app as unknown as NestExpressApplication };
}

describe('configureGateway', () => {
  const saved = {
    NODE_ENV: process.env['NODE_ENV'],
    CLIENT_ORIGIN: process.env['CLIENT_ORIGIN'],
  };

  beforeEach(() => {
    swagger.createDocument.mockClear();
    swagger.setup.mockClear();
    delete process.env['CLIENT_ORIGIN'];
  });

  afterEach(() => {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it('sets the global prefix to api and installs cookie parsing', () => {
    const { app, asNest } = fakeApp();
    configureGateway(asNest);
    expect(app.setGlobalPrefix).toHaveBeenCalledWith('api');
    expect(app.use).toHaveBeenCalledTimes(1);
  });

  it('trusts one proxy hop in production', () => {
    process.env['NODE_ENV'] = 'production';
    const { app, asNest } = fakeApp();
    configureGateway(asNest);
    expect(app.set).toHaveBeenCalledWith('trust proxy', 1);
  });

  it('does not trust proxies outside production', () => {
    process.env['NODE_ENV'] = 'development';
    const { app, asNest } = fakeApp();
    configureGateway(asNest);
    expect(app.set).toHaveBeenCalledWith('trust proxy', false);
  });

  it('enables credentialed CORS for CLIENT_ORIGIN', () => {
    process.env['CLIENT_ORIGIN'] = 'https://app.example.com';
    const { app, asNest } = fakeApp();
    configureGateway(asNest);
    expect(app.enableCors).toHaveBeenCalledWith({
      origin: 'https://app.example.com',
      credentials: true,
    });
  });

  it('defaults CORS origin to the local client', () => {
    const { app, asNest } = fakeApp();
    configureGateway(asNest);
    expect(app.enableCors).toHaveBeenCalledWith({
      origin: 'http://localhost:4200',
      credentials: true,
    });
  });

  it('serves Swagger at api/docs outside production', () => {
    process.env['NODE_ENV'] = 'development';
    const { asNest } = fakeApp();
    configureGateway(asNest);
    expect(swagger.setup).toHaveBeenCalledWith('api/docs', asNest, expect.anything());
  });

  it('does not set up Swagger in production', () => {
    process.env['NODE_ENV'] = 'production';
    const { asNest } = fakeApp();
    configureGateway(asNest);
    expect(swagger.createDocument).not.toHaveBeenCalled();
    expect(swagger.setup).not.toHaveBeenCalled();
  });
});

describe('assertGatewayAuthSecret', () => {
  const saved = {
    NODE_ENV: process.env['NODE_ENV'],
    AUTH_TCP_SECRET: process.env['AUTH_TCP_SECRET'],
  };

  afterEach(() => {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it('refuses to start in production without AUTH_TCP_SECRET, naming apps/api/.env by default', () => {
    process.env['NODE_ENV'] = 'production';
    delete process.env['AUTH_TCP_SECRET'];
    expect(() => assertGatewayAuthSecret()).toThrow('apps/api/.env');
  });

  it('names the env file the host passes (apps/monolith/.env for the monolith)', () => {
    process.env['NODE_ENV'] = 'production';
    delete process.env['AUTH_TCP_SECRET'];
    expect(() => assertGatewayAuthSecret('apps/monolith/.env')).toThrow('apps/monolith/.env');
  });

  it('passes when the secret is set', () => {
    process.env['NODE_ENV'] = 'production';
    process.env['AUTH_TCP_SECRET'] = 's3cret';
    expect(() => assertGatewayAuthSecret('apps/monolith/.env')).not.toThrow();
  });
});
