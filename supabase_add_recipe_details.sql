-- Paleiskite šį pakeitimą, jei saved_recipes lentelė jau sukurta.
-- Senesniems įrašams šie laukai lieka tušti, kol jie išsaugomi iš naujo.
alter table public.saved_recipes add column if not exists title text;
alter table public.saved_recipes add column if not exists image_url text;
