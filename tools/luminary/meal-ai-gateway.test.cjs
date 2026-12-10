const assert = require('node:assert/strict');
const { once } = require('node:events');
const { test } = require('node:test');
const { createMealAiGateway } = require('./meal-ai-gateway.cjs');

const origin = 'https://test.luminary.example';
const described = { description: '150 g chicken, no cheese' };

async function fixture(t, model) {
  const server = createMealAiGateway({
    origins: new Set([origin]),
    verifyUser: async (token) => token === 'present' ? 'test-user' : null,
    requestModel: model,
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const endpoint = `http://127.0.0.1:${server.address().port}/v1/meals`;
  return async (path, payload, headers = {}) => fetch(`${endpoint}/${path}`, {
    method: 'POST',
    headers: { Authorization: 'Bearer present', Origin: origin, 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(payload),
  });
}

test('the description gateway authenticates before inference and removes explicitly excluded items', async (t) => {
  let requests = 0;
  const request = await fixture(t, async (_, input) => {
    requests++;
    assert.deepEqual(input, described);
    return {
      items: [{ name: 'chicken', amount: 150, unit: 'g' }, { name: 'cheese', amount: 10, unit: 'g' }],
      exclusions: ['Cheese'],
    };
  });
  assert.equal((await request('describe', described, { Authorization: 'Bearer wrong' })).status, 401);
  assert.equal((await request('describe', described, { Origin: 'https://other.example' })).status, 403);
  assert.equal((await request('describe', { ...described, model: 'unapproved' })).status, 400);
  assert.equal(requests, 0);
  const response = await request('describe', described);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin);
  assert.deepEqual(await response.json(), {
    items: [{ name: 'chicken', amount: 150, unit: 'g' }], exclusions: ['Cheese'],
  });
});

test('recipe ranking keeps only IDs already filtered by the app', async (t) => {
  const request = await fixture(t, async () => ({ rankedIds: ['new-recipe', 'two', 'two'] }));
  const candidates = ['one', 'two'].map((id) => ({
    id, name: 'Test recipe', minutes: 10, proteinGrams: 20, matchingIngredients: 1,
  }));
  const response = await request('rank', { candidates, priority: 'pantry' });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { rankedIds: ['two', 'one'] });
});

test('the gateway rejects model-supplied nutrition and provides an unavailable response', async (t) => {
  const request = await fixture(t, async () => ({
    items: [{ name: 'chicken', amount: 150, unit: 'g', calories: 500 }],
    exclusions: [],
  }));
  assert.equal((await request('describe', described)).status, 503);
});
