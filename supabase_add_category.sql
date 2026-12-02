-- Paleiskite Supabase SQL Editor lange, jei lentelė jau sukurta.
alter table public.saved_recipes add column if not exists category text;
alter table public.saved_recipes drop constraint if exists saved_recipes_category_check;
alter table public.saved_recipes add constraint saved_recipes_category_check check (category in ('Pusryčiai', 'Pietūs', 'Vakarienė', 'Greita', 'Užtrunka', 'Šventėms'));
grant update (category) on public.saved_recipes to authenticated;
drop policy if exists "Update own recipe categories" on public.saved_recipes;
create policy "Update own recipe categories" on public.saved_recipes for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
