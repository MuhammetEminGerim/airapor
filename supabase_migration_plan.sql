-- =======================================================
-- Kullanıcı Plan ve Abonelik Kolonu Migration
-- =======================================================

alter table public.profiles
  add column if not exists plan text default 'free';

-- Plan türü için kontrol kısıtlaması (free, pro, enterprise)
alter table public.profiles
  drop constraint if exists profiles_plan_check;

alter table public.profiles
  add constraint profiles_plan_check
  check (plan in ('free', 'pro', 'enterprise'));

-- İstemci üzerinden plan yükseltmesini engelle (mevcut kurulumlar için idempotent)
create or replace function public.enforce_profile_plan_security()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  claims_raw text;
  jwt_role text;
begin
  if current_user in ('postgres', 'supabase_admin', 'service_role') then
    return new;
  end if;

  jwt_role := nullif(current_setting('request.jwt.claim.role', true), '');
  if jwt_role is null then
    claims_raw := nullif(current_setting('request.jwt.claims', true), '');
    if claims_raw is not null then
      jwt_role := nullif((claims_raw::jsonb ->> 'role'), '');
    end if;
  end if;

  if jwt_role = 'service_role' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.plan := 'free';
    return new;
  end if;

  if tg_op = 'UPDATE' and new.plan is distinct from old.plan then
    raise exception 'Plan bilgisi istemci üzerinden değiştirilemez.' using errcode = '42501';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_profile_plan_security() from public, anon, authenticated;

drop trigger if exists protect_profile_plan_update on public.profiles;
create trigger protect_profile_plan_update
  before insert or update on public.profiles
  for each row execute procedure public.enforce_profile_plan_security();
