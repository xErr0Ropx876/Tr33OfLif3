import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolveServerPort } from '../src/server.js';

describe('API Server Port Resolution', () => {
  it('defaults to 3001 when neither API_PORT nor PORT is set', () => {
    assert.equal(resolveServerPort({}), 3001);
  });

  it('ignores reserved frontend/platform ports (3000, 8000, 8080) to avoid colliding with Vite client', () => {
    assert.equal(resolveServerPort({ PORT: '3000' }), 3001);
    assert.equal(resolveServerPort({ PORT: '8000' }), 3001);
    assert.equal(resolveServerPort({ PORT: '8080' }), 3001);
  });

  it('honors custom non-reserved PORT and explicit API_PORT overrides', () => {
    assert.equal(resolveServerPort({ PORT: '3005' }), 3005);
    assert.equal(resolveServerPort({ PORT: '3000', API_PORT: '3009' }), 3009);
    assert.equal(resolveServerPort({ PORT: 'invalid', API_PORT: 'not-a-port' }), 3001);
  });
});
