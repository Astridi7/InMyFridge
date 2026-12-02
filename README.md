# InMyFridge

Lietuviška receptų paieškos aplikacija. Receptai gaunami iš TheMealDB, paskyras ir išsaugotus receptus tvarko Supabase, o receptus per OpenRouter pritaiko `.env` faile pasirinktas tekstą generuojantis DI modelis. Receptų paieška ir originalūs receptai yra anglų kalba.

## Paleidimas

Reikia Node.js 20 arba naujesnės versijos. Projekto aplanke paleiskite `npm.cmd install` (arba `npm install` kituose terminaluose), kad būtų įdiegta Supabase biblioteka. Šriftai įkeliami internetu.

1. Nukopijuokite `.env.example` į `.env` projekto aplanke.
2. Įrašykite Supabase projekto URL ir **publishable** (arba senesnį `anon`) raktą. Tai viešas kliento raktas; nenaudokite `service_role` ar slapto Supabase rakto.
3. Įrašykite OpenRouter API raktą ir tekstą generuojančio modelio identifikatorių `OPENROUTER_MODEL`. Reikia OpenRouter paskyros; priklausomai nuo modelio naudojimas gali kainuoti arba turėti nemokamo naudojimo ribas.
4. Supabase projekto SQL Editor paleiskite `supabase.sql` turinį vieną kartą. Jis sukuria lentelę ir RLS taisykles. Jei lentelė ar taisyklės jau yra, prieš pakartotinį paleidimą patikrinkite esamą schemą.
5. Supabase Auth nustatymuose įjunkite prisijungimą el. paštu ir nustatykite savo svetainės URL bei leidžiamus patvirtinimo nuorodų adresus. Jei el. pašto patvirtinimas įjungtas, užsiregistravus reikia patvirtinti adresą.
6. Terminale vykdykite `npm.cmd start` Windows PowerShell aplinkoje (arba `npm start` kituose terminaluose) ir atidarykite http://localhost:3000. Arba paleiskite `node server.js`.

Be Supabase ir OpenRouter nustatymų veiks receptų paieška ir peržiūra. `THEMEALDB_API_KEY` nustato TheMealDB raktą; jo neįrašius naudojamas kūrimui ir mokymuisi skirtas bandomasis raktas `1`. Viešam projektui naudokite gautą supporter raktą ir prieglobos paslaugoje nustatykite tą patį aplinkos kintamąjį. Pakeitę `.env`, serverį paleiskite iš naujo. `.env.example` skirtas saugiam kintamųjų pavyzdžiui; tikrą `.env` saugo `.gitignore`.

## Kaip veikia saugumas

Naršyklė naudoja tik viešą Supabase raktą ir vartotojo sesiją. `saved_recipes` lentelės RLS taisyklės leidžia prisijungusiam vartotojui skaityti, pridėti ir šalinti tik tas eilutes, kurių `user_id` sutampa su jo ID. Patikrinkite tai su dviem paskyromis. OpenRouter raktas lieka Node.js serveryje. Serveris patikrina Supabase sesiją prieš siųsdamas Gemini užklausą, riboja prašymo ilgį ir užklausų dažnį (5 per minutę vartotojui, viename serverio procese). Produkcinėje aplinkoje keliems serveriams reikėtų bendro užklausų ribojimo, HTTPS, stebėsenos ir išlaidų apribojimų.

DI atsakymai yra pasiūlymai; prisijungęs vartotojas gali juos išsaugoti kartu su prašymu ir pasirinkimais, peržiūrėti bei ištrinti skiltyje „Mano AI receptai“. Supabase SQL Editor paleiskite `supabase_add_adaptations.sql`, kad būtų sukurta atskira lentelė su vartotojo duomenis apsaugančiomis RLS taisyklėmis. Jei lentelė jau buvo sukurta, paleiskite `supabase_adaptations_delete.sql`, kad būtų įjungtas saugus savo įrašų ištrynimas. Kartu su TheMealDB recepto ID išsaugomi pavadinimas, paveikslėlio adresas ir vartotojo ID. Jei lentelė jau sukurta pagal seną schemą, Supabase SQL Editor paleiskite `supabase_add_recipe_details.sql`; senesnių įrašų papildomi laukai liks tušti iki pakartotinio išsaugojimo. Recepto detalėms peržiūrėti vis dar reikalinga TheMealDB. TheMealDB bandomojo API rakto `1` naudojimo ir viešo paskelbimo sąlygas patikrinkite [jų dokumentacijoje](https://www.themealdb.com/api.php).

Jei lentelė sukurta prieš kategorijų funkciją, Supabase SQL Editor taip pat paleiskite `supabase_add_category.sql`. Kiekvienam išsaugotam receptui galima parinkti vieną kategoriją arba ją pašalinti.

Jei lentelė sukurta prieš asmeninių pastabų funkciją, Supabase SQL Editor paleiskite ir `supabase_add_notes.sql`. Pastabos gali būti iki 1000 simbolių, jas gali skaityti ir keisti tik receptą išsaugojęs vartotojas.

## GitHub

Sukurkite GitHub saugyklą, inicializuokite Git projekto aplanke (`git init`), peržiūrėkite `git status` ir įsitikinkite, kad `.env` nėra įtrauktas. Tada pridėkite failus, sukurkite pirmąjį commit ir prijunkite GitHub saugyklą. Niekada neįkelkite tikrų raktų, net ir į privačią saugyklą. Jei raktas netyčia paviešinamas, jį nedelsdami atšaukite ir pakeiskite.
