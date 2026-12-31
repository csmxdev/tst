import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { test } from 'node:test';
import worker from './worker.js';

const project = 'caption-test';
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'caption-test-key', alg: 'RS256', use: 'sig' };
function token(email = 'user@example.com', sub = 'user-1') {
  const now = Math.floor(Date.now() / 1000);
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const head = encode({ alg: 'RS256', kid: jwk.kid });
  const claim = encode({
    aud: project, iss: `https://securetoken.google.com/${project}`, sub,
    email, email_verified: true, exp: now + 300, iat: now,
    firebase: { sign_in_provider: 'google.com' },
  });
  return `${head}.${claim}.${sign('RSA-SHA256', Buffer.from(`${head}.${claim}`), privateKey).toString('base64url')}`;
}

function makeEnv(onGemini, onAi = async () => ({ segments: [] })) {
  const users = {};
  const calls = { gemini: [], ai: [] };
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input);
    if (url.includes('/service_accounts/v1/jwk/')) return Response.json({ keys: [jwk] });
    if (url.startsWith('https://db.example/')) {
      const path = new URL(url).pathname.replace(/^\/|\.json$/g, '');
      const method = init.method || 'GET';
      const current = Object.hasOwn(users, path) ? users[path] : (() => {
        const prefix = `${path}/`, children = Object.entries(users).filter(([key]) => key.startsWith(prefix));
        if (!children.length) return null;
        const node = {};
        for (const [key, value] of children) {
          const rest = key.slice(prefix.length).split('/');
          let cursor = node;
          while (rest.length > 1) cursor = cursor[rest.shift()] ||= {};
          cursor[rest[0]] = value;
        }
        return node;
      })();
      if (method === 'GET') return new Response(JSON.stringify(current), { headers: { etag: '"v1"' } });
      if (init.method === 'PUT') {
        users[path] = JSON.parse(init.body);
        return Response.json({ ok: true });
      }
      if (method === 'PATCH') {
        users[path] = { ...(users[path] || {}), ...JSON.parse(init.body) };
        return Response.json({ ok: true });
      }
      if (method === 'DELETE') {
        delete users[path];
        for (const key of Object.keys(users)) if (key.startsWith(`${path}/`)) delete users[key];
        return Response.json({ ok: true });
      }
    }
    if (url.includes('generativelanguage.googleapis.com')) {
      const key = new Headers(init.headers).get('x-goog-api-key');
      const body = JSON.parse(init.body);
      calls.gemini.push({ key, model: body.model });
      return Response.json(onGemini(body));
    }
    throw new Error(`Unexpected fetch: ${url}`);
  };
  return {
    calls,
    users,
    env: {
      FIREBASE_PROJECT_ID: project,
      DB_URL: 'https://db.example',
      DB_SECRET: 'test-secret',
      GEMINI_KEYS: 'key-one\nkey-two',
      AI: { run: async (...args) => { calls.ai.push(args); return onAi(...args); } },
      TEMPLATE_PUBLISH_LIMIT: { limit: async () => ({ success: true }) },
      TEMPLATE_REPORT_LIMIT: { limit: async () => ({ success: true }) },
    },
  };
}

async function request(env, path, { engine, server = '2', email, sub, lang = 'en', method = 'POST', body } = {}) {
  const headers = {
      authorization: `Bearer ${token(email, sub)}`,
      'content-type': path === '/api/transcribe' ? 'application/octet-stream' : 'application/json',
      ...(engine ? { 'x-engine': engine } : {}),
      ...(server ? { 'x-server': server } : {}),
      'x-lang': lang,
  };
  const init = { method, headers };
  if (method !== 'GET') init.body = body || new Uint8Array([1, 2, 3]);
  return worker.fetch(new Request(`https://caption.example${path}`, init), env);
}

test('selected Gemini server exclusively uses its configured API key', async () => {
  const { env, calls } = makeEnv((body) => ({
    steps: [{ type: 'model_output', content: body.model.includes('transcribe')
      ? [{ text: '', annotations: [{ type: 'word_info', text: 'hello', start_offset: '0', end_offset: '0.5' }] }]
      : [{ text: '["hello"]' }] }],
  }));
  const response = await request(env, '/api/transcribe', { engine: 'gemini' });
  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.server, 2);
  assert.equal(data.engine, 'Gemini');
  assert.deepEqual(calls.gemini.map((call) => call.key), ['key-two', 'key-two']);
  assert.ok(data.log.some((line) => line.includes('Gemini Server 2')));
});

test('unconfigured Gemini server is rejected without charging a credit', async () => {
  const { env, calls, users } = makeEnv(() => ({ steps: [] }));
  const response = await request(env, '/api/transcribe', { engine: 'gemini', server: '3' });

  assert.equal(response.status, 400);
  assert.equal(calls.gemini.length, 0);
  assert.equal(users['users/user-1'].credits, 20);
});

test('selected Worker server is echoed and used without invoking Gemini', async () => {
  const { env, calls } = makeEnv(() => ({ steps: [] }), async () => ({
    segments: [{ words: [{ word: 'hello', start: 0, end: 0.5 }] }],
  }));
  const response = await request(env, '/api/transcribe', { engine: 'worker' });
  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.server, 2);
  assert.equal(data.engine, 'Worker AI');
  assert.equal(calls.gemini.length, 0);
  assert.ok(calls.ai.some(([model]) => model.includes('whisper-large-v3-turbo')));
});

test('account endpoint creates a new-user notification marker and returns credits', async () => {
  const { env, users } = makeEnv(() => ({ steps: [] }));
  const response = await request(env, '/api/account', { method: 'GET', body: undefined });
  const data = await response.json();

  assert.equal(response.status, 200);
  assert.equal(data.credits, 20);
  assert.equal(users['users/user-1'].newUser, true);
  assert.ok(users['users/user-1'].createdAt);
});

test('font upload signatures are scoped to private user storage unless admin shares them', async () => {
  const { env } = makeEnv(() => ({ steps: [] }));
  Object.assign(env, { CL_CLOUD: 'test-cloud', CL_KEY: 'test-key', CL_SECRET: 'test-secret' });
  const body = JSON.stringify({ op: 'sign', id: 'a'.repeat(32), name: 'Bangla.ttf', bytes: 1024, shared: true });

  const userResponse = await request(env, '/api/fonts', { body });
  const userData = await userResponse.json();
  assert.equal(userResponse.status, 200);
  assert.equal(userData.shared, false);
  assert.equal(userData.owner, 'user-1');

  const adminResponse = await request(env, '/api/fonts', {
    body, email: 'csm.mohasin@gmail.com', sub: 'admin-user',
  });
  const adminData = await adminResponse.json();
  assert.equal(adminResponse.status, 200);
  assert.equal(adminData.shared, true);
  assert.equal(adminData.owner, 'public');
});

test('Worker caption polish fixes punctuation without changing word timing', async () => {
  const { env, users } = makeEnv(() => ({ steps: [] }), async (model) => model.includes('whisper')
    ? { segments: [{ words: [{ word: 'হ্যালো', start: 0.1, end: 0.6 }] }] }
    : { response: '["হ্যালো।"]' });
  const response = await request(env, '/api/transcribe', { engine: 'worker', lang: 'bn' });
  const data = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(data.words, [{ w: 'হ্যালো।', s: 0.1, e: 0.6 }]);
  assert.ok(data.log.some((line) => line.includes('timing অপরিবর্তিত')));
  assert.equal(users['users/user-1'].credits, 19);
});

const customTemplate = {
  name: 'My Reel', description: 'Bold captions', category: 'short',
  style: { template: 'hormozi', font: 'CsmAnek', color: '#ffffff', highlight: '#ffee00', anim: 'pop', size: 10, x: 0.5, y: 0.75, per: 3, letter: 0, word: 0.3, lineGap: 1.4, stroke: 0.2, strokeColor: '#000000', shadow: null, shadowColor: '' },
  edit: { ratio: '9:16', intro: 'zoom', outro: 'black' },
};

test('custom templates sync privately and publish immediately to the community gallery', async () => {
  const { env } = makeEnv(() => ({ steps: [] }));
  const id = 'a'.repeat(32);
  const privateResponse = await request(env, '/api/templates', { body: JSON.stringify({ op: 'save', id, template: customTemplate }) });
  assert.equal(privateResponse.status, 200);
  const privateList = await request(env, '/api/templates', { method: 'GET', body: undefined });
  assert.equal((await privateList.json()).mine[0].name, 'My Reel');
  assert.equal((await (await request(env, '/api/templates', { method: 'GET', body: undefined })).json()).community.length, 0);

  const publicResponse = await request(env, '/api/templates', { body: JSON.stringify({ op: 'save', id, template: customTemplate, publish: true }) });
  assert.equal(publicResponse.status, 200);
  const publicList = await request(env, '/api/templates', { method: 'GET', body: undefined });
  const sharedTemplate = (await publicList.json()).community[0];
  assert.equal(sharedTemplate.name, 'My Reel');
  assert.equal(Object.hasOwn(sharedTemplate, 'owner'), false);
});

test('community report hides a template after five unique accounts report it', async () => {
  const { env } = makeEnv(() => ({ steps: [] }));
  const id = 'b'.repeat(32);
  await request(env, '/api/templates', { body: JSON.stringify({ op: 'save', id, template: customTemplate, publish: true }) });
  for (let i = 0; i < 5; i++) {
    const response = await request(env, '/api/templates', {
      body: JSON.stringify({ op: 'report', id }), email: `reporter${i}@example.com`, sub: `reporter-${i}`,
    });
    assert.equal(response.status, 200);
    if (i === 4) assert.equal((await response.json()).hidden, true);
  }
  const list = await request(env, '/api/templates', { method: 'GET', body: undefined });
  assert.equal((await list.json()).community.length, 0);
});

test('publishing enforces rate limits and prevents overwriting another user template', async () => {
  const { env } = makeEnv(() => ({ steps: [] }));
  env.TEMPLATE_PUBLISH_LIMIT = { limit: async () => ({ success: false }) };
  const limited = await request(env, '/api/templates', { body: JSON.stringify({ op: 'save', id: 'c'.repeat(32), template: customTemplate, publish: true }) });
  assert.equal(limited.status, 429);

  env.TEMPLATE_PUBLISH_LIMIT = { limit: async () => ({ success: true }) };
  await request(env, '/api/templates', { body: JSON.stringify({ op: 'save', id: 'd'.repeat(32), template: customTemplate, publish: true }) });
  const collision = await request(env, '/api/templates', {
    body: JSON.stringify({ op: 'save', id: 'd'.repeat(32), template: customTemplate, publish: true }),
    email: 'other@example.com', sub: 'other-user',
  });
  assert.equal(collision.status, 409);
});

test('template validation rejects unsafe colors and publishing private fonts', async () => {
  const { env, users } = makeEnv(() => ({ steps: [] }));
  const invalidColor = {
    ...customTemplate, style: { ...customTemplate.style, color: 'url(javascript:alert(1))' },
  };
  const invalid = await request(env, '/api/templates', {
    body: JSON.stringify({ op: 'save', id: 'e'.repeat(32), template: invalidColor }),
  });
  assert.equal(invalid.status, 400);

  const fontId = 'f'.repeat(32);
  users[`fonts/users/user-1/${fontId}`] = { family: `CsmUploaded${fontId}` };
  const privateFont = {
    ...customTemplate, style: { ...customTemplate.style, font: `CsmUploaded${fontId}` },
  };
  const unpublished = await request(env, '/api/templates', {
    body: JSON.stringify({ op: 'save', id: '9'.repeat(32), template: privateFont, publish: true }),
  });
  assert.equal(unpublished.status, 400);
});

test('design endpoint returns the JSON object from the AI reply', async () => {
  const { env } = makeEnv(() => ({ steps: [] }));
  env.AI = { run: async () => ({ response: '```json\n{"mode":"auto","slots":[{}]}\n```' }) };
  const res = await request(env, '/api/design', { body: JSON.stringify({ prompt: 'neon' }) });
  assert.equal(res.status, 200);
  assert.equal(JSON.parse((await res.json()).json).mode, 'auto');
});
