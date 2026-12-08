import { once } from 'node:events';
import type { Server } from 'node:http';
import { connect } from 'node:net';
import { describe, expect, it } from 'vitest';
import {
  createBoundedServer,
  loadServerAddress,
  loadServerTimeouts,
  PRIVATE_CACHE_CONTROL,
} from '../server.mjs';

async function listening(server: Server): Promise<number> {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Expected TCP port');
  return address.port;
}

async function close(server: Server) {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
}

describe('production HTTP server budgets', () => {
  it('preserves explicit port and hostname flags over environment defaults', () => {
    expect(loadServerAddress(['-p', '3400', '-H', '127.0.0.1'], { PORT: '3000' })).toEqual({
      port: 3400,
      hostname: '127.0.0.1',
    });
    expect(loadServerAddress([], {})).toEqual({ port: 3000, hostname: '0.0.0.0' });
    expect(() => loadServerAddress(['-p', '0'], {})).toThrow();
  });
  it('refuses invalid and disabled budgets', () => {
    expect(loadServerTimeouts({}).requestTimeout).toBe(30_000);
    for (const value of ['0', '-1', 'NaN', '100ms', '1000000']) {
      expect(() => loadServerTimeouts({ HTTP_REQUEST_TIMEOUT_MS: value })).toThrow();
    }
    expect(() => loadServerTimeouts({ HTTP_REQUEST_TIMEOUT_MS: '100' })).toThrow();
  });

  it('returns a correlated 503 when a handler never responds, then serves another request', async () => {
    const server = createBoundedServer(
      (request, response) => {
        if (request.url === '/ok') response.end('recovered');
      },
      { HTTP_RESPONSE_TIMEOUT_MS: '50' },
    );
    const port = await listening(server);
    try {
      const result = await fetch(`http://127.0.0.1:${port}/stalled`, {
        headers: { 'x-request-id': 'server-budget-123' },
      });
      expect(result.status).toBe(503);
      expect(result.headers.get('x-request-id')).toBe('server-budget-123');
      expect(result.headers.get('cache-control')).toBe('no-store');
      expect(await result.text()).toContain('Try again');
      expect(await (await fetch(`http://127.0.0.1:${port}/ok`)).text()).toBe('recovered');
    } finally {
      await close(server);
    }
  });

  it('rejects incomplete headers on a real socket without reaching the app', async () => {
    let dispatched = false;
    const server = createBoundedServer(
      (_, response) => {
        dispatched = true;
        response.end('unexpected');
      },
      { HTTP_HEADERS_TIMEOUT_MS: '50', HTTP_REQUEST_TIMEOUT_MS: '100' },
    );
    const port = await listening(server);
    const socket = connect(port, '127.0.0.1');
    const pieces: string[] = [];
    socket.on('data', (chunk) => pieces.push(chunk.toString()));
    socket.on('error', () => {});
    try {
      await once(socket, 'connect');
      socket.write('GET / HTTP/1.1\r\nHost: localhost\r\nIncomplete: ');
      await once(socket, 'close');
      expect(pieces.join('')).toContain('408');
      expect(dispatched).toBe(false);
    } finally {
      socket.destroy();
      await close(server);
    }
  });
});

describe('private-site caching', () => {
  const PRIVATE_ENV = {
    SITE_ACCESS: 'private',
    SITE_ACCESS_USER: 'owner',
    SITE_ACCESS_PASSWORD: 'correct-horse-battery-staple',
  };

  it('replaces every route cache policy with private, no-store on a private site', async () => {
    const server = createBoundedServer((request, response) => {
      if (request.url === '/set') {
        response.setHeader('Cache-Control', 'public, max-age=86400, immutable');
        response.end('a');
      } else if (request.url === '/object') {
        response.writeHead(200, { 'Cache-Control': 'public, s-maxage=300' });
        response.end('b');
      } else if (request.url === '/frozen') {
        response.writeHead(
          200,
          'OK',
          Object.freeze({ 'cache-control': 'public, max-age=60', 'content-type': 'text/plain' }),
        );
        response.end('e');
      } else if (request.url === '/frozen-array') {
        // Node's types take a mutable array; the freeze is the point of the test.
        const frozen = Object.freeze([
          'Cache-Control',
          'public, max-age=60',
        ]) as unknown as string[];
        response.writeHead(200, frozen);
        response.end('f');
      } else if (request.url === '/array') {
        response.writeHead(200, [
          'cache-control',
          'public, max-age=60',
          'content-type',
          'text/plain',
        ]);
        response.end('c');
      } else response.end('d');
    }, PRIVATE_ENV);
    const port = await listening(server);
    try {
      for (const path of ['/set', '/object', '/frozen', '/frozen-array', '/array', '/none']) {
        // A frozen caller object must not turn a valid response into a 500.
        const result = await fetch(`http://127.0.0.1:${port}${path}`);
        expect(result.status, path).toBe(200);
        expect(result.headers.get('cache-control'), path).toBe(PRIVATE_CACHE_CONTROL);
        await result.text();
      }
    } finally {
      await close(server);
    }
  });

  it('leaves route cache policy alone on a public site', async () => {
    const server = createBoundedServer((_request, response) => {
      response.setHeader('cache-control', 'public, max-age=60');
      response.end('ok');
    }, {});
    const port = await listening(server);
    try {
      const result = await fetch(`http://127.0.0.1:${port}/`);
      expect(result.headers.get('cache-control')).toBe('public, max-age=60');
      await result.text();
    } finally {
      await close(server);
    }
  });
});
