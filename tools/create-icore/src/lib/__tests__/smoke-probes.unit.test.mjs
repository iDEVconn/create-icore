import { describe, expect, it } from 'vitest';
import { createServer } from 'node:net';
import { composeProbes, isPortInUse, probeLogin } from '../../../scripts/smoke-probes.mjs';

// The boot phase of smoke-scaffold only proved "the services did not crash". These probes make it
// talk to the booted gateway the way a first user does, so bugs of the class "login answers 500"
// (review items 4 and 13) fail the smoke instead of reaching a user.

/** Scripted gateway: routes are matched on `METHOD /path` and may inspect the request. */
function gateway(routes) {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    const path = new URL(url).pathname;
    const key = `${init.method ?? 'GET'} ${path}`;
    calls.push({ key, init });
    const handler = routes[key];
    if (!handler) throw new Error(`unscripted ${key}`);
    const r = await handler(init, calls.filter((c) => c.key === key).length);
    return {
      status: r.status,
      headers: { getSetCookie: () => r.cookies ?? [] },
      json: async () => r.body,
    };
  };
  return { fetchImpl, calls };
}

const json = (status, body, cookies) => ({ status, body, cookies });

const healthy = () => ({
  'POST /api/auth/login': (init, n) => {
    const { password } = JSON.parse(init.body);
    // 1st call: unknown user. Later: the registered user (right / wrong password).
    if (n === 1) return json(401, { message: 'invalid_credentials' });
    return password === 'wrong-password'
      ? json(401, { message: 'invalid_credentials' })
      : json(201, { user: { email: 'x' } }, ['icore_sid=abc123; Path=/; HttpOnly']);
  },
  'POST /api/auth/register': () => json(201, { user: { email: 'x' } }, ['icore_sid=zzz; Path=/']),
  'GET /api/auth/session': (init) =>
    String(init.headers?.cookie).includes('icore_sid=abc123')
      ? json(200, { user: { email: 'x' } })
      : json(401, { message: 'invalid_session' }),
});

describe('probeLogin', () => {
  it('passes against a gateway that maps errors and keeps sessions', async () => {
    const { fetchImpl } = gateway(healthy());
    expect(await probeLogin({ fetchImpl })).toEqual({ done: true });
  });

  it('fails when login with an unknown user answers 500 (provider error not mapped)', async () => {
    const routes = healthy();
    routes['POST /api/auth/login'] = () => json(500, { message: 'Internal server error' });
    const r = await probeLogin({ fetchImpl: gateway(routes).fetchImpl });
    expect(r.done).toBe(true);
    expect(r.failed).toMatch(/500/);
    expect(r.failed).toMatch(/invalid_credentials/);
  });

  it('fails when the provider is reported unavailable although the dev fake should answer', async () => {
    const routes = healthy();
    routes['POST /api/auth/login'] = () => json(503, { message: 'auth_provider_unavailable' });
    const r = await probeLogin({ fetchImpl: gateway(routes).fetchImpl });
    expect(r.failed).toMatch(/503/);
  });

  it('fails when a successful login sets no session cookie', async () => {
    const routes = healthy();
    routes['POST /api/auth/login'] = (_init, n) =>
      n === 1 ? json(401, { message: 'invalid_credentials' }) : json(201, { user: {} }, []);
    const r = await probeLogin({ fetchImpl: gateway(routes).fetchImpl });
    expect(r.failed).toMatch(/icore_sid/);
  });

  it('fails when the session cookie is not accepted afterwards', async () => {
    const routes = healthy();
    routes['GET /api/auth/session'] = () => json(401, { message: 'invalid_session' });
    const r = await probeLogin({ fetchImpl: gateway(routes).fetchImpl });
    expect(r.failed).toMatch(/session/);
  });

  it('fails when a wrong password is accepted', async () => {
    const routes = healthy();
    routes['POST /api/auth/login'] = (_init, n) =>
      n === 1
        ? json(401, { message: 'invalid_credentials' })
        : json(201, { user: {} }, ['icore_sid=abc123; Path=/']);
    const r = await probeLogin({ fetchImpl: gateway(routes).fetchImpl });
    expect(r.failed).toMatch(/wrong password/i);
  });

  it('reports "not up yet" (retryable) when the gateway is unreachable', async () => {
    const fetchImpl = async () => {
      throw new Error('ECONNREFUSED');
    };
    const r = await probeLogin({ fetchImpl });
    expect(r).toEqual({ done: false, reason: expect.stringContaining('ECONNREFUSED') });
  });

  it('never retries once the gateway answered: a later anomaly is final (auth-burst is 10/min)', async () => {
    const calls = [];
    const fetchImpl = async (url) => {
      calls.push(new URL(url).pathname);
      if (calls.length === 1) {
        return {
          status: 401,
          headers: { getSetCookie: () => [] },
          json: async () => ({ message: 'invalid_credentials' }),
        };
      }
      throw new Error('socket hang up');
    };
    const r = await probeLogin({ fetchImpl });
    expect(r.done).toBe(true);
    expect(r.failed).toMatch(/socket hang up/);
  });
});

describe('composeProbes', () => {
  it('runs each probe until it is done, never re-runs a finished one, and stops on a failure', async () => {
    let a = 0;
    let b = 0;
    const probe = composeProbes([
      async () => (++a < 2 ? { done: false, reason: 'a not up' } : { done: true }),
      async () => (++b, { done: true }),
    ]);
    expect(await probe()).toEqual({ done: false, reason: 'a not up' });
    expect(await probe()).toEqual({ done: true });
    expect(await probe()).toEqual({ done: true });
    expect(a).toBe(2);
    expect(b).toBe(1);
  });

  it('returns the failure of a probe at once', async () => {
    const probe = composeProbes([async () => ({ done: true, failed: 'boom' })]);
    expect(await probe()).toEqual({ done: true, failed: 'boom' });
  });

  it('is done with no probes', async () => {
    expect(await composeProbes([])()).toEqual({ done: true });
  });
});

describe('isPortInUse', () => {
  it('is true for a port something listens on, false once it is free', async () => {
    const server = createServer();
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const { port } = server.address();
    expect(await isPortInUse(port)).toBe(true);
    await new Promise((r) => server.close(r));
    expect(await isPortInUse(port)).toBe(false);
  });
});
