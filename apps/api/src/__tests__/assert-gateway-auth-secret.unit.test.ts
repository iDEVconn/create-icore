import { afterEach, describe, expect, it } from 'vitest';
import { assertGatewayAuthSecret } from '../configure-gateway';

// Not generated with --auth=none: the gateway proxies no auth service there, so the check is a no-op.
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
