-- Daily AI allowance per player, used by the "ai" Edge Function.
create table if not exists public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null default current_date,
  count integer not null default 0,
  primary key (user_id, day)
);

-- RLS on with no policies: players can't read or change this table; only the server function can.
alter table public.ai_usage enable row level security;

create or replace function public.bump_ai_usage(uid uuid)
returns integer
language sql
security definer
set search_path = public
as $$
  insert into public.ai_usage (user_id, day, count) values (uid, current_date, 1)
  on conflict (user_id, day) do update set count = public.ai_usage.count + 1
  returning count;
$$;

revoke execute on function public.bump_ai_usage(uuid) from public, anon, authenticated;
