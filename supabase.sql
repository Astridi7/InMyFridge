create table if not exists public.saved_recipes (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  meal_id text not null,
  title text not null,
  image_url text not null,
  category text check (category in ('Pusryčiai', 'Pietūs', 'Vakarienė', 'Greita', 'Užtrunka', 'Šventėms')),
  note text check (char_length(note) <= 1000),
  created_at timestamptz not null default now(),
  unique (user_id, meal_id)
);
alter table public.saved_recipes enable row level security;
grant select, insert, delete on public.saved_recipes to authenticated;
grant update (category, note) on public.saved_recipes to authenticated;
grant usage, select on sequence public.saved_recipes_id_seq to authenticated;
create policy "View own recipes" on public.saved_recipes for select to authenticated using ((select auth.uid()) = user_id);
create policy "Save own recipes" on public.saved_recipes for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Delete own recipes" on public.saved_recipes for delete to authenticated using ((select auth.uid()) = user_id);
create policy "Update own recipe categories" on public.saved_recipes for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
