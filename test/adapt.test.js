import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

process.env.NODE_ENV = 'test';
process.env.SUPABASE_URL = 'https://example.supabase.co';
process.env.SUPABASE_PUBLISHABLE_KEY = 'test-public-key';
process.env.OPENROUTER_API_KEY = 'secret-test-key';
let mode = 'ok';
let openrouterCalls = 0;
let lastPrompt;
globalThis.fetch = async (input, options = {}) => {
  const url = String(input);
  if (url.includes('/auth/v1/user')) {
    const token = new Headers(options.headers).get('authorization');
    const valid = token?.startsWith('Bearer valid');
    return Response.json(valid ? { id: token, aud: 'authenticated' } : { message: 'invalid' }, { status: valid ? 200 : 401 });
  }
  if (url.includes('themealdb.com')) return Response.json({ meals: mode === 'missing' ? null : [{ strMeal: 'Soup', strIngredient1: 'Tomato', strMeasure1: '1', strInstructions: 'Cook' }] });
  if (url.includes('openrouter.ai')) {
    openrouterCalls++;
    assert.equal(new Headers(options.headers).get('authorization'), 'Bearer secret-test-key');
    const request = JSON.parse(options.body);
    lastPrompt = JSON.parse(request.messages[1].content);
    assert.match(request.messages[0].content, /entire answer in clear.*English/);
    assert.match(request.messages[0].content, /Do not invent/);
    assert.match(request.messages[0].content, /time constraints, number of servings, and taste preferences/);
    assert.equal(request.temperature, 0.3);
    if (mode === 'failure') throw new Error('secret-test-key');
    return Response.json({ choices: [{ message: { content: 'Pakeiskite svogūnus porais.' } }] });
  }
  throw new Error('Unexpected request');
};
const { handler } = await import('../server.js');
const server = http.createServer(handler);
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
function send(payload, token = 'valid', raw = false) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host:'127.0.0.1', port:server.address().port, path:'/api/adapt', method:'POST', headers:{ 'Content-Type':'application/json', ...(token ? {Authorization:`Bearer ${token}`} : {}) } }, res => {
      let data = ''; res.on('data', chunk => data += chunk); res.on('end', () => resolve({ status:res.statusCode, data:JSON.parse(data) }));
    });
    req.on('error', reject); req.end(raw ? payload : JSON.stringify(payload));
  });
}
test('Pritaikymo užklausa, patikros ir klaidos', async () => {
  try {
    assert.equal((await send({mealId:'1',request:'Pakeisk'}, '')).status, 401);
    assert.equal((await send({mealId:'1',request:'Pakeisk'}, 'expired')).status, 401);
    assert.equal((await send('invalid', 'valid', true)).status, 400);
    assert.equal((await send({mealId:'1',request:' '})).status, 400);
    assert.equal((await send({mealId:'1',request:'a'.repeat(1001)})).status, 400);
    mode = 'missing'; assert.equal((await send({mealId:'1',request:'Pakeisk'})).status, 404);
    mode = 'failure'; const failure = await send({mealId:'1',request:'Pakeisk'}, 'valid-failure'); assert.equal(failure.status, 502); assert.ok(!JSON.stringify(failure).includes('secret-test-key'));
    mode = 'ok'; const success = await send({mealId:'1',request:'Pakeisk',time:'30',servings:'4',goal:'cheaper'}, 'valid-success'); assert.equal(success.status, 200); assert.equal(success.data.answer, 'Pakeiskite svogūnus porais.');
    assert.deepEqual({ timeMinutes:lastPrompt.timeMinutes, servings:lastPrompt.servings, goal:lastPrompt.goal }, {timeMinutes:30, servings:4, goal:'cheaper'});
    assert.equal((await send({mealId:'1',request:'Pakeisk',time:'99'}, 'valid-invalid')).status, 400);
    assert.equal(openrouterCalls, 2);
    await send({mealId:'1',request:'Pakeisk'});
    assert.equal((await send({mealId:'1',request:'Pakeisk'})).status, 429);
  } finally { await new Promise(resolve => server.close(resolve)); }
});
