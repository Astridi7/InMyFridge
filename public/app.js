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
    target.innerHTML = `<div class="recipe-top"><div><span class="eyebrow">${escapeHtml(meal.strCategory || 'RECEPTAS')} · ${escapeHtml(meal.strArea || 'PASAULIO SKONIAI')}</span><h1>${escapeHtml(meal.strMeal)}<em>.</em></h1><button id="save-recipe" class="secondary">${state.saved.has(meal.idMeal) ? '♥ Išsaugotas' : '❤️ Išsaugoti'}</button><p id="save-status" class="status" role="status"></p></div><img class="recipe-image" src="${escapeHtml(meal.strMealThumb)}" alt="${escapeHtml(meal.strMeal)}"></div><div class="recipe-body"><div><h2>Ingredientai <span>✳</span></h2><ul class="ingredients">${ingredients.map(([n,m]) => `<li><span>${escapeHtml(n)}</span><b>${escapeHtml(m)}</b></li>`).join('')}</ul></div><div><h2>Gaminimo eiga</h2><p class="instructions">${escapeHtml(meal.strInstructions)}</p><div class="adapt"><span class="eyebrow">ŠALDYTUVO MAGIJA ✳</span><h2>Trūksta ingrediento?</h2><p>Papasakok, ką turi, o Gemini pasiūlys, kaip pritaikyti receptą.</p><form id="adapt-form"><label for="adapt-request">Tavo prašymas</label><textarea id="adapt-request" maxlength="1000" required placeholder="Pavyzdžiui: neturiu svogūnų, bet turiu morkų..."></textarea><button>Pritaikyti receptą ✨</button></form><p id="adapt-status" class="status" role="status"></p><div id="adapt-answer" class="answer" hidden></div></div></div></div>`;
    $('#save-recipe').onclick = toggleSave; $('#adapt-form').onsubmit = adapt;
  } catch (error) { target.innerHTML = `<p class="status">${escapeHtml(error.message)}</p>`; }
}
async function toggleSave() { if (!state.user) { location.hash = 'account'; return; } const button = $('#save-recipe'); button.disabled = true; try { const id = state.meal.idMeal; const result = state.saved.has(id) ? await state.client.from('saved_recipes').delete().eq('meal_id',id) : await state.client.from('saved_recipes').insert({meal_id:id, title:state.meal.strMeal, image_url:state.meal.strMealThumb, user_id:state.user.id}); if (result.error) throw result.error; await loadSavedIds(); button.textContent = state.saved.has(id) ? '♥ Išsaugotas' : '❤️ Išsaugoti'; $('#save-status').textContent = state.saved.has(id) ? 'Receptas išsaugotas.' : 'Receptas pašalintas.'; } catch (e) { $('#save-status').textContent = e.message; } finally { button.disabled = false; } }
async function adapt(event) { event.preventDefault(); const status = $('#adapt-status'), answer = $('#adapt-answer'), button = event.currentTarget.querySelector('button'); if (!state.user) { status.textContent = 'Norėdama pritaikyti receptą, pirmiausia prisijunk.'; return; } status.textContent = 'Gemini galvoja...'; answer.hidden = true; button.disabled = true; try { const {data} = await state.client.auth.getSession(); const result = await api('/api/adapt', {method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${data.session?.access_token || ''}`},body:JSON.stringify({mealId:state.meal.idMeal,request:$('#adapt-request').value})}); answer.textContent = result.answer; answer.hidden = false; status.textContent = 'Pasiūlymas – pasitikrink ingredientus ir gaminimo eigą.'; } catch(e) { status.textContent = e.message; } finally {button.disabled = false;} }
const categories = ['Pusryčiai', 'Pietūs', 'Vakarienė', 'Greita', 'Užtrunka', 'Šventėms'];
async function renderSaved() {
  const target = $('#saved-list'), status = $('#saved-status');
  target.innerHTML = '';
  $('#saved-filters').hidden = true;
  if (!state.user) { status.textContent = 'Prisijunk, kad galėtum matyti savo išsaugotus receptus.'; return; }
  const userId = state.user.id;
  status.textContent = 'Kraunami receptai...';
  try {
    const { data: rows, error } = await state.client.from('saved_recipes').select('meal_id,title,image_url,category,note').eq('user_id', state.user.id).order('created_at', { ascending: false });
    if (state.user?.id !== userId) return;
    if (error) throw error;
    state.saved = new Set(rows.map(row => row.meal_id));
    if (!rows.length) { status.textContent = 'Dar neturi išsaugotų receptų. Atrask ką nors skanaus!'; return; }
    const meals = await Promise.all(rows.map(async row => {
      if (row.title && row.image_url) return { idMeal: row.meal_id, strMeal: row.title, strMealThumb: row.image_url };
      try { return (await api(`/api/meals/${encodeURIComponent(row.meal_id)}`)).meals?.[0] || null; } catch { return null; }
    }));
    if (state.user?.id !== userId) return;
    target.innerHTML = rows.map((row, i) => {
      const meal = meals[i];
      const content = meal ? card(meal) : `<div class="card unavailable">Receptas ${escapeHtml(row.meal_id)} šiuo metu nepasiekiamas.</div>`;
      const options = categories.map(category => `<option value="${escapeHtml(category)}"${row.category === category ? ' selected' : ''}>${escapeHtml(category)}</option>`).join('');
      return `<div class="saved-item" data-category="${escapeHtml(row.category || "")}">${content}<div class="category-control"><label for="category-${i}">Kategorija</label><select id="category-${i}" data-meal-id="${escapeHtml(row.meal_id)}" data-previous="${escapeHtml(row.category || '')}"><option value="">Be kategorijos</option>${options}</select><p class="category-status status" role="status"></p><form class="note-form" data-meal-id="${escapeHtml(row.meal_id)}"><label for="note-${i}">Asmeninė pastaba</label><textarea id="note-${i}" maxlength="1000" placeholder="Pavyzdžiui: kitą kartą įdėti mažiau druskos">${escapeHtml(row.note || "")}</textarea><button type="submit" class="secondary">Išsaugoti pastabą</button><p class="note-status status" role="status"></p></form><button type="button" class="secondary remove-saved" data-meal-id="${escapeHtml(row.meal_id)}">Pašalinti receptą</button><p class="remove-status status" role="status"></p></div></div>`;
    }).join('');
    $('#saved-filters').hidden = false;
    filterSaved();
    target.querySelectorAll('.remove-saved').forEach(button => button.addEventListener('click', removeSaved));
    target.querySelectorAll('select').forEach(select => select.addEventListener('change', updateCategory));
    target.querySelectorAll('.note-form').forEach(form => form.addEventListener('submit', saveNote));
  } catch (error) { status.textContent = 'Nepavyko įkelti išsaugotų receptų. Patikrink ryšį ir duomenų bazės nustatymus.'; }
}
function filterSaved() {
  const filter = $('#saved-filter').value;
  const items = [...$('#saved-list').querySelectorAll('.saved-item')];
  let visible = 0;
  items.forEach(item => { const match = filter === 'all' || (filter === 'uncategorized' ? !item.dataset.category : item.dataset.category === filter); item.hidden = !match; if (match) visible++; });
  $('#saved-status').textContent = items.length && !visible ? 'Šioje kategorijoje receptų nerasta.' : '';
}
$('#saved-filter').addEventListener('change', filterSaved);
async function removeSaved(event) {
  const button = event.currentTarget, item = button.closest('.saved-item'), status = item.querySelector('.remove-status');
  button.disabled = true; status.textContent = 'Šalinama...';
  try {
    const { data, error } = await state.client.from('saved_recipes').delete().eq('meal_id', button.dataset.mealId).eq('user_id', state.user.id).select('meal_id');
    if (error || data.length !== 1) throw error || new Error('Įrašas nepašalintas.');
    state.saved.delete(button.dataset.mealId); item.remove();
    if (!$('#saved-list').children.length) { $('#saved-filters').hidden = true; $('#saved-status').textContent = 'Dar neturi išsaugotų receptų. Atrask ką nors skanaus!'; }
    else filterSaved();
  } catch (error) { status.textContent = 'Nepavyko pašalinti recepto. Bandyk dar kartą.'; button.disabled = false; }
}
async function updateCategory(event) {
  const select = event.currentTarget, status = select.parentElement.querySelector('.category-status');
  const previous = select.dataset.previous, value = select.value;
  select.disabled = true; status.textContent = 'Išsaugoma...';
  try {
    const { data, error } = await state.client.from('saved_recipes').update({ category: value || null }).eq('meal_id', select.dataset.mealId).eq('user_id', state.user.id).select('meal_id');
    if (error || data.length !== 1) throw error || new Error('Įrašas neatnaujintas.');
    select.dataset.previous = value; select.closest('.saved-item').dataset.category = value; status.textContent = 'Kategorija išsaugota.'; filterSaved();
  } catch (error) { select.value = previous; status.textContent = 'Nepavyko išsaugoti kategorijos. Bandyk dar kartą.'; }
  finally { select.disabled = false; }
}
async function saveNote(event) {
  event.preventDefault();
  const form = event.currentTarget, button = form.querySelector('button'), status = form.querySelector('.note-status');
  const text = form.querySelector('textarea').value.trim();
  button.disabled = true; status.textContent = 'Pastaba išsaugoma...';
  try {
    const { data, error } = await state.client.from('saved_recipes').update({ note: text || null }).eq('meal_id', form.dataset.mealId).eq('user_id', state.user.id).select('meal_id');
    if (error || data.length !== 1) throw error || new Error('Įrašas neatnaujintas.');
    status.textContent = text ? 'Pastaba išsaugota.' : 'Pastaba pašalinta.';
  } catch (error) { status.textContent = 'Nepavyko išsaugoti pastabos. Patikrink ryšį ir bandyk dar kartą.'; }
  finally { button.disabled = false; }
}
function renderAuth() { $('#signed-in').hidden = !state.user; $('#auth-form').hidden = !!state.user; $('#user-email').textContent = state.user ? `Prisijungta: ${state.user.email}` : ''; $('#account-link').textContent = state.user ? 'Mano paskyra' : 'Prisijungti'; }
function authMessage(error) {
  const code = error?.code || '';
  const message = (error?.message || '').toLowerCase();
  if (code === 'invalid_credentials' || message.includes('invalid login credentials')) return 'Neteisingas el. paštas arba slaptažodis. Patikrink duomenis ir bandyk dar kartą.';
  if (code === 'email_not_confirmed' || message.includes('email not confirmed')) return 'Pirmiausia patvirtink el. paštą: patikrink savo pašto dėžutę.';
  if (['user_already_exists', 'email_exists'].includes(code) || message.includes('already registered')) return 'Šiuo el. pašto adresu paskyra jau sukurta. Pabandyk prisijungti.';
  if (code === 'weak_password' || message.includes('password')) return 'Slaptažodis neatitinka reikalavimų. Pasirink stipresnį slaptažodį ir bandyk dar kartą.';
  if (message.includes('rate limit') || error?.status === 429) return 'Per daug bandymų. Palauk ir bandyk dar kartą.';
  if (message.includes('email') && message.includes('invalid')) return 'Patikrink el. pašto adresą.';
  return 'Nepavyko atlikti veiksmo. Patikrink duomenis ir interneto ryšį, tada bandyk dar kartą.';
}
async function authenticate(signup) {
  const status = $('#auth-status'), form = $('#auth-form');
  if (!state.client) { status.textContent = 'Nepavyko prisijungti prie paskyrų paslaugos. Patikrink Supabase nustatymus.'; return; }
  if (!$('#email').validity.valid) { status.textContent = 'Įvesk galiojantį el. pašto adresą.'; $('#email').focus(); return; }
  const credentials = { email: $('#email').value.trim(), password: $('#password').value };
  if (credentials.password.length < 6) { status.textContent = 'Slaptažodį turi sudaryti bent 6 simboliai. Įvesk ilgesnį slaptažodį.'; $('#password').focus(); return; }
  const buttons = form.querySelectorAll('button');
  buttons.forEach(button => { button.disabled = true; });
  status.textContent = signup ? 'Kuriama paskyra...' : 'Jungiama...';
  try {
    const request = signup ? state.client.auth.signUp({ ...credentials, options: { emailRedirectTo: `${location.origin}/#account` } }) : state.client.auth.signInWithPassword(credentials);
    let timer;
    const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), 15000); });
    const result = await Promise.race([request, timeout]).finally(() => clearTimeout(timer));
    if (result.error) throw result.error;
    $('#password').value = '';
    status.textContent = signup && !result.data.session ? 'Jei paskyrą galima sukurti, gausi patvirtinimo laišką. Patikrink ir šlamšto aplanką.' : 'Sėkmingai prisijungta!';
  } catch (error) { status.textContent = authMessage(error); }
  finally { buttons.forEach(button => { button.disabled = false; }); }
}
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
