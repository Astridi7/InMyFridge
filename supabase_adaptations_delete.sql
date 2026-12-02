-- Paleiskite, jei saved_adaptations lentelė jau sukurta.
alter table public.saved_adaptations enable row level security;
grant delete on public.saved_adaptations to authenticated;
drop policy if exists "Delete own adaptations" on public.saved_adaptations;
create policy "Delete own adaptations" on public.saved_adaptations for delete to authenticated using ((select auth.uid()) = user_id);
