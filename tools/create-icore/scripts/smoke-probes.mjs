// Probes the boot phase of smoke-scaffold.mjs runs against the booted gateway.
//
// "The services stayed up for N seconds" is not "the product works": a login that answers 500, or a
// gateway that serves guarded data anonymously, boots fine. Each probe talks to the gateway the way
// a client does and returns:
//   { done: false, reason }  - the gateway is not answering yet, ask again
//   { done: true }           - passed
//   { done: true, failed }   - answered, and the answer is a defect: stop at once

import { randomUUID } from 'node:crypto';
import { createConnection } from 'node:net';

const DEFAULT_PORT = () => Number(process.env.API_PORT ?? 3001);

/** Unique, never-colliding identity for the account a probe creates. */
const probeIdentity = () => ({
  email: `smoke-${randomUUID()}@example.com`,
  password: 'Smoke-test-pass-1234',
});

/**
 * One real round trip against `/api/graphql` (api=graphql|both). `health` is public and needs no
 * CSRF token, so it proves the whole stack answers: Nest + Apollo + the global guards + the schema.
 * With auth a guarded field must answer HTTP 401 without a session, which proves the guards run on
 * GraphQL (a stack that serves guarded data anonymously is worse than one that is down).
 */
export async function probeGraphql(
  authProvider,
  { port = DEFAULT_PORT(), fetchImpl = fetch } = {},
) {
  const post = async (query) => {
    const res = await fetchImpl(`http://127.0.0.1:${port}/api/graphql`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query }),
      signal: AbortSignal.timeout(3000),
    });
    return { status: res.status, body: await res.json().catch(() => null) };
  };
  try {
    const health = await post('{ health { status } }');
    if (health.status !== 200 || health.body?.data?.health?.status !== 'ok') {
      return { done: false, reason: `/api/graphql health answered ${health.status}` };
    }
    if (authProvider !== 'none') {
      const guarded = await post('{ me { uid } }');
      if (guarded.status !== 401) {
        return {
          done: true,
          failed: `anonymous { me } answered HTTP ${guarded.status}, expected 401 (guards not applied to GraphQL)`,
        };
      }
    }
    return { done: true };
  } catch (err) {
    return { done: false, reason: `/api/graphql probe: ${String(err?.message ?? err)}` };
  }
}

/**
 * The first-user journey over REST, end to end through the real gateway, guards, session store and
 * auth microservice (services boot on the in-memory fake, since the smoke has no provider keys):
 *   1. login as an unknown user          -> 401 invalid_credentials (was 500: unmapped RPC error)
 *   2. register, then login              -> a session cookie `icore_sid`
 *   3. GET /api/auth/session with it     -> 200 (session store + AuthGuard + MS verify)
 *   4. login with a wrong password       -> 401
 *
 * Needs a working session store (`--session=memory`; the redis default needs a Redis service).
 * auth-burst allows 10 requests a minute per client and this sends 5, so once the gateway has
 * answered a single time nothing is retried: a later anomaly is a final failure, and only a network
 * error on the very first request means "not up yet".
 */
export async function probeLogin({ port = DEFAULT_PORT(), fetchImpl = fetch } = {}) {
  const base = `http://127.0.0.1:${port}/api`;
  const { email, password } = probeIdentity();
  let answered = false;

  const call = async (method, path, body, cookie) => {
    const res = await fetchImpl(`${base}${path}`, {
      method,
      headers: {
        ...(body ? { 'content-type': 'application/json' } : {}),
        ...(cookie ? { cookie } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(5000),
    });
    answered = true;
    const setCookie = res.headers?.getSetCookie?.() ?? [];
    return {
      status: res.status,
      body: await res.json().catch(() => null),
      sid: setCookie.map((c) => /^icore_sid=([^;]*)/.exec(c)?.[1]).find(Boolean),
    };
  };
  const fail = (failed) => ({ done: true, failed });

  try {
    const unknown = await call('POST', '/auth/login', { email, password });
    if (unknown.status !== 401 || unknown.body?.message !== 'invalid_credentials') {
      return fail(
        `login as an unknown user answered ${unknown.status} ${JSON.stringify(unknown.body)}, expected 401 invalid_credentials` +
          (unknown.status === 500
            ? ' (an auth strategy error is not an RpcException, so the gateway cannot map it)'
            : ''),
      );
    }

    const reg = await call('POST', '/auth/register', { email, password });
    if (reg.status !== 201) {
      return fail(`register answered ${reg.status} ${JSON.stringify(reg.body)}, expected 201`);
    }

    const login = await call('POST', '/auth/login', { email, password });
    if (login.status !== 201) {
      return fail(`login answered ${login.status} ${JSON.stringify(login.body)}, expected 201`);
    }
    if (!login.sid) return fail('login succeeded but set no icore_sid session cookie');

    const session = await call('GET', '/auth/session', undefined, `icore_sid=${login.sid}`);
    if (session.status !== 200) {
      return fail(
        `GET /auth/session with the fresh session cookie answered ${session.status}, expected 200 (session store / AuthGuard)`,
      );
    }

    const wrong = await call('POST', '/auth/login', { email, password: 'wrong-password' });
    if (wrong.status !== 401) {
      return fail(`login with a wrong password answered ${wrong.status}, expected 401`);
    }
    return { done: true };
  } catch (err) {
    const reason = String(err?.message ?? err);
    return answered
      ? fail(`login probe broke after the gateway answered: ${reason}`)
      : { done: false, reason: `login probe: ${reason}` };
  }
}

/**
 * Runs the probes in order on every call. A finished probe is remembered and never re-run (probeLogin
 * creates an account and is rate limited), a failure returns at once, an unfinished one is retried.
 */
export function composeProbes(probes) {
  const finished = new Set();
  return async () => {
    for (const [i, probe] of probes.entries()) {
      if (finished.has(i)) continue;
      const r = await probe();
      if (r.failed || !r.done) return r;
      finished.add(i);
    }
    return { done: true };
  };
}

/**
 * True when something already accepts connections on the port. The smoke boots the gateway on a
 * fixed port, so a foreign process there (another project's dev server) would answer the probes and
 * fail them with a baffling 404: check first and say so.
 */
export function isPortInUse(port, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const socket = createConnection({ port, host });
    socket.once('connect', () => (socket.destroy(), resolve(true)));
    socket.once('error', () => resolve(false));
    socket.setTimeout(1000, () => (socket.destroy(), resolve(false)));
  });
}
