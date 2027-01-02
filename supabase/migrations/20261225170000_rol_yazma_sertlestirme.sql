-- ALT-445 + STS-120: yönetici yetkisi tek noktadan canlı profile bağlanır; rol yazma yüzeyi sertleştirilir.
-- KAYNAK/CETVEL: docs/standards/rls-yetki-karari-standard.md (§1.1, §8, §9), migration-safety-standard.md, db-grant-hygiene-standard.md. Ayrıntı: ALT-445 kartı.
-- ÖLÇÜM: gölge = canlı şema tabanı (koşum 51766423902). Yazan yollar: user_profiles'a yazan işlevlerin dördü de SECURITY DEFINER (anonymize_user_personal_data,
--   handle_new_user_profile, set_user_admin_role, set_user_role); istemci kodunda tek doğrudan yazma cart.service ensureUserProfile içindeki INSERT'tir (eski tetik zaten reddediyordu, ölü yedek; davranış kaybı yok).
-- DEĞİŞİKLİKLER:
--   1) is_admin_user(): jeton rolü yerine canlı profil (panel_yonetici_kiracisi() = jwt_tenant_id()). service_role aynı (TRUE); oturumsuz FALSE.
--      Jeton claim'i artık karar vermez; karar canlı profilden.
--   2) 11 çıplak is_admin_user() politikası (select sarmalı) ve user_profiles'ın dört politikası (is_admin_claim yerine canlı) güncellenir.
--   3) user_profiles: anon ve authenticated'dan INSERT/UPDATE/DELETE alınır (yazma yalnız SECURITY DEFINER işlevler ve service_role); service_role'den TRUNCATE alınır.
--   4) enforce_role_change: profil kimliği değişemez; oturumlu aktör canlı olarak admin/super_admin değilse reddedilir.
--   5) Yeni BEFORE DELETE tetiği: super_admin satırı yalnız canlı super_admin tarafından ve başka super_admin kalıyorsa silinebilir; oturumlu silme iz bırakır.
--   6) set_user_admin_role: mevcut satır için düz UPDATE (tek denetim satırı), satır yoksa (yalnız service_role) INSERT.
-- DEĞİŞMEYEN KURAL (OPS): yönetici rol atayabilir; super_admin (firma sahibi) rolüne dokunulamaz; son super_admin düşmez/silinmez; kendi rolünü yalnız super_admin değiştirir.
-- GERİ ALMA: scripts/db/geri-alma/20261225170000_rol_yazma_sertlestirme.geri-al.sql (eski gövdeler, eski politikalar, grant'ler).
-- TİP/TABAN: yeni işlev tipe girer (user_profiles_silme_korumasi tetik işlevi); şema tabanı yenilenir.
-- ⚠ MIGRATION İÇERİR: prod'a otomatik uygulanır; yalnız Recep onayıyla birleşir.
set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

-- ─── 1) is_admin_user: canlı profil ──────────────────────────────────────────
create or replace function public.is_admin_user()
returns boolean
language plpgsql
set search_path to 'public', 'pg_temp'
as $function$
begin
  -- service_role tüm kontrolleri atlar
  if auth.role() = 'service_role' then
    return true;
  end if;
  -- Oturum yoksa yönetici yok; karar jeton claim'inden değil canlı profilden verilir.
  if auth.uid() is null then
    return false;
  end if;
  -- Karar CANLI profilden (SECURITY DEFINER okuyucu; RLS özyinelemesi yok) ve kiracı jetonla eşleşmeli.
  return coalesce(public.panel_yonetici_kiracisi() = public.jwt_tenant_id(), false);
end;
$function$;

-- 1b) is_admin_claim (istemci yazma bekçileri: istemci_yazma_bekcisi, iade_istemci_kayit_bekcisi, maliyet_yenile) artık aynı canlı karara bağlanır:
--     jeton claim'i ile ikinci bir karar mercii kalmaz. Oturumsuz: FALSE; service_role: TRUE (davranış aynı).
create or replace function public.is_admin_claim()
returns boolean
language plpgsql
stable
set search_path to 'public', 'pg_temp'
as $function$
begin
  return coalesce(public.is_admin_user(), false);
end;
$function$;

-- ─── 2) Politikalar ──────────────────────────────────────────────────────────
-- 2a) Çıplak is_admin_user() çağıran 11 politika: satır başına değil sorgu başına bir kez (initplan).
alter policy admin_audit_log_insert_v2 on public.admin_audit_log
  with check ((tenant_id = jwt_tenant_id()) and (select is_admin_user()) and (actor = (select auth.uid())));
alter policy admin_audit_log_select_v2 on public.admin_audit_log
  using ((tenant_id = jwt_tenant_id()) and (select is_admin_user()));
alter policy admins_read_client_errors on public.client_errors using ((select is_admin_user()));
alter policy admins_read_error_groups on public.error_groups using ((select is_admin_user()));
alter policy error_groups_update_admin on public.error_groups using ((select is_admin_user())) with check ((select is_admin_user()));
alter policy order_invoices_admin_insert on public.order_invoices with check ((select is_admin_user()));
alter policy order_invoices_admin_select on public.order_invoices using ((select is_admin_user()));
alter policy order_refund_events_admin_select on public.order_refund_events using ((tenant_id = jwt_tenant_id()) and (select is_admin_user()));
alter policy returns_webhook_events_admin_select on public.returns_webhook_events using ((tenant_id = jwt_tenant_id()) and (select is_admin_user()));
alter policy shipping_email_events_admin_select on public.shipping_email_events using ((tenant_id = jwt_tenant_id()) and (select is_admin_user()));
alter policy shipping_webhook_events_admin_select on public.shipping_webhook_events using ((tenant_id = jwt_tenant_id()) and (select is_admin_user()));

-- 2b) user_profiles: jeton claim'i (is_admin_claim) yerine canlı karar.
alter policy user_profiles_select_policy on public.user_profiles
  using ((tenant_id = (select jwt_tenant_id())) and ((id = (select auth.uid())) or (select is_admin_user())));
alter policy user_profiles_insert_policy on public.user_profiles
  with check ((tenant_id = jwt_tenant_id()) and ((id = (select auth.uid())) or (select is_admin_user())));
alter policy user_profiles_update_policy on public.user_profiles
  using ((tenant_id = jwt_tenant_id()) and ((id = (select auth.uid())) or (select is_admin_user())))
  with check ((tenant_id = jwt_tenant_id()) and ((id = (select auth.uid())) or (select is_admin_user())));
alter policy user_profiles_delete_policy on public.user_profiles
  using ((tenant_id = jwt_tenant_id()) and (select is_admin_user()));

-- ─── 3) Doğrudan yazma yolu kapanır ──────────────────────────────────────────
revoke insert, update, delete on public.user_profiles from anon, authenticated;
revoke truncate on public.user_profiles from service_role; -- tablo boşaltma yetkisi gerekmez; satır değişiklikleri tetiklerden geçer

-- ─── 4) enforce_role_change ──────────────────────────────────────────────────
create or replace function public.enforce_role_change()
returns trigger
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $function$
declare
  aktor text;
  ayricalikli boolean;
begin
  -- Profil kimliği DEĞİŞMEZ.
  if tg_op = 'UPDATE' and new.id is distinct from old.id then
    raise exception 'profile id cannot change';
  end if;

  -- Hedef rol whitelist'i. INSERT'te de koşar.
  if new.role not in ('user','moderator','admin','super_admin','warehouse','sales','viewer') then
    raise exception 'invalid role %', new.role;
  end if;

  -- Rol değişmiyorsa karışma: ad/telefon güncellemeleri ve ON CONFLICT DO UPDATE serbest.
  if tg_op = 'UPDATE' and new.role is not distinct from old.role then
    return new;
  end if;

  -- ALT-135 kural (b): SON super_admin düşürülemez (service_role dahil: sistemi kilitlememe).
  if tg_op = 'UPDATE' and old.role = 'super_admin' and new.role is distinct from 'super_admin' then
    perform pg_advisory_xact_lock(hashtextextended('user_profiles:super_admin_sayisi', 0));
    if not exists (
      select 1 from public.user_profiles up
      where up.role = 'super_admin' and up.id <> old.id
    ) then
      raise exception 'son super_admin dusurulemez (en az bir super_admin kalmali)';
    end if;
  end if;

  ayricalikli := new.role in ('admin','super_admin');

  -- ============================ OTURUMSUZ BAĞLAM ============================
  if auth.uid() is null or coalesce(auth.role(), '') = 'service_role' then

    if not ayricalikli then
      return new;
    end if;

    if coalesce(auth.role(), '') <> 'service_role' then
      raise exception 'oturumsuz baglamda ayricalikli rol atanamaz (%)', new.role;
    end if;

    begin
      insert into public.admin_audit_log (actor, table_name, row_pk, action, before, after, comment, tenant_id)
      values (
        auth.uid(),
        'user_profiles',
        new.id::text,
        case when tg_op = 'INSERT' then 'role_insert_service_role' else 'role_change_service_role' end,
        case when tg_op = 'UPDATE' then jsonb_build_object('role', old.role) else null end,
        jsonb_build_object('role', new.role),
        'service_role ile ayricalikli rol yazimi: auth.uid()=' || coalesce(auth.uid()::text, 'NULL'),
        new.tenant_id
      );
    exception when others then
      raise warning 'enforce_role_change: denetim yazimi basarisiz (% - %), rol degisikligi DEVAM ETTI', sqlstate, sqlerrm;
    end;

    return new;
  end if;
  -- ========================== /OTURUMSUZ BAĞLAM ============================

  select role into aktor from public.user_profiles where id = auth.uid();

  -- ALT-445: aktör canlı profilden doğrulanır; yönetici değilse rol yazamaz.
  if aktor is null or aktor not in ('admin', 'super_admin') then
    raise exception 'not authorized';
  end if;

  -- Kendi rolünü değiştirme: yalnız super_admin
  if new.id = auth.uid() and aktor is distinct from 'super_admin' then
    raise exception 'not authorized to change own role';
  end if;

  -- ALT-135 kural (a): super_admin satırının rolünü yalnız super_admin değiştirir
  if tg_op = 'UPDATE' and old.role = 'super_admin' and aktor is distinct from 'super_admin' then
    raise exception 'only super_admin can change a super_admin role';
  end if;

  -- super_admin'e YÜKSELTMEYİ yalnız super_admin yapar
  if new.role = 'super_admin' and aktor is distinct from 'super_admin' then
    raise exception 'only super_admin can grant super_admin';
  end if;

  -- ALT-145: OTURUMLU her rol değişikliği TAM bir denetim satırı bırakır (fail-closed).
  insert into public.admin_audit_log (actor, table_name, row_pk, action, before, after, comment, tenant_id)
  values (
    auth.uid(),
    'user_profiles',
    new.id::text,
    case when tg_op = 'INSERT' then 'role_insert' else 'role_change' end,
    case when tg_op = 'UPDATE' then jsonb_build_object('role', old.role) else null end,
    jsonb_build_object('role', new.role),
    'oturumlu rol degisikligi: aktor rolu=' || coalesce(aktor, 'NULL'),
    new.tenant_id
  );

  return new;
end;
$function$;

-- ─── 5) Silme koruması ───────────────────────────────────────────────────────
create or replace function public.user_profiles_silme_korumasi()
returns trigger
language plpgsql
volatile
security definer
set search_path to 'pg_catalog', 'public'
as $function$
declare
  aktor text;
  oturumlu boolean := auth.uid() is not null and coalesce(auth.role(), '') <> 'service_role';
begin
  -- Oturumlu aktör canlı profilden doğrulanır; yönetici değilse silemez.
  if oturumlu then
    select role into aktor from public.user_profiles where id = auth.uid();
    if aktor is null or aktor not in ('admin', 'super_admin') then
      raise exception 'not authorized';
    end if;
  end if;

  if old.role = 'super_admin' then
    -- UPDATE dalıyla AYNI danışma kilidi: eşzamanlı düşürme ve silme birbirini görür.
    perform pg_advisory_xact_lock(hashtextextended('user_profiles:super_admin_sayisi', 0));
    if oturumlu then
      if aktor is distinct from 'super_admin' then
        raise exception 'only super_admin can delete a super_admin';
      end if;
    end if;
    if not exists (
      select 1 from public.user_profiles up
      where up.role = 'super_admin' and up.id <> old.id
    ) then
      raise exception 'son super_admin silinemez (en az bir super_admin kalmali)';
    end if;
  end if;

  if oturumlu then
    insert into public.admin_audit_log (actor, table_name, row_pk, action, before, after, comment, tenant_id)
    values (auth.uid(), 'user_profiles', old.id::text, 'role_delete', jsonb_build_object('role', old.role), null,
            'oturumlu profil silme', old.tenant_id);
  end if;

  return old;
end;
$function$;
revoke all on function public.user_profiles_silme_korumasi() from public, anon, authenticated;

drop trigger if exists trg_user_profiles_silme_korumasi on public.user_profiles;
create trigger trg_user_profiles_silme_korumasi
  before delete on public.user_profiles
  for each row execute function public.user_profiles_silme_korumasi();

-- ─── 6) set_user_admin_role: tek denetim satırı ──────────────────────────────
create or replace function public.set_user_admin_role(user_id uuid, new_role text)
returns boolean
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $function$
declare
  v_hedef_tenant uuid;
  v_etkilenen int;
begin
  if not (coalesce(auth.role(), '') = 'service_role' or exists (
    select 1 from public.user_profiles up
    where up.id = auth.uid()
      and up.role in ('super_admin', 'admin')
  )) then
    raise exception 'not authorized';
  end if;

  if new_role not in ('user','admin','moderator','super_admin','warehouse','sales','viewer') then
    raise exception 'Invalid role: %', new_role;
  end if;

  -- ALT-136 (kural 12) kiracı kapısı: hedef profil yoksa ya da çağıranın kiracısında değilse reddedilir (service_role kapsam dışı).
  if coalesce(auth.role(), '') <> 'service_role' then
    select up.tenant_id into v_hedef_tenant from public.user_profiles up where up.id = user_id;
    if not found or v_hedef_tenant is distinct from public.jwt_tenant_id()
       or v_hedef_tenant is distinct from public.panel_yonetici_kiracisi() then
      raise exception 'not authorized';
    end if;
  end if;

  -- ALT-445: mevcut satır için DÜZ UPDATE (ON CONFLICT DO UPDATE iki tetik ateşler: role_insert + role_change iki iz yazardı).
  update public.user_profiles up
     set role = new_role, updated_at = now()
   where up.id = user_id
     and (coalesce(auth.role(), '') = 'service_role' or up.tenant_id = public.jwt_tenant_id());
  get diagnostics v_etkilenen = row_count;

  if v_etkilenen = 0 then
    -- Satır yok: yalnız service_role yaratır (tarayıcı oturumu profil yaratamaz).
    if coalesce(auth.role(), '') <> 'service_role' then
      raise exception 'not authorized';
    end if;
    insert into public.user_profiles (id, role, tenant_id) values (user_id, new_role, public.jwt_tenant_id())
    on conflict (id) do nothing;
    get diagnostics v_etkilenen = row_count;
    if v_etkilenen = 0 then
      raise exception 'not authorized';
    end if;
  end if;

  return true;
end;
$function$;

commit;
