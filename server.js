import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const root = path.dirname(fileURLToPath(import.meta.url));
try {
  const env = await readFile(path.join(root, '.env'), 'utf8');
  for (const line of env.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (match && process.env[match[1]] === undefined) process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
  }
} catch (error) { if (error.code !== 'ENOENT') throw error; }
const config = { url: process.env.SUPABASE_URL || '', key: process.env.SUPABASE_PUBLISHABLE_KEY || '' };
const supabase = config.url && config.key ? createClient(config.url, config.key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
const limits = new Map();
const json = (res, status, data) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(JSON.stringify(data)); };
async function mealRequest(endpoint, params) {
  const key = process.env.THEMEALDB_API_KEY || '1';
  const url = new URL(`https://www.themealdb.com/api/json/v1/${encodeURIComponent(key)}/${endpoint}.php`);
  for (const [k,v] of Object.entries(params)) url.searchParams.set(k,v);
  let response;
  try { response = await fetch(url, { signal: AbortSignal.timeout(12000) }); }
  catch { throw new Error('TheMealDB nepasiekiama.'); }
  if (!response.ok) throw new Error('TheMealDB nepasiekiama.');
  return response.json();
}
async function body(req) {
  let data = '';
  for await (const chunk of req) { data += chunk; if (data.length > 10000) throw new Error('Užklausa per didelė.'); }
  try { return JSON.parse(data); } catch { throw new Error('Netinkama užklausa.'); }
}
async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (req.method === 'GET' && url.pathname === '/api/config') return json(res, 200, config);
    if (req.method === 'GET' && url.pathname === '/api/search') {
      const q = (url.searchParams.get('q') || '').trim();
      const type = url.searchParams.get('type') || 'name';
      if (!q || q.length > 100) return json(res, 400, { error: 'Įveskite paieškos žodį (iki 100 simbolių).' });
      if (!['name', 'ingredient'].includes(type)) return json(res, 400, { error: 'Pasirinkite tinkamą paieškos būdą.' });
      return json(res, 200, type === 'ingredient' ? await mealRequest('filter', { i: q.replace(/\s+/g, '_') }) : await mealRequest('search', { s: q }));
    }
    if (req.method === 'GET' && /^\/api\/meals\/\d+$/.test(url.pathname)) return json(res, 200, await mealRequest('lookup', { i: url.pathname.split('/').pop() }));
    if (req.method === 'POST' && url.pathname === '/api/adapt') {
      if (!config.url || !config.key || !process.env.OPENROUTER_API_KEY) return json(res, 503, { error: 'Pritaikymo paslauga dar nesukonfigūruota.' });
      const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
      if (!token) return json(res, 401, { error: 'Pirmiausia prisijunkite.' });
      const { data: { user }, error: authError } = await supabase.auth.getUser(token);
      if (authError || !user) return json(res, 401, { error: 'Sesija nebegalioja. Prisijunkite iš naujo.' });
      const now = Date.now();
      for (const [id, times] of limits) { const recent = times.filter(t => now - t < 60000); if (recent.length) limits.set(id, recent); else limits.delete(id); }
      const recent = limits.get(user.id) || [];
      if (recent.length >= 5) return json(res, 429, { error: 'Per daug užklausų. Palaukite minutę.' });
      recent.push(now); limits.set(user.id, recent);
      const input = await body(req);
      if (!/^\d+$/.test(String(input.mealId || '')) || typeof input.request !== 'string' || !input.request.trim() || input.request.length > 1000) return json(res, 400, { error: 'Patikrinkite receptą ir prašymą (iki 1000 simbolių).' });
      const { meals } = await mealRequest('lookup', { i: input.mealId });
      if (!meals?.[0]) return json(res, 404, { error: 'Receptas nerastas.' });
      const meal = meals[0];
      const ingredients = Array.from({length: 20}, (_, i) => `${meal[`strIngredient${i+1}`] || ''} ${meal[`strMeasure${i+1}`] || ''}`.trim()).filter(Boolean);
      const ai = await fetch('https://openrouter.ai/api/v1/chat/completions', { method:'POST', headers:{ 'Content-Type':'application/json', Authorization:`Bearer ${process.env.OPENROUTER_API_KEY}` }, body:JSON.stringify({ model:process.env.OPENROUTER_MODEL || 'google/gemini-2.5-flash', messages:[{role:'system',content:'Atsakyk lietuviškai. Pasiūlyk praktišką recepto pritaikymą, nurodyk ingredientus ir veiksmus. Nepateik sveikatai pavojingų maisto saugos rekomendacijų.'},{role:'user',content:JSON.stringify({recipe:meal.strMeal, ingredients, instructions:meal.strInstructions, request:input.request.trim()})}], max_tokens:1200 }), signal:AbortSignal.timeout(45000) });
      if (!ai.ok) throw new Error('Nepavyko gauti atsakymo iš OpenRouter.');
      const result = await ai.json();
      const answer = result.choices?.[0]?.message?.content;
      if (typeof answer !== 'string' || !answer.trim()) throw new Error('Gautas tuščias atsakymas.');
      return json(res, 200, { answer });
    }
    if (req.method === 'GET' && url.pathname === '/supabase.js') { const content = await readFile(path.join(root, 'node_modules', '@supabase', 'supabase-js', 'dist', 'umd', 'supabase.js')); res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'X-Content-Type-Options': 'nosniff' }); return res.end(content); }
    const files = { '/': ['index.html','text/html'], '/app.js':['app.js','text/javascript'], '/style.css':['style.css','text/css'] };
    if (req.method === 'GET' && files[url.pathname]) { const [file, type] = files[url.pathname]; const content = await readFile(path.join(root, 'public', file)); res.writeHead(200, {'Content-Type':`${type}; charset=utf-8`, 'X-Content-Type-Options':'nosniff'}); return res.end(content); }
    json(res, 404, { error:'Puslapis nerastas.' });
  } catch (error) { console.error(error.message); json(res, 502, { error: error.message || 'Įvyko klaida.' }); }
}
if (process.env.NODE_ENV !== 'test') http.createServer(handler).listen(Number(process.env.PORT) || 3000, () => console.log(`InMyFridge: http://localhost:${process.env.PORT || 3000}`));
export { handler };
