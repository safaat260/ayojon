import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { startApi } from './helpers.js';

const CONFERENCE = 1;
const DRAFT = 2;
const realFetch = globalThis.fetch;
let api, env, model, asked;
let counter = 0;

const answer = (text, extra = {}) => Response.json({ candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP', ...extra }] });

before(async () => {
  process.env.GEMINI_API_KEY = 'test-key';
  process.env.GEMINI_MODEL = 'test-model';
  api = await startApi('chat');
  ({ env } = await import('../src/config/env.js'));
  // never calls the real service
  globalThis.fetch = (url, options) => {
    if (!String(url).startsWith('https://')) return realFetch(url, options);
    asked = { url: String(url), headers: options.headers, body: JSON.parse(options.body) };
    return model(options);
  };
});
beforeEach(() => {
  model = async () => answer('ok');
});
after(async () => {
  globalThis.fetch = realFetch;
  await api.stop();
});

/** A new user for each question, so the tests do not reach the rate limit. */
async function ask(message, eventId = CONFERENCE) {
  counter += 1;
  const { token } = await api.signUp(`chat${counter}@example.com`, 'attendee', `0180000${String(counter).padStart(4, '0')}`);
  return api.call('POST', `/events/${eventId}/chat`, { token, body: { message } });
}

test('the model gets the event information and the question', async () => {
  model = async () => answer('It is at **Daffodil Smart City**.');
  const result = await ask('Where is the venue?');
  assert.deepEqual([result.status, result.data], [200, { reply: 'It is at Daffodil Smart City.', answered: true }]);
  assert.match(asked.url, /models\/test-model:generateContent$/);
  assert.equal(asked.headers['x-goog-api-key'], 'test-key');
  assert.equal(asked.url.includes('test-key'), false);
  const instructions = asked.body.systemInstruction.parts[0].text;
  for (const text of ['Daffodil Smart City', 'parking at Gate 2', 'Hands-on with React', 'seats left: 0 of 4', 'conference@example.com', 'Registration: open']) {
    assert.ok(instructions.includes(text), text);
  }
  for (const secret of ['Nafisa', 'attendee@example.com', '01700000004', 'test-key']) assert.equal(instructions.includes(secret), false, secret);
  assert.equal(asked.body.contents[0].parts[0].text, 'Where is the venue?');
});

test('an unknown answer points to the organizer in the language of the question', async () => {
  model = async () => answer('NO_ANSWER');
  const english = (await ask('Who won the match?')).data;
  assert.equal(english.answered, false);
  assert.match(english.reply, /contact the organizer at conference@example\.com/);
  const bangla = (await ask('ওয়াইফাই পাসওয়ার্ড কী?')).data;
  assert.match(bangla.reply, /আয়োজকের সাথে যোগাযোগ করুন: conference@example\.com/);
  model = async () => Response.json({ promptFeedback: { blockReason: 'SAFETY' } });
  assert.equal((await ask('bad question')).data.answered, false);
});

test('thinking parts are not shown', async () => {
  model = async () => Response.json({ candidates: [{ content: { parts: [{ text: 'secret thoughts', thought: true }, { text: 'Hello' }] } }] });
  assert.equal((await ask('hi')).data.reply, 'Hello');
});

test('every failure gives CHAT_UNAVAILABLE with the contact, and the site keeps working', async () => {
  const failures = {
    'network error': async () => Promise.reject(new TypeError('fetch failed')),
    'wrong key': async () => new Response('{}', { status: 400 }),
    'quota used up': async () => new Response('{}', { status: 429 }),
    'not json': async () => new Response('<html>'),
    'cut off answer': async () => Response.json({ candidates: [{ finishReason: 'MAX_TOKENS' }] }),
    'empty': async () => Response.json({}),
  };
  for (const [name, failure] of Object.entries(failures)) {
    model = failure;
    const result = await ask('Where?');
    assert.deepEqual([result.status, result.code], [503, 'CHAT_UNAVAILABLE'], name);
    assert.match(result.data.error.message, /conference@example\.com/);
  }
  assert.equal((await api.call('GET', '/events')).status, 200);
});

test('a slow model is stopped after 5 seconds', async () => {
  model = (options) => new Promise((resolve, reject) => options.signal.addEventListener('abort', () => reject(options.signal.reason)));
  const start = Date.now();
  const result = await ask('Where?');
  assert.equal(result.code, 'CHAT_UNAVAILABLE');
  const seconds = (Date.now() - start) / 1000;
  assert.ok(seconds > 4.5 && seconds < 7, `${seconds}s`);
});

test('without a key nothing is sent', async () => {
  asked = null;
  env.chat.apiKey = '';
  assert.equal((await ask('Where?')).code, 'CHAT_UNAVAILABLE');
  env.chat.apiKey = 'test-key';
  assert.equal(asked, null);
});

test('input and event are checked', async () => {
  assert.equal((await ask('')).code, 'VALIDATION_ERROR');
  assert.equal((await ask('x'.repeat(501))).code, 'VALIDATION_ERROR');
  assert.equal((await ask('Where?', DRAFT)).code, 'NOT_FOUND');
  assert.equal((await ask('Where?', 999)).code, 'NOT_FOUND');
});

test('guests can ask, 10 questions per minute', async () => {
  const guest = () => api.call('POST', `/events/${CONFERENCE}/chat`, { body: { message: 'Where?' } });
  for (let i = 0; i < 10; i++) assert.equal((await guest()).status, 200);
  const blocked = await guest();
  assert.deepEqual([blocked.status, blocked.code], [429, 'TOO_MANY_REQUESTS']);
  assert.equal((await ask('Where?')).status, 200); // a logged-in user has an own limit
});
