const $ = s => document.querySelector(s);
const state = { client: null, user: null, meal: null, saved: new Set(), searchDone: false };
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function api(url, options) { const response = await fetch(url, options); const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Įvyko klaida.'); return data; }
function card(meal) { return `<a class="card" href="#recipe/${encodeURIComponent(meal.idMeal)}"><div class="card-image"><img src="${escapeHtml(meal.strMealThumb)}" alt="" loading="lazy"><span>↗</span></div><div class="card-text"><small>${escapeHtml(meal.strCategory || 'RECEPTAS')}</small><h3>${escapeHtml(meal.strMeal)}</h3><span>Peržiūrėti receptą →</span></div></a>`; }
function show(view) { document.querySelectorAll('.view').forEach(el => { el.hidden = el.id !== view; }); window.scrollTo(0,0); }
async function loadSavedIds() { state.saved = new Set(); if (!state.user || !state.client) return; const {data,error} = await state.client.from('saved_recipes').select('meal_id'); if (error) throw error; state.saved = new Set(data.map(row => row.meal_id)); }
async function route() {
  const hash = location.hash.slice(1) || 'home';
  if (hash.startsWith('recipe/')) { show('recipe'); await renderRecipe(hash.split('/')[1]); }
  else if (hash === 'saved') { show('saved'); await renderSaved(); }
  else if (hash === 'account') { show('account'); renderAuth(); }
  else show('home');
}
async function renderRecipe(id) {
  const target = $('#recipe-content'); target.innerHTML = '<p class="status">Kraunamas receptas...</p>';
  try {
    const data = await api(`/api/meals/${encodeURIComponent(id)}`); const meal = data.meals?.[0]; if (!meal) throw new Error('Receptas nerastas.'); state.meal = meal;
    const ingredients = Array.from({length:20}, (_,i) => [meal[`strIngredient${i+1}`],meal[`strMeasure${i+1}`]]).filter(([name]) => name?.trim());
    target.innerHTML = `<div class="recipe-top"><div><span class="eyebrow">${escapeHtml(meal.strCategory || 'RECEPTAS')} · ${escapeHtml(meal.strArea || 'PASAULIO SKONIAI')}</span><h1>${escapeHtml(meal.strMeal)}<em>.</em></h1><button id="save-recipe" class="secondary">${state.saved.has(meal.idMeal) ? '♥ Išsaugotas' : '♡ Išsaugoti receptą'}</button><p id="save-status" class="status" role="status"></p></div><img class="recipe-image" src="${escapeHtml(meal.strMealThumb)}" alt="${escapeHtml(meal.strMeal)}"></div><div class="recipe-body"><div><h2>Ingredientai <span>✳</span></h2><ul class="ingredients">${ingredients.map(([n,m]) => `<li><span>${escapeHtml(n)}</span><b>${escapeHtml(m)}</b></li>`).join('')}</ul></div><div><h2>Gaminimo eiga</h2><p class="instructions">${escapeHtml(meal.strInstructions)}</p><div class="adapt"><span class="eyebrow">ŠALDYTUVO MAGIJA ✳</span><h2>Trūksta ingrediento?</h2><p>Papasakok, ką turi, o Gemini pasiūlys, kaip pritaikyti receptą.</p><form id="adapt-form"><label for="adapt-request">Tavo prašymas</label><textarea id="adapt-request" maxlength="1000" required placeholder="Pavyzdžiui: neturiu svogūnų, bet turiu morkų..."></textarea><button>Pritaikyti receptą ✨</button></form><p id="adapt-status" class="status" role="status"></p><div id="adapt-answer" class="answer" hidden></div></div></div></div>`;
    $('#save-recipe').onclick = toggleSave; $('#adapt-form').onsubmit = adapt;
  } catch (error) { target.innerHTML = `<p class="status">${escapeHtml(error.message)}</p>`; }
}
async function toggleSave() { if (!state.user) { location.hash = 'account'; return; } const button = $('#save-recipe'); button.disabled = true; try { const id = state.meal.idMeal; const result = state.saved.has(id) ? await state.client.from('saved_recipes').delete().eq('meal_id',id) : await state.client.from('saved_recipes').insert({meal_id:id}); if (result.error) throw result.error; await loadSavedIds(); button.textContent = state.saved.has(id) ? '♥ Išsaugotas' : '♡ Išsaugoti receptą'; $('#save-status').textContent = state.saved.has(id) ? 'Receptas išsaugotas.' : 'Receptas pašalintas.'; } catch (e) { $('#save-status').textContent = e.message; } finally { button.disabled = false; } }
async function adapt(event) { event.preventDefault(); const status = $('#adapt-status'), answer = $('#adapt-answer'), button = event.currentTarget.querySelector('button'); if (!state.user) { status.textContent = 'Norėdama pritaikyti receptą, pirmiausia prisijunk.'; return; } status.textContent = 'Gemini galvoja...'; answer.hidden = true; button.disabled = true; try { const {data} = await state.client.auth.getSession(); const result = await api('/api/adapt', {method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${data.session?.access_token || ''}`},body:JSON.stringify({mealId:state.meal.idMeal,request:$('#adapt-request').value})}); answer.textContent = result.answer; answer.hidden = false; status.textContent = 'Pasiūlymas – pasitikrink ingredientus ir gaminimo eigą.'; } catch(e) { status.textContent = e.message; } finally {button.disabled = false;} }
async function renderSaved() { const target = $('#saved-list'), status = $('#saved-status'); target.innerHTML = ''; if (!state.user) { status.textContent = 'Prisijunk, kad galėtum matyti savo išsaugotus receptus.'; return; } status.textContent = 'Kraunami receptai...'; try { await loadSavedIds(); if (!state.saved.size) { status.textContent = 'Dar neturi išsaugotų receptų. Atrask ką nors skanaus!'; return; } const results = await Promise.all([...state.saved].map(async id => { try { const d = await api(`/api/meals/${encodeURIComponent(id)}`); return d.meals?.[0] || null; } catch { return null; } })); target.innerHTML = results.filter(Boolean).map(card).join(''); const missing = results.filter(x => !x).length; status.textContent = missing ? `${missing} receptų šiuo metu nepavyko gauti.` : ''; } catch(e) {status.textContent = e.message;} }
function renderAuth() { $('#signed-in').hidden = !state.user; $('#auth-form').hidden = !!state.user; $('#user-email').textContent = state.user ? `Prisijungta: ${state.user.email}` : ''; $('#account-link').textContent = state.user ? 'Mano paskyra' : 'Prisijungti'; }
async function authenticate(signup) { const status = $('#auth-status'); if (!state.client) { status.textContent = 'Supabase dar nesukonfigūruota. Žr. README.md.'; return; } status.textContent = 'Palauk...'; const credentials = {email:$('#email').value, password:$('#password').value}; if (!credentials.email || credentials.password.length < 6) { status.textContent = 'Įvesk el. paštą ir bent 6 simbolių slaptažodį.'; return; } try { const result = signup ? await state.client.auth.signUp(credentials) : await state.client.auth.signInWithPassword(credentials); if (result.error) throw result.error; status.textContent = signup && !result.data.session ? 'Patikrink el. paštą ir patvirtink paskyrą.' : 'Sėkmingai prisijungta!'; } catch(e) { status.textContent = e.message; } }
let searchVersion = 0;
$('#search-form').onsubmit = async event => {
  event.preventDefault();
  const version = ++searchVersion, status = $('#search-status'), results = $('#results');
  const query = $('#query').value.trim();
  const type = document.querySelector('input[name="search-type"]:checked').value;
  results.innerHTML = '';
  if (!query) { status.textContent = 'Įvesk ingredientą arba patiekalo pavadinimą.'; $('#query').focus(); return; }
  status.textContent = 'Ieškome receptų...';
  try {
    const data = await api(`/api/search?q=${encodeURIComponent(query)}&type=${encodeURIComponent(type)}`);
    if (version !== searchVersion) return;
    if (data.meals !== null && !Array.isArray(data.meals)) throw new Error('Netikėtas atsakymas.');
    const meals = data.meals || [];
    status.textContent = meals.length ? `Rasta receptų: ${meals.length}` : 'Receptų nerasta. Pabandyk kitą anglišką žodį.';
    results.innerHTML = meals.map(card).join('');
  } catch (e) {
    if (version === searchVersion) status.textContent = 'Nepavyko gauti receptų. Patikrink interneto ryšį ir bandyk dar kartą.';
  }
};
$('#auth-form').onsubmit = event => {event.preventDefault(); authenticate(false);}; $('#signup').onclick = () => authenticate(true); $('#signout').onclick = async () => { const {error} = await state.client.auth.signOut(); $('#auth-status').textContent = error ? error.message : 'Atsijungei.'; }; window.addEventListener('hashchange', route);
try { const config = await api('/api/config'); if (config.url && config.key && window.supabase) { state.client = window.supabase.createClient(config.url,config.key); const {data} = await state.client.auth.getSession(); state.user = data.session?.user || null; state.client.auth.onAuthStateChange((_event, session) => { state.user = session?.user || null; state.saved.clear(); renderAuth(); setTimeout(async () => { try { await loadSavedIds(); await route(); } catch(e) { console.error(e); } }, 0); }); await loadSavedIds(); } } catch(e) { console.error(e); } renderAuth(); route();
