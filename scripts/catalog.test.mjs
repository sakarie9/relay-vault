import test from 'node:test';
import assert from 'node:assert/strict';
import { normalize, validate } from '../catalog.js';

const token = {
  model_name: 'sample',
  quota_type: 0,
  model_ratio: 1.5,
  completion_ratio: 5,
  create_cache_ratio: 1.25,
  cache_ratio: 0.1,
  enable_groups: ['B', 'A'],
  billing_mode: 'tiered_expr',
  vendor_id: 7,
};
const unit = { model_name: 'video', quota_type: 1, model_price: 0.05, enable_groups: ['A'] };
const source = {
  success: true,
  group_ratio: { B: 0.3, A: 0.04 },
  member_group_ratio: { A: 99 },
  vendors: [{ id: 7, name: 'Provider' }],
  data: [unit, token],
};
const status = { success: true, data: { price: 2 } };

test('uses explicit tier coefficients, including off-peak, cache and fixed fees', () => {
  const quote = (expr) =>
    normalize({ ...source, data: [{ ...token, billing_expr: expr }] }, status).models[0];
  const basic = quote(
    'len <= 100 ? tier("base", p * 2 + c * 10 + cc1h * 5 + cr * 0.1) : tier("long", p * 4 + c * 14)',
  );
  assert.deepEqual(basic.rows[0], {
    group: 'A',
    ratio: 0.04,
    input: 0.16,
    output: 0.8,
    read: 0.008,
    write: null,
  });
  assert.equal(
    quote('peak ? tier("peak", p * 6 + c * 12) : tier("off_peak", p * 3 + c * 6)').rows[0].input,
    0.24,
  );
  const fixed = quote('tier("base", fixed(1))');
  assert.equal(fixed.perCall, true);
  assert.equal(fixed.rows[0].input, 0.08);
});

test('uses public ratios, recharge rate, cache prices and stable order', () => {
  const c = normalize(source, status);
  assert.deepEqual(c.groups, ['A', 'B']);
  const [a, b] = c.models;
  assert.equal(a.vendor, 'Provider');
  assert.equal(a.dynamic, true);
  assert.deepEqual(a.rows[0], { group: 'A', ratio: 0.04, input: 0.24, output: 1.2, read: 0.024, write: 0.3 });
  assert.equal(b.perCall, true);
  assert.equal(b.perSecond, false);
  assert.deepEqual(b.rows[0], {
    group: 'A',
    ratio: 0.04,
    input: 0.004,
    output: null,
    read: null,
    write: null,
  });
  const shuffled = normalize({ ...source, data: [{ ...token, enable_groups: ['A', 'B'] }, unit] }, status);
  assert.deepEqual(c.models, shuffled.models);
});

test('preserves seconds, missing cache rates, and zero prices', () => {
  const [a, b] = normalize(
    {
      ...source,
      data: [
        { ...token, cache_ratio: undefined, create_cache_ratio: 0 },
        { ...unit, billing_price_unit: 'second' },
      ],
    },
    status,
  ).models;
  assert.equal(a.rows[0].read, null);
  assert.equal(a.rows[0].write, 0);
  assert.equal(b.perSecond, true);
});

test('rejects broken upstream or cached data', () => {
  for (const patch of [
    { success: false },
    { group_ratio: {} },
    { data: [] },
    { data: [token, token] },
    { data: [{ ...token, model_ratio: -1 }] },
  ]) {
    assert.throws(() => normalize({ ...source, ...patch }, status));
  }
  assert.throws(() => normalize(source, { success: true, data: {} }));
  const cached = normalize(source, status);
  cached.models[0].rows[0].input = 'wrong';
  assert.throws(() => validate(cached));
  const withCheck = normalize(source, status);
  withCheck.checkedAt = '2026-12-31T16:45:00.000Z';
  assert.equal(validate(withCheck), withCheck);
  withCheck.checkedAt = 'bad date';
  assert.throws(() => validate(withCheck));
});
