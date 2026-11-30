import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startApi } from './helpers.js';

let api;
before(async () => {
  api = await startApi('auth');
});
after(() => api.stop());

const person = { name: 'New Person', email: 'New.Person@Example.com', phone: '01911111111', password: 'Demo12345', role: 'attendee' };
const signUp = (body) => api.call('POST', '/auth/register', { body });
const login = (email, password = 'Demo12345') => api.call('POST', '/auth/login', { body: { email, password } });
const expectError = (result, status, code) => assert.deepEqual([result.status, result.code], [status, code], result.text);

test('sign up, log in and read the own account', async () => {
  const created = await signUp(person);
  assert.equal(created.status, 201, created.text);
  assert.equal(created.text.includes('password'), false);
  const { token, user } = (await login('new.person@example.com')).data;
  assert.deepEqual([user.email, user.role], ['new.person@example.com', 'attendee']);
  assert.equal((await api.call('GET', '/auth/me', { token })).data.user.name, 'New Person');
});

test('email and phone are unique', async () => {
  expectError(await signUp({ ...person, phone: '01922222222' }), 409, 'EMAIL_TAKEN');
  expectError(await signUp({ ...person, email: 'other@example.com' }), 409, 'PHONE_TAKEN');
});

test('a missing or wrong token is refused', async () => {
  expectError(await api.call('GET', '/auth/me'), 401, 'UNAUTHORIZED');
  expectError(await api.call('GET', '/auth/me', { token: 'x.y.z' }), 401, 'UNAUTHORIZED');
});

test('many people can log in from one network', async () => {
  for (let i = 0; i < 40; i++) assert.equal((await login('attendee@example.com')).status, 200);
});

test('guessing the password of one account is blocked, other accounts still work', async () => {
  for (let i = 0; i < 10; i++) expectError(await login('attendee2@example.com', `wrong-pass-${i}`), 401, 'INVALID_LOGIN');
  expectError(await login('attendee2@example.com', 'wrong-pass-x'), 429, 'TOO_MANY_REQUESTS');
  expectError(await login('ATTENDEE2@example.com'), 429, 'TOO_MANY_REQUESTS');
  assert.equal((await login('attendee3@example.com')).status, 200);
  expectError(await api.call('POST', '/auth/login', { body: { email: ['x'], password: 'y' } }), 400, 'VALIDATION_ERROR');
});

test('trying many accounts from one address is blocked too', async () => {
  let blocked = 0;
  for (let i = 0; i < 110; i++) blocked += (await login(`nobody${i}@example.com`)).status === 429 ? 1 : 0;
  assert.ok(blocked > 0);
});
