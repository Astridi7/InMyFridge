# InMyFridge

Lietuviška receptų paieškos aplikacija. Receptai gaunami iš TheMealDB, paskyras ir išsaugotus receptus tvarko Supabase, o receptų pritaikymą atlieka Gemini per OpenRouter. Receptų paieška ir originalūs receptai yra anglų kalba.

## Paleidimas

Reikia Node.js 20 arba naujesnės versijos. Projekto aplanke paleiskite `npm.cmd install` (arba `npm install` kituose terminaluose), kad būtų įdiegta Supabase serverio biblioteka. Supabase naršyklės biblioteka ir šriftai įkeliami internetu.

1. Nukopijuokite `.env.example` į `.env` projekto aplanke.
2. Įrašykite Supabase projekto URL ir **publishable** (arba senesnį `anon`) raktą. Tai viešas kliento raktas; nenaudokite `service_role` ar slapto Supabase rakto.
3. Įrašykite OpenRouter API raktą ir, jei reikia, pakeiskite Gemini modelio identifikatorių. Reikia OpenRouter paskyros ir modeliui reikalingo kredito; naudojimas gali kainuoti.
4. Supabase projekto SQL Editor paleiskite `supabase.sql` turinį vieną kartą. Jis sukuria lentelę ir RLS taisykles. Jei lentelė ar taisyklės jau yra, prieš pakartotinį paleidimą patikrinkite esamą schemą.
5. Supabase Auth nustatymuose įjunkite prisijungimą el. paštu ir nustatykite savo svetainės URL bei leidžiamus patvirtinimo nuorodų adresus. Jei el. pašto patvirtinimas įjungtas, užsiregistravus reikia patvirtinti adresą.
6. Terminale vykdykite `npm.cmd start` Windows PowerShell aplinkoje (arba `npm start` kituose terminaluose) ir atidarykite http://localhost:3000. Arba paleiskite `node server.js`.

Be Supabase ir OpenRouter nustatymų veiks receptų paieška ir peržiūra. `THEMEALDB_API_KEY` nustato TheMealDB raktą; jo neįrašius naudojamas kūrimui ir mokymuisi skirtas bandomasis raktas `1`. Viešam projektui naudokite gautą supporter raktą ir prieglobos paslaugoje nustatykite tą patį aplinkos kintamąjį. Pakeitę `.env`, serverį paleiskite iš naujo. `.env.example` skirtas saugiam kintamųjų pavyzdžiui; tikrą `.env` saugo `.gitignore`.

## Kaip veikia saugumas

Naršyklė naudoja tik viešą Supabase raktą ir vartotojo sesiją. `saved_recipes` lentelės RLS taisyklės leidžia prisijungusiam vartotojui skaityti, pridėti ir šalinti tik tas eilutes, kurių `user_id` sutampa su jo ID. Patikrinkite tai su dviem paskyromis. OpenRouter raktas lieka Node.js serveryje. Serveris patikrina Supabase sesiją prieš siųsdamas Gemini užklausą, riboja prašymo ilgį ir užklausų dažnį (5 per minutę vartotojui, viename serverio procese). Produkcinėje aplinkoje keliems serveriams reikėtų bendro užklausų ribojimo, HTTPS, stebėsenos ir išlaidų apribojimų.

Gemini atsakymai yra pasiūlymai, jie nėra išsaugomi. Išsaugomas tik TheMealDB recepto ID; jei išorinė paslauga nepasiekiama ar receptas pašalintas, jo detalių parodyti nepavyks. TheMealDB bandomojo API rakto `1` naudojimo ir viešo paskelbimo sąlygas patikrinkite [jų dokumentacijoje](https://www.themealdb.com/api.php).

## GitHub

Sukurkite GitHub saugyklą, inicializuokite Git projekto aplanke (`git init`), peržiūrėkite `git status` ir įsitikinkite, kad `.env` nėra įtrauktas. Tada pridėkite failus, sukurkite pirmąjį commit ir prijunkite GitHub saugyklą. Niekada neįkelkite tikrų raktų, net ir į privačią saugyklą. Jei raktas netyčia paviešinamas, jį nedelsdami atšaukite ir pakeiskite.
