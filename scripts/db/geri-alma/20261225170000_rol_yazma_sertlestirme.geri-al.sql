-- ALT-445 geri alma: is_admin_user, enforce_role_change, set_user_admin_role eski gövdeleri; 11 + 4 politika eski ifadeleri; user_profiles yazma grant'leri; silme tetiği ve işlevi düşer.
-- Veri değişikliği yok. Eski gövdeler 25 Aralık 2026 şema tabanından (koşum 51766423902) alınmıştır.
set lock_timeout = '5s';
begin;
CREATE OR REPLACE FUNCTION public.is_admin_user()
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  claims jsonb;
  user_role text;
BEGIN
  -- service_role tüm kontrolleri atlar
  IF auth.role() = 'service_role' THEN
    RETURN TRUE;
  END IF;

  claims := nullif(current_setting('request.jwt.claims', true), '')::jsonb;

  IF claims IS NOT NULL THEN
    -- YALNIZ hook kaynaklı dallar. `user_metadata` BİLEREK YOK — kullanıcı yazabilir
    -- (CLAUDE.md kural 12). Bu satırı geri eklemek INV-AUTH-ROLE R1'i kırar.
    user_role := COALESCE(
      claims ->> 'user_role',
      claims -> 'app_metadata' ->> 'user_role'
    );
    IF user_role IS NOT NULL THEN
      RETURN user_role IN ('admin', 'super_admin');
    END IF;
  END IF;

  -- JWT yoksa (tetik/betik bağlamı) profil tablosuna düş
  RETURN EXISTS (
    SELECT 1 FROM public.user_profiles
    WHERE id = auth.uid() AND role IN ('admin','super_admin')
  );
END;
$function$
;
CREATE OR REPLACE FUNCTION public.enforce_role_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  aktor text;
  ayricalikli boolean;
begin
  -- Hedef rol whitelist'i. ARTIK INSERT'te de koşar (eski sürümde yalnız UPDATE'te vardı).
  if new.role not in ('user','moderator','admin','super_admin','warehouse','sales','viewer') then
    raise exception 'invalid role %', new.role;
  end if;

  -- Rol değişmiyorsa karışma: ad/telefon güncellemeleri ve ON CONFLICT DO UPDATE
  -- (handle_new_user_profile) serbest kalsın.
  if tg_op = 'UPDATE' and new.role is not distinct from old.role then
    return new;
  end if;

  -- ALT-135 kural (b): SON super_admin düşürülemez (service_role dahil: sistemi kilitlememe).
  -- Bu blok oturumsuz/service_role dalından ÖNCE durur; çünkü o dal aşağıda erken `return new` verir.
  -- Eşzamanlı iki düşürme birbirini görmesin diye işlem-düzeyi danışma kilidi alınır; kilit işlem
  -- sonunda kalkar ve sonraki işlem yeni anlık görüntüyle sayar (READ COMMITTED).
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
  -- NİÇİN VAR: profil satırını auth.users üzerindeki trg_handle_new_user_profile
  -- OTURUMSUZ yaratır (auth.uid() NULL); sağlama/göç betikleri de service_role ile koşar.
  --
  -- ÖNCEKİ TASLAK BU DALI KOŞULSUZ SERBEST BIRAKIYORDU. Ölçüm bunun GEREKMEDİĞİNİ
  -- gösterdi: handle_new_user_profile rolü zorla ayrıcalıksız yapıyor —
  --   IF NOT (auth.role()='service_role' OR is_admin_user()) THEN role_val := 'user'
  -- yani sıradan kayıtta rol DAİMA ayrıcalıksız. Dolayısıyla dal, "her oturumsuz bağlam
  -- serbest" olmak zorunda değil; yalnız AYRICALIKLI yazımlar için gevşetilir.
  if auth.uid() is null or coalesce(auth.role(), '') = 'service_role' then

    -- Sıradan kayıt (ayrıcalıksız rol): sessizce geçer, İZ YAZILMAZ.
    -- Niçin iz yok: her signup'a bir denetim satırı yazmak, asıl sinyali (oturumsuz bir
    -- ayrıcalıklı yazım) gürültüde boğar. Okunmayan alarm alarm değildir.
    if not ayricalikli then
      return new;
    end if;

    -- Ayrıcalıklı rol, oturumsuz bağlamda: YALNIZ service_role.
    if coalesce(auth.role(), '') <> 'service_role' then
      raise exception 'oturumsuz baglamda ayricalikli rol atanamaz (%)', new.role;
    end if;

    -- service_role ile ayrıcalıklı yazım: GEÇER, ama iz bırakır.
    --
    -- ⚠ BU İZİN YAZILABİLMESİ, YAZILMAMIŞ BİR ÖZELLİĞE BAĞLI — adıyla yazıyorum:
    -- admin_audit_log RLS AÇIK (rowsecurity=true) ama force=false ve tablo sahibi postgres.
    -- Bu fonksiyon SECURITY DEFINER/owner=postgres olduğu için sahip RLS'i ATLAR ve INSERT
    -- geçer. INSERT politikası ((tenant_id = jwt_tenant_id()) AND is_admin_user()) oturumsuz
    -- bağlamda YANLIŞ'tır. Biri admin_audit_log'a FORCE ROW LEVEL SECURITY verirse bu alarm
    -- SESSİZCE ölür — çünkü aşağıdaki exception guard hatayı WARNING'e indirir.
    -- Kalıcı çözüm bu migration'da değil, bekçi kaleminde.
    --
    -- NİÇİN exception ile sarılı: denetim yazımı patlarsa KAYIT/GÖÇ AKIŞI KIRILMAMALI.
    -- Alarm, korumaya çalıştığı şeyi bozarsa net zarar üretir.
    begin
      insert into public.admin_audit_log (actor, table_name, row_pk, action, before, after, comment, tenant_id)
      values (
        auth.uid(),                       -- NULL olabilir: kolon nullable, kasıtlı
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

  -- Kendi rolünü değiştirme: yalnız super_admin (ESKİ KURAL KORUNDU)
  if new.id = auth.uid() and aktor is distinct from 'super_admin' then
    raise exception 'not authorized to change own role';
  end if;

  -- ALT-135 kural (a): super_admin satırının rolünü yalnız super_admin değiştirir
  -- (admin ya da moderatör bir super_admin'i düşüremez).
  if tg_op = 'UPDATE' and old.role = 'super_admin' and aktor is distinct from 'super_admin' then
    raise exception 'only super_admin can change a super_admin role';
  end if;

  -- YENİ: super_admin'e YÜKSELTMEYİ yalnız super_admin yapar (hedef kim olursa olsun)
  if new.role = 'super_admin' and aktor is distinct from 'super_admin' then
    raise exception 'only super_admin can grant super_admin';
  end if;

  -- ALT-145 (karne Y5-b, kural 11): OTURUMLU her rol değişikliği TAM bir denetim satırı bırakır.
  -- Buraya yalnız yukarıdaki tüm kapıları geçen yazım gelir (oturumsuz/service_role dalı yukarıda erken döndü;
  -- onun kendi izi ve WARNING'e inen davranışı DEĞİŞMEDİ). Sütun kümesi o dalın insert'ü ile aynıdır.
  -- Exception ile SARILMAZ (fail-closed): iz yazılamıyorsa rol değişikliği de olmaz; satır aynı işlemdedir,
  -- değişiklik geri alınırsa iz de geri alınır. Fonksiyon SECURITY DEFINER/owner postgres: admin_audit_log
  -- RLS'i (force=false) atlanır, K5 politikası (actor = auth.uid()) bu yazımı etkilemez.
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
$function$
;
CREATE OR REPLACE FUNCTION public.set_user_admin_role(user_id uuid, new_role text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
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

  -- ALT-136 (kural 12) kiracı kapısı: hedef kullanıcının profili yoksa ya da çağıranın kiracısında değilse reddedilir.
  -- Profil YOKSA da RAISE: tarayıcı oturumu çağıranın kiracısında profil YARATAMAZ (kiracısı bilinmeyen kullanıcıyı
  -- sahiplenmek olurdu; her kayıt trg_handle_new_user_profile ile profil alır). service_role sunucu tarafıdır, kapsam dışı
  -- (profil yoksa onu yaratır). enforce_role_change tetiği (rol kuralları) bu fonksiyondan bağımsızdır, DEĞİŞMEDİ.
  if coalesce(auth.role(), '') <> 'service_role' then
    select up.tenant_id into v_hedef_tenant from public.user_profiles up where up.id = user_id;
    if not found or v_hedef_tenant is distinct from public.jwt_tenant_id() then
      raise exception 'not authorized';
    end if;
  end if;

  -- Yeni satır (yalnız service_role ulaşır; tarayıcı için profil yukarıda zorunlu) jwt_tenant_id() kiracısını yazar.
  -- DO UPDATE ... WHERE, yukarıdaki okuma ile bu yazma arasında başka kiracının satırının doğmasına karşı yarışı kapatır:
  -- etkilenen satır 0 ise reddedilir.
  insert into public.user_profiles as up (id, role, tenant_id) values (user_id, new_role, public.jwt_tenant_id())
  on conflict (id) do update set role = excluded.role, updated_at = now()
    where coalesce(auth.role(), '') = 'service_role' or up.tenant_id = public.jwt_tenant_id();
  get diagnostics v_etkilenen = row_count;
  if v_etkilenen = 0 then
    raise exception 'not authorized';
  end if;

  return true;
end;
$function$
;
alter policy admin_audit_log_insert_v2 on public.admin_audit_log with check (((tenant_id = jwt_tenant_id()) AND is_admin_user() AND (actor = ( SELECT auth.uid() AS uid))));
alter policy admin_audit_log_select_v2 on public.admin_audit_log using (((tenant_id = jwt_tenant_id()) AND is_admin_user()));
alter policy admins_read_client_errors on public.client_errors using (is_admin_user());
alter policy admins_read_error_groups on public.error_groups using (is_admin_user());
alter policy error_groups_update_admin on public.error_groups using (is_admin_user()) with check (is_admin_user());
alter policy order_invoices_admin_insert on public.order_invoices with check (is_admin_user());
alter policy order_invoices_admin_select on public.order_invoices using (is_admin_user());
alter policy order_refund_events_admin_select on public.order_refund_events using (((tenant_id = jwt_tenant_id()) AND is_admin_user()));
alter policy returns_webhook_events_admin_select on public.returns_webhook_events using (((tenant_id = jwt_tenant_id()) AND is_admin_user()));
alter policy shipping_email_events_admin_select on public.shipping_email_events using (((tenant_id = jwt_tenant_id()) AND is_admin_user()));
alter policy shipping_webhook_events_admin_select on public.shipping_webhook_events using (((tenant_id = jwt_tenant_id()) AND is_admin_user()));
alter policy user_profiles_delete_policy on public.user_profiles using (((tenant_id = jwt_tenant_id()) AND is_admin_claim()));
alter policy user_profiles_insert_policy on public.user_profiles with check (((tenant_id = jwt_tenant_id()) AND ((id = ( SELECT auth.uid() AS uid)) OR is_admin_claim())));
alter policy user_profiles_select_policy on public.user_profiles using (((tenant_id = ( SELECT jwt_tenant_id() AS jwt_tenant_id)) AND ((id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_admin_claim() AS is_admin_claim))));
alter policy user_profiles_update_policy on public.user_profiles using (((tenant_id = jwt_tenant_id()) AND ((id = ( SELECT auth.uid() AS uid)) OR is_admin_claim()))) with check (((tenant_id = jwt_tenant_id()) AND ((id = ( SELECT auth.uid() AS uid)) OR is_admin_claim())));
CREATE OR REPLACE FUNCTION public.is_admin_claim()
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  claims jsonb;
  user_role text;
BEGIN
  -- service_role tüm kontrolleri atlar (is_admin_user ile aynı davranış).
  IF auth.role() = 'service_role' THEN
    RETURN TRUE;
  END IF;

  claims := nullif(current_setting('request.jwt.claims', true), '')::jsonb;
  IF claims IS NULL THEN
    -- JWT yok (tetik/betik bağlamı): claim-only okuyucu TABLOYA DÜŞMEZ — düşerse döngü geri gelir.
    -- Bu bağlamda yetki kararı zaten `is_admin_user()`ın işi, o değişmedi.
    RETURN FALSE;
  END IF;

  -- YALNIZ hook kaynaklı dallar. `user_metadata` BİLEREK YOK — kullanıcı yazabilir
  -- (CLAUDE.md kural 12). Bu satırı eklemek INV-AUTH-ROLE R1'i kırar.
  user_role := COALESCE(
    claims ->> 'user_role',
    claims -> 'app_metadata' ->> 'user_role'
  );

  -- ⚠COALESCE ŞART: `NULL IN (...)` NULL döner. Claim varken `user_role` yoksa fonksiyon NULL
  -- döndürüyordu (2026-09-18 gölgede ölçüldü). Politika bağlamında NULL "izin yok" gibi davranır,
  -- yani zararsız görünür; ama fonksiyon üçlü mantık döndürdüğü an her yeni çağıran yerde
  -- "false mı null mı" sorusu yeniden doğar. Karar mercii üç değerli olmaz.
  RETURN COALESCE(user_role IN ('admin', 'super_admin'), FALSE);
END;
$function$
;
drop trigger if exists trg_user_profiles_silme_korumasi on public.user_profiles;
drop function if exists public.user_profiles_silme_korumasi();
grant insert, update, delete on public.user_profiles to authenticated;
grant insert, update, delete on public.user_profiles to anon;
grant truncate on public.user_profiles to service_role;
commit;
