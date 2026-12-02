-- Pridėti asmenines pastabas prie jau sukurtos lentelės.
alter table public.saved_recipes add column if not exists note text;
alter table public.saved_recipes drop constraint if exists saved_recipes_note_length_check;
alter table public.saved_recipes add constraint saved_recipes_note_length_check check (char_length(note) <= 1000);
grant update (note) on public.saved_recipes to authenticated;
drop policy if exists "Update own recipe categories" on public.saved_recipes;
create policy "Update own recipe categories" on public.saved_recipes for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
