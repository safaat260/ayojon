import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loginSchema, normalizePhone, registerSchema } from '../src/modules/auth/auth.schema.js';

const valid = {
  name: 'Nafisa Rahman',
  email: ' Nafisa@Example.com ',
  phone: '+880 1712-345678',
  password: 'secret123',
  role: 'attendee',
};
const errorsFor = (changes) => registerSchema.safeParse({ ...valid, ...changes }).error?.issues.map((i) => i.path[0]) ?? [];

test('phone numbers are saved in one format', () => {
  for (const phone of ['+880 1712-345678', '+880 01712-345678', '+880+8801712345678', '008801712345678', '8801712345678', '01712345678', '1712345678']) {
    assert.equal(normalizePhone(phone), '01712345678');
  }
});

test('valid sign-up data is cleaned', () => {
  const data = registerSchema.parse(valid);
  assert.equal(data.email, 'nafisa@example.com');
  assert.equal(data.phone, '01712345678');
});

test('wrong sign-up data is refused', () => {
  assert.deepEqual(errorsFor({ email: 'not-an-email' }), ['email']);
  assert.deepEqual(errorsFor({ phone: '12345' }), ['phone']);
  assert.deepEqual(errorsFor({ password: 'short1' }), ['password']);
  assert.deepEqual(errorsFor({ password: 'nonumbershere' }), ['password']);
  assert.deepEqual(errorsFor({ password: `${'ক'.repeat(30)}1` }), ['password']);
  assert.deepEqual(errorsFor({ role: 'admin' }), ['role']);
  assert.equal(registerSchema.safeParse({}).success, false);
});

test('login needs an email and a password', () => {
  assert.equal(loginSchema.safeParse({ email: 'a@b.com', password: 'x' }).success, true);
  assert.equal(loginSchema.safeParse({ email: 'a@b.com' }).success, false);
  assert.equal(loginSchema.safeParse({ email: { $gt: '' }, password: 'x' }).success, false);
});
