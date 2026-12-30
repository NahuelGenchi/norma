import test from 'node:test';
import assert from 'node:assert/strict';
import { formatPrice } from './app.js';
import { orderTotal } from './server.mjs';

test('formatPrice writes dollars and cents', () => {
  assert.equal(formatPrice(0), '$0.00');
  assert.equal(formatPrice(5), '$0.05');
  assert.equal(formatPrice(1250), '$12.50');
  assert.equal(orderTotal([1450, 1300]), '$27.50');
});
