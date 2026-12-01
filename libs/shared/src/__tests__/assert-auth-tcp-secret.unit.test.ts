import { describe, expect, it } from 'vitest';
import { assertAuthTcpSecret } from '../env';

// An empty AUTH_TCP_SECRET in production used to surface only at runtime: every request to the
// auth MS was rejected by HmacAuthGuard while the process looked healthy. Both standalone
// processes now refuse to boot instead.
describe('assertAuthTcpSecret', () => {
  const where = 'apps/microservices/auth/.env';

  it('throws in production when the secret is unset', () => {
    expect(() => assertAuthTcpSecret('auth MS', where, { NODE_ENV: 'production' })).toThrow(
      /AUTH_TCP_SECRET/,
    );
  });

  it.each(['', '   '])('throws in production when the secret is blank (%j)', (blank) => {
    expect(() =>
      assertAuthTcpSecret('auth MS', where, { NODE_ENV: 'production', AUTH_TCP_SECRET: blank }),
    ).toThrow(/AUTH_TCP_SECRET/);
  });

  it('names the env file and how to generate a secret', () => {
    expect(() => assertAuthTcpSecret('auth MS', where, { NODE_ENV: 'production' })).toThrow(
      /apps\/microservices\/auth\/\.env[\s\S]*randomBytes/,
    );
  });

  it('passes in production when the secret is set', () => {
    expect(() =>
      assertAuthTcpSecret('auth MS', where, { NODE_ENV: 'production', AUTH_TCP_SECRET: 's3cret' }),
    ).not.toThrow();
  });

  it.each([undefined, 'development', 'test'])(
    'is a no-op outside production (NODE_ENV=%s): dev keeps the warning, not a crash',
    (nodeEnv) => {
      expect(() => assertAuthTcpSecret('auth MS', where, { NODE_ENV: nodeEnv })).not.toThrow();
    },
  );
});
