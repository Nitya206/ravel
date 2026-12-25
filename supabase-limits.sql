-- ===========================================================================
-- TRACKERS HUB · Limits for each person
-- Run this once in Supabase → SQL Editor → New query → Run.
-- Safe to run again. It changes no saved data.
-- ===========================================================================

-- ── Synced data: 5 MB for each account ─────────────────────────────────────
-- A browser keeps about 5 MB for a site, so normal use stays below this.
-- To change the limit, edit the number and run the file again.
create or replace function public.sync_kv_limit()
returns trigger language plpgsql set search_path = '' as $$
declare
  max_bytes constant bigint := 5 * 1024 * 1024;
  used bigint;
begin
  -- Shrinking or deleting always works, also when an account is full.
  if tg_op = 'UPDATE' and new.k = old.k
     and coalesce(octet_length(new.v), 0) <= coalesce(octet_length(old.v), 0) then
    return new;
  end if;

  select coalesce(sum(octet_length(t.k) + coalesce(octet_length(t.v), 0) + 100), 0)
    into used
    from public.sync_kv t
   where t.user_id = new.user_id and t.k <> new.k;

  if used + octet_length(new.k) + coalesce(octet_length(new.v), 0) + 100 > max_bytes then
    raise exception 'sync_space_full' using hint = 'This account has reached its limit.';
  end if;
  return new;
end $$;

drop trigger if exists sync_kv_limit_trg on public.sync_kv;
create trigger sync_kv_limit_trg
  before insert or update on public.sync_kv
  for each row execute function public.sync_kv_limit();

-- ── Planned notifications: 1,000 waiting for each account, 4 KB each ───────
create or replace function public.scheduled_pushes_limit()
returns trigger language plpgsql set search_path = '' as $$
begin
  if octet_length(new.key) + octet_length(new.title) + coalesce(octet_length(new.body), 0)
     + coalesce(octet_length(new.url), 0) + coalesce(octet_length(new.tag), 0) > 4096 then
    raise exception 'push_too_long';
  end if;
  if (select count(*) from public.scheduled_pushes p
       where p.user_id = new.user_id and p.key <> new.key and p.sent_at is null) >= 1000 then
    raise exception 'too_many_pushes';
  end if;
  return new;
end $$;

drop trigger if exists scheduled_pushes_limit_trg on public.scheduled_pushes;
create trigger scheduled_pushes_limit_trg
  before insert on public.scheduled_pushes
  for each row execute function public.scheduled_pushes_limit();

-- ── How much each account uses, largest first ──────────────────────────────
select user_id, count(*) as items,
       pg_size_pretty(sum(octet_length(k) + coalesce(octet_length(v), 0) + 100)) as used
  from public.sync_kv group by user_id order by sum(octet_length(k) + coalesce(octet_length(v), 0) + 100) desc;
