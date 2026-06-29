const test = require('node:test');
const assert = require('node:assert/strict');

const { seedDb, applyCoupon } = require('../server');

test('applyCoupon returns a percentage discount for valid coupons', () => {
  const db = seedDb();
  const result = applyCoupon(2500, 'SAVE10', db);

  assert.equal(result.discount, 250);
  assert.equal(result.coupon.code, 'SAVE10');
});

test('applyCoupon ignores invalid or below-minimum coupons', () => {
  const db = seedDb();
  const result = applyCoupon(500, 'SAVE10', db);

  assert.equal(result.discount, 0);
  assert.equal(result.coupon, null);
});
