import { describe, expect, it } from 'vitest';
import { formatGatewayBanner } from '../env';

const services = [{ name: 'auth', prefix: 'AUTH' }];

describe('formatGatewayBanner', () => {
  it('appends the port to an origin without one', () => {
    const banner = formatGatewayBanner({ port: 3001, origin: 'http://localhost', services });
    expect(banner).toContain('http://localhost:3001/api');
    expect(banner).toContain('http://localhost:3001/api/docs');
  });

  it('does not repeat the port when the origin already carries it', () => {
    const banner = formatGatewayBanner({
      port: 3001,
      origin: 'http://localhost:3001/',
      services,
    });
    expect(banner).toContain('http://localhost:3001/api');
    expect(banner).not.toContain('3001:3001');
  });

  it('strips any number of trailing slashes from an origin with a port', () => {
    const banner = formatGatewayBanner({
      port: 3001,
      origin: `http://localhost:3001${'/'.repeat(50_000)}`,
      services,
    });
    expect(banner).toContain('Gateway listening on  http://localhost:3001/api');
  });

  it('keeps an origin on a default port as given', () => {
    const banner = formatGatewayBanner({ port: 3001, origin: 'https://api.example.com', services });
    expect(banner).toContain('https://api.example.com:3001/api');
  });

  it('leaves out the Swagger line when swagger is off', () => {
    const banner = formatGatewayBanner({
      port: 3001,
      origin: 'http://localhost',
      services,
      swagger: false,
    });
    expect(banner).not.toContain('Swagger');
    expect(banner).toContain('Gateway listening');
  });
});
