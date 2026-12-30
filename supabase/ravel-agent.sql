-- Counts each person's AI requests per day. Only the server can read or change it.
create table if not exists public.ravel_agent_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null default current_date,
  used integer not null default 0,
  primary key (user_id, day)
);
alter table public.ravel_agent_usage enable row level security;
revoke all on public.ravel_agent_usage from anon, authenticated;

create or replace function public.ravel_agent_use(who uuid) returns integer
language sql security definer set search_path = '' as $$
  insert into public.ravel_agent_usage (user_id, used) values (who, 1)
  on conflict (user_id, day) do update set used = public.ravel_agent_usage.used + 1
  returning used;
$$;
revoke all on function public.ravel_agent_use(uuid) from public, anon, authenticated;
grant execute on function public.ravel_agent_use(uuid) to service_role;
