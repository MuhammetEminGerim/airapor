-- =======================================================
-- TEMEL ŞEMA MIGRATION (Temiz kurulum için önce bunu çalıştırın)
-- Uygulanış sırası:
--   0. supabase_migration_00_base_schema.sql   (bu dosya)
--   1. supabase_migration_plan.sql             (plan kolonu — no-op olabilir)
--   2. supabase_migration.sql                  (templates + paylaşım)
--   3. supabase_migration_isg.sql              (İSG alanları + storage)
--   4. supabase_migration_2026-02-12_share_expiry.sql (link süresi)
--
-- Not: Zaten çalışan bir projede tekrar çalıştırılması güvenlidir;
-- "create table if not exists" / "add column if not exists" kullanılır.
-- Bu dosya, temiz bir Supabase projesinde uygulamanın tüm sorgularının
-- çalıştırabilmesi için gerekli tablo ve RLS politikalarını oluşturur.
-- =======================================================

-- 1. PROFILES
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  avatar_url text,
  plan text not null default 'free',
  gemini_api_key text,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.profiles enable row level security;
revoke all on public.profiles from anon;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'profiles' and policyname = 'Users can view own profile') then
    create policy "Users can view own profile" on public.profiles for select to authenticated using ((select auth.uid()) = id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'profiles' and policyname = 'Users can insert own profile') then
    create policy "Users can insert own profile" on public.profiles for insert to authenticated with check ((select auth.uid()) = id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'profiles' and policyname = 'Users can update own profile') then
    create policy "Users can update own profile" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
  end if;
end
$$;

-- 2. REPORTS (uygulamanın kullandığı tüm kolonlar; temiz kurulumda tek başına yeterli)
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  title text not null default 'Rapor',
  type text not null default 'genel',
  content text default '',
  input_text text,
  status text default 'completed',
  isg_data jsonb,
  report_number text,
  share_token uuid default gen_random_uuid(),
  is_public boolean default false,
  share_expires_at timestamp with time zone,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.reports enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'reports' and policyname = 'Users can view own reports') then
    create policy "Users can view own reports" on public.reports for select using (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'reports' and policyname = 'Users can insert own reports') then
    create policy "Users can insert own reports" on public.reports for insert with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'reports' and policyname = 'Users can update own reports') then
    create policy "Users can update own reports" on public.reports for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'reports' and policyname = 'Users can delete own reports') then
    create policy "Users can delete own reports" on public.reports for delete using (auth.uid() = user_id);
  end if;
end
$$;

-- 3. Paylaşılan (public) raporların okunabilmesi.
--    Detaylı kurallar supabase_migration_2026-02-12_share_expiry.sql tarafından
--    güncellenir; temiz kurulumda temel policy buradan gelir.
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'reports'
      and policyname = 'Public reports are viewable by everyone'
  ) then
    create policy "Public reports are viewable by everyone"
      on public.reports for select
      to anon, authenticated
      using (is_public = true);
  end if;
end
$$;

-- 4. Kayıt sonrası profil satırı otomatik oluşturulur
--    (güvenlik gereği plan her zaman 'free' olarak atanır)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url, plan)
  values (
    new.id,
    new.email,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1)),
    new.raw_user_meta_data ->> 'avatar_url',
    'free'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

-- İstemciden plan yükseltmeyi (privilege escalation) engeller.
-- Postgres upsert (INSERT ... ON CONFLICT DO UPDATE) çağrılarını kırmamak için:
-- INSERT anında rol servis/admin değilse plan 'free' olarak zorlanır;
-- UPDATE anında ise yalnızca plan kolonu değişiyorsa hata fırlatılır.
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

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
