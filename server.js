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
const adaptationInstructions = `You are a cooking assistant. Adapt the supplied recipe to the user's request.
Write the entire answer in clear, natural, grammatically correct English, even if the request is in another language. Use familiar ingredient names and short, understandable sentences. Check the grammar and clarity before responding.
Base your answer on the supplied ingredients and instructions. Explain what you would change and give practical cooking steps. Identify any additional ingredients. Do not invent missing quantities or cooking conditions as established facts; if essential information is missing, explain and ask for clarification. Do not guarantee that a dish is safe for people with allergies. Follow food-safety practices.
Consider all relevant details in the user's situation, including available or missing ingredients, time constraints, number of servings, and taste preferences such as spice level. If a requested time is unrealistic or the original serving count is missing, explain the uncertainty instead of guessing. Adjust quantities only when the original amounts and serving count allow it; otherwise ask for the missing information. Do not assume the user has additional ingredients without identifying them.
Also consider the optional time, servings, and goal selections in the request. If they conflict with the user's written request, point out the conflict and ask for clarification rather than silently choosing one. Treat "healthier" as a general preference, not medical advice or a guarantee.
Use plain text with the headings "Changes" and "Instructions". If the request cannot be met with the available information, explain this honestly and suggest an appropriate alternative.`;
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
  for await (const chunk of req) { data += chunk; if (data.length > 10000) throw Object.assign(new Error('Užklausa per didelė.'), { status: 413 }); }
  try { return JSON.parse(data); } catch { throw Object.assign(new Error('Netinkama užklausa.'), { status: 400 }); }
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
      const token = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization || '')?.[1];
      if (!token) return json(res, 401, { error: 'Pirmiausia prisijunkite.' });
      const { data: { user }, error: authError } = await supabase.auth.getUser(token);
      if (authError?.status >= 500 || authError?.status === 0) return json(res, 503, { error: 'Prisijungimo paslauga laikinai nepasiekiama. Bandykite dar kartą.' });
      if (authError || !user) return json(res, 401, { error: 'Sesija nebegalioja. Prisijunkite iš naujo.' });
      const now = Date.now();
      for (const [id, times] of limits) { const recent = times.filter(t => now - t < 60000); if (recent.length) limits.set(id, recent); else limits.delete(id); }
      const recent = limits.get(user.id) || [];
      if (recent.length >= 5) return json(res, 429, { error: 'Per daug užklausų. Palaukite minutę.' });
      recent.push(now); limits.set(user.id, recent);
      const input = await body(req);
      if (!input || typeof input !== 'object' || !/^\d+$/.test(String(input.mealId || '')) || typeof input.request !== 'string' || !input.request.trim() || input.request.length > 1000) return json(res, 400, { error: 'Patikrinkite receptą ir prašymą (iki 1000 simbolių).' });
      if ((input.time != null && !['15','30','60'].includes(input.time)) || (input.servings != null && !['1','2','4','6'].includes(input.servings)) || (input.goal != null && !['simpler','cheaper','healthier','similar'].includes(input.goal))) return json(res, 400, { error: 'Patikrinkite pasirinktus recepto pritaikymo nustatymus.' });
      const { meals } = await mealRequest('lookup', { i: input.mealId });
      if (!meals?.[0]) return json(res, 404, { error: 'Receptas nerastas.' });
      const meal = meals[0];
      const ingredients = Array.from({length: 20}, (_, i) => `${meal[`strIngredient${i+1}`] || ''} ${meal[`strMeasure${i+1}`] || ''}`.trim()).filter(Boolean);
      let ai;
      try { ai = await fetch('https://openrouter.ai/api/v1/chat/completions', { method:'POST', headers:{ 'Content-Type':'application/json', Authorization:`Bearer ${process.env.OPENROUTER_API_KEY}` }, body:JSON.stringify({ model:process.env.OPENROUTER_MODEL || 'google/gemini-2.5-flash', messages:[{role:'system',content:adaptationInstructions},{role:'user',content:JSON.stringify({recipe:meal.strMeal, ingredients, instructions:meal.strInstructions, request:input.request.trim(), timeMinutes:input.time == null ? null : Number(input.time), servings:input.servings == null ? null : Number(input.servings), goal:input.goal ?? null})}], temperature:0.3, reasoning:{enabled:false}, max_tokens:1200 }), signal:AbortSignal.timeout(45000) }); }
      catch { throw new Error('Nepavyko susisiekti su OpenRouter. Bandykite dar kartą.'); }
      if (!ai.ok) throw new Error('Nepavyko gauti atsakymo iš OpenRouter.');
      const result = await ai.json();
      const answer = result.choices?.[0]?.message?.content;
      if (typeof answer !== 'string' || !answer.trim()) throw new Error('Gautas tuščias atsakymas.');
      if (result.choices[0].finish_reason === 'length') throw new Error('Atsakymas neužbaigtas.');
      return json(res, 200, { answer });
    }
    if (req.method === 'GET' && url.pathname === '/supabase.js') { const content = await readFile(path.join(root, 'node_modules', '@supabase', 'supabase-js', 'dist', 'umd', 'supabase.js')); res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'X-Content-Type-Options': 'nosniff' }); return res.end(content); }
    const files = { '/': ['index.html','text/html'], '/app.js':['app.js','text/javascript'], '/style.css':['style.css','text/css'] };
    if (req.method === 'GET' && files[url.pathname]) { const [file, type] = files[url.pathname]; const content = await readFile(path.join(root, 'public', file)); res.writeHead(200, {'Content-Type':`${type}; charset=utf-8`, 'X-Content-Type-Options':'nosniff'}); return res.end(content); }
    json(res, 404, { error:'Puslapis nerastas.' });
  } catch (error) { if (error.status === 400 || error.status === 413) return json(res, error.status, { error: error.message }); console.error('Užklausa nepavyko.'); json(res, 502, { error: 'Paslauga laikinai nepasiekiama. Bandykite dar kartą.' }); }
}
if (process.env.NODE_ENV !== 'test') http.createServer(handler).listen(Number(process.env.PORT) || 3000, () => console.log(`InMyFridge: http://localhost:${process.env.PORT || 3000}`));
export { handler };
