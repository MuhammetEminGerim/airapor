-- ============================================================================
-- İSG Saha Asistanı - 2026 Güvenlik Sertleştirme Paketi (Tek Seferlik / İdempotent)
-- Bu dosyayı doğrudan Supabase Dashboard > SQL Editor içinde çalıştırabilirsiniz.
-- Mevcut verileri silmez; yalnızca tablo RLS, trigger, indeks ve bucket güvenliğini günceller.
-- ============================================================================

-- 0. Profil kolonlarının tam olduğundan emin ol
alter table public.profiles
  add column if not exists email text;

alter table public.profiles
  add column if not exists avatar_url text;

alter table public.profiles
  add column if not exists plan text not null default 'free';

update public.profiles
set plan = 'free'
where plan is null;

alter table public.profiles
  drop constraint if exists profiles_plan_check;

alter table public.profiles
  add constraint profiles_plan_check
  check (plan in ('free', 'pro', 'enterprise'));

-- 1. Yeni kayıt olan kullanıcılar daima 'free' planla başlar ve search_path sabitlenir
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

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 2. İstemciden plan yükseltmeyi (privilege escalation) engelleyen trigger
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

-- 3. `public.profiles` RLS politikalarını sıkılaştır (herkese açık profil okuma açığını kapat)
alter table public.profiles enable row level security;

revoke all on public.profiles from anon;

drop policy if exists "Public profiles are viewable by everyone." on public.profiles;
drop policy if exists "Users can view own profile" on public.profiles;
drop policy if exists "Users can insert their own profile." on public.profiles;
drop policy if exists "Users can insert own profile" on public.profiles;
drop policy if exists "Users can update own profile." on public.profiles;
drop policy if exists "Users can update own profile" on public.profiles;

create policy "Users can view own profile"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

create policy "Users can insert own profile"
  on public.profiles for insert
  to authenticated
  with check ((select auth.uid()) = id);

create policy "Users can update own profile"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- 4. `public.reports` RLS politikalarını sıkılaştır (`WITH CHECK` dahil, public paylaşım linkini koru)
alter table public.reports enable row level security;

drop policy if exists "Users can view own reports" on public.reports;
drop policy if exists "Users can insert own reports" on public.reports;
drop policy if exists "Users can update own reports" on public.reports;
drop policy if exists "Users can delete own reports" on public.reports;
drop policy if exists "Public reports are viewable by everyone" on public.reports;

create policy "Users can view own reports"
  on public.reports for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Public reports are viewable by everyone"
  on public.reports for select
  to anon, authenticated
  using (
    is_public = true
    and share_expires_at is not null
    and share_expires_at > now()
  );

create policy "Users can insert own reports"
  on public.reports for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update own reports"
  on public.reports for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete own reports"
  on public.reports for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 5. `public.templates` RLS politikalarını sıkılaştır (`anon` erişimini tamamen kapat)
alter table public.templates enable row level security;

revoke all on public.templates from anon;

drop policy if exists "Users can view their own templates" on public.templates;
drop policy if exists "Users can insert their own templates" on public.templates;
drop policy if exists "Users can update their own templates" on public.templates;
drop policy if exists "Users can delete their own templates" on public.templates;

create policy "Users can view their own templates"
  on public.templates for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can insert their own templates"
  on public.templates for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own templates"
  on public.templates for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own templates"
  on public.templates for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 6. Performans indeksleri
create index if not exists reports_user_id_created_at_idx on public.reports (user_id, created_at desc);

create index if not exists templates_user_id_idx on public.templates (user_id, created_at desc);

-- 7. `isg-photos` Storage bucket limitleri ve kullanıcı klasörü (`auth.uid()`) izolasyonu
update storage.buckets set file_size_limit = 10485760, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'] where id = 'isg-photos';

do $$
begin
  drop policy if exists "Authenticated users can upload inspection photos" on storage.objects;
  drop policy if exists "Public inspection photos are viewable" on storage.objects;
  drop policy if exists "Users can update their own inspection photos" on storage.objects;
  drop policy if exists "Users can read their own inspection photos" on storage.objects;
  drop policy if exists "Users can delete their own inspection photos" on storage.objects;

  create policy "Authenticated users can upload inspection photos"
    on storage.objects for insert to authenticated
    with check (
      bucket_id = 'isg-photos'
      and (select auth.uid())::text = (storage.foldername(name))[1]
    );

  create policy "Users can read their own inspection photos"
    on storage.objects for select to authenticated
    using (
      bucket_id = 'isg-photos'
      and (select auth.uid())::text = (storage.foldername(name))[1]
    );

  create policy "Users can update their own inspection photos"
    on storage.objects for update to authenticated
    using (
      bucket_id = 'isg-photos'
      and (select auth.uid())::text = (storage.foldername(name))[1]
    )
    with check (
      bucket_id = 'isg-photos'
      and (select auth.uid())::text = (storage.foldername(name))[1]
    );

  create policy "Users can delete their own inspection photos"
    on storage.objects for delete to authenticated
    using (
      bucket_id = 'isg-photos'
      and (select auth.uid())::text = (storage.foldername(name))[1]
    );
exception
  when insufficient_privilege then
    raise notice 'storage.objects policy guncellemesi Supabase Dashboard -> Storage -> Policies uzerinden yapilmalidir: %', sqlerrm;
end
$$;
