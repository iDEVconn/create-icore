import type { AddressInfo } from 'node:net';
import { startMonolith } from '../start';

type Monolith = Awaited<ReturnType<typeof startMonolith>>;

const PROVIDER_ENV = ['AUTH_PROVIDER', 'STORAGE_PROVIDER', 'DB_PROVIDER'];

function baseUrl(monolith: Monolith | undefined): string {
  if (!monolith) throw new Error('the monolith did not start');
  const { port } = monolith.app.getHttpServer().address() as AddressInfo;
  return `http://127.0.0.1:${port}/api`;
}

describe('startMonolith', () => {
  const saved = { ...process.env };
  let monolith: Monolith | undefined;

  beforeAll(async () => {
    for (const key of PROVIDER_ENV) delete process.env[key];
    process.env['API_PORT'] = '0';
    process.env['SESSION_STORE'] = 'memory';
    process.env['NODE_ENV'] = 'test';
    // Set before start: the host must still put the hosted UPLOAD service on `local`.
    process.env['UPLOAD_TRANSPORT'] = 'tcp';
    // Services the monolith does not host keep their own transport (the gateway's clients connect lazily).
    Object.assign(process.env, {
      PAYMENT_TRANSPORT: 'tcp',
      PAYMENT_HOST: '127.0.0.1',
      PAYMENT_PORT: '4003',
      AI_TRANSPORT: 'tcp',
      AI_HOST: '127.0.0.1',
      AI_PORT: '4005',
    });
    monolith = await startMonolith();
  });

  afterAll(async () => {
    await monolith?.close();
    process.env = saved;
  });

  it('answers login for an unknown user with 401 invalid_credentials through the in-process auth service', async () => {
    const res = await fetch(`${baseUrl(monolith)}/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'nobody@example.com', password: 'not-a-real-password' }),
    });

    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ message: 'invalid_credentials' });
  });

  it('puts every hosted service on the local transport', () => {
    expect(process.env['AUTH_TRANSPORT']).toBe('local');
    expect(process.env['NOTES_TRANSPORT']).toBe('local');
  });

  it('overrides a transport set in the environment for a hosted service', () => {
    expect(process.env['UPLOAD_TRANSPORT']).toBe('local');
  });

  it('leaves the transport of a service it does not host alone', () => {
    expect(process.env['PAYMENT_TRANSPORT']).toBe('tcp');
    expect(process.env['AI_TRANSPORT']).toBe('tcp');
  });
});
