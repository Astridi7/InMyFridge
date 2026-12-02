create table if not exists public.saved_adaptations (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  meal_id text not null,
  recipe_title text not null,
  request text not null check (char_length(request) between 1 and 1000),
  time_minutes integer check (time_minutes in (15, 30, 60)),
  servings integer check (servings in (1, 2, 4, 6)),
  goal text check (goal in ('simpler', 'cheaper', 'healthier', 'similar')),
  answer text not null,
  created_at timestamptz not null default now()
);
alter table public.saved_adaptations enable row level security;
grant select, insert, delete on public.saved_adaptations to authenticated;
grant usage, select on sequence public.saved_adaptations_id_seq to authenticated;
drop policy if exists "View own adaptations" on public.saved_adaptations;
create policy "View own adaptations" on public.saved_adaptations for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Save own adaptations" on public.saved_adaptations;
create policy "Save own adaptations" on public.saved_adaptations for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Delete own adaptations" on public.saved_adaptations;
create policy "Delete own adaptations" on public.saved_adaptations for delete to authenticated using ((select auth.uid()) = user_id);
