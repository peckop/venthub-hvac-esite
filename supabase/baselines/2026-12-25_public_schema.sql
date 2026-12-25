


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


CREATE SCHEMA IF NOT EXISTS "archive_pre_kademe2";


ALTER SCHEMA "archive_pre_kademe2" OWNER TO "postgres";


COMMENT ON SCHEMA "archive_pre_kademe2" IS 'Kademe-2 öncesi (2026-08-11) legacy ürün/sipariş anlık görüntüsü. Salt-arşiv; API''ye açık değil. Fiyat motoru çapraz-kontrolünden sonra düşürülebilir.';



CREATE EXTENSION IF NOT EXISTS "pg_cron" WITH SCHEMA "pg_catalog";






CREATE EXTENSION IF NOT EXISTS "pg_net" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "pgroonga" WITH SCHEMA "extensions";






COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE EXTENSION IF NOT EXISTS "fuzzystrmatch" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "hypopg" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "index_advisor" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "pg_stat_statements" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "pg_trgm" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "supabase_vault" WITH SCHEMA "vault";






CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA "extensions";






CREATE TYPE "public"."contact_department" AS ENUM (
    'sales',
    'support',
    'consulting'
);


ALTER TYPE "public"."contact_department" OWNER TO "postgres";


CREATE TYPE "public"."contact_status" AS ENUM (
    'new',
    'read',
    'archived'
);


ALTER TYPE "public"."contact_status" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."_normalize_rls_expr"("expr" "text") RETURNS "text"
    LANGUAGE "plpgsql" IMMUTABLE
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  s text;
BEGIN
  IF expr IS NULL THEN RETURN NULL; END IF;
  s := expr;

  -- unwrap existing wrappers
  s := replace(s, '(select auth.uid())', 'auth.uid()');
  s := replace(s, '(SELECT auth.uid())', 'auth.uid()');
  s := replace(s, '(select auth.role())', 'auth.role()');
  s := replace(s, '(SELECT auth.role())', 'auth.role()');
  s := replace(s, '(select auth.jwt())', 'auth.jwt()');
  s := replace(s, '(SELECT auth.jwt())', 'auth.jwt()');
  s := replace(s, '(select public.jwt_role())', 'public.jwt_role()');
  s := replace(s, '(SELECT public.jwt_role())', 'public.jwt_role()');
  s := replace(s, '(select current_setting(''request.jwt.claims''))', 'current_setting(''request.jwt.claims'')');
  s := replace(s, '(SELECT current_setting(''request.jwt.claims''))', 'current_setting(''request.jwt.claims'')');

  -- normalize current_setting variants
  s := replace(s, 'current_setting(''request.jwt.claims''::text, true)', 'current_setting(''request.jwt.claims'')');
  s := replace(s, 'current_setting(''request.jwt.claims''::text,true)', 'current_setting(''request.jwt.claims'')');
  s := replace(s, 'current_setting(''request.jwt.claims''::text, FALSE)', 'current_setting(''request.jwt.claims'')');
  s := replace(s, 'current_setting(''request.jwt.claims''::text,FALSE)', 'current_setting(''request.jwt.claims'')');
  s := replace(s, 'current_setting(''request.jwt.claims'', true)', 'current_setting(''request.jwt.claims'')');
  s := replace(s, 'current_setting(''request.jwt.claims'',true)', 'current_setting(''request.jwt.claims'')');
  s := replace(s, 'current_setting(''request.jwt.claims'', FALSE)', 'current_setting(''request.jwt.claims'')');
  s := replace(s, 'current_setting(''request.jwt.claims'',FALSE)', 'current_setting(''request.jwt.claims'')');

  -- re-wrap
  s := replace(s, 'auth.uid()', '(select auth.uid())');
  s := replace(s, 'auth.role()', '(select auth.role())');
  s := replace(s, 'auth.jwt()', '(select auth.jwt())');
  s := replace(s, 'public.jwt_role()', '(select public.jwt_role())');
  s := replace(s, 'current_setting(''request.jwt.claims'')', '(select current_setting(''request.jwt.claims''))');

  RETURN s;
END
$$;


ALTER FUNCTION "public"."_normalize_rls_expr"("expr" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."_quote_published_enqueue"("p_quote_id" "uuid", "p_zorunlu" boolean) RETURNS boolean
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public', 'pg_temp'
    AS $$
declare
  v_bayrak text;
  v_url    text;
  v_sir    text;
  v_govde  jsonb;
  v_olay   text;
  v_zaman  text;
  v_imza   text;
begin
  select decrypted_secret into v_bayrak from vault.decrypted_secrets
   where name = 'quote_published_webhook_enabled' limit 1;
  if v_bayrak is distinct from 'on' then
    if p_zorunlu then
      raise exception 'yayim e-postasi kapali (quote_published_webhook_enabled != on) — gonderilmedi'
        using errcode = 'P0001';
    end if;
    raise warning '[_quote_published_enqueue] bayrak kapali — yayim bildirimi ATLANDI, teklif %', p_quote_id;
    return false;
  end if;

  select decrypted_secret into v_sir from vault.decrypted_secrets where name = 'quote_webhook_secret' limit 1;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'quote_webhook_url' limit 1;
  if coalesce(v_sir, '') = '' or coalesce(v_url, '') = '' then
    if p_zorunlu then
      raise exception 'Vault kaydi eksik (quote_webhook_secret/url) — gonderilmedi' using errcode = 'P0001';
    end if;
    raise warning '[_quote_published_enqueue] Vault kaydi eksik — bildirim ATLANDI, teklif %', p_quote_id;
    return false;
  end if;

  -- Gövde YALNIZ olay + kimlik: kişisel veri taşımaz, Edge satırı kendisi okur.
  -- search_path'te extensions yok: hmac şema-nitelikli çağrılır.
  v_govde := jsonb_build_object('event', 'quote_published', 'quote_id', p_quote_id);
  v_olay := gen_random_uuid()::text;
  v_zaman := (extract(epoch from now()) * 1000)::bigint::text;
  v_imza := encode(
    extensions.hmac(v_zaman || '.' || v_olay || '.' || v_govde::text, v_sir, 'sha256'),
    'base64'
  );

  perform net.http_post(
    url := v_url,
    body := v_govde,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-signature', v_imza,
      'x-timestamp', v_zaman,
      'x-event-id', v_olay
    ),
    timeout_milliseconds := 5000
  );
  return true;
end;
$$;


ALTER FUNCTION "public"."_quote_published_enqueue"("p_quote_id" "uuid", "p_zorunlu" boolean) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."adjust_stock"("p_product_id" "uuid", "p_delta" integer, "p_reason" "text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog, public'
    AS $$
DECLARE
  v_tenant uuid;
BEGIN
  IF NOT (COALESCE(auth.role(), '') = 'service_role' OR EXISTS (
    SELECT 1 FROM public.user_profiles up
    WHERE up.id = auth.uid() 
      AND up.role IN ('super_admin', 'admin', 'warehouse', 'moderator', 'super_admin', 'moderator')
  )) THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  -- ALT-136 (kural 12) kiracı kapısı: rol kapısı kiracıyı bilmez. Ürün çağıranın kiracısına ait değilse (ya da yoksa)
  -- çağrı reddedilir; hangisi olduğu sızdırılmaz. service_role sunucu tarafıdır, kapsam dışı
  -- (process_goods_receipt ile aynı desen). Hareket satırı kiracıyı ÜRÜNDEN alır (sütun varsayılanı değil).
  -- service_role + ürün yok: v_tenant NULL olur, INSERT NOT NULL ihlaliyle düşer (eskiden FK ihlaliyle düşüyordu).
  SELECT p.tenant_id INTO v_tenant FROM public.products p WHERE p.id = p_product_id;
  IF COALESCE(auth.role(), '') <> 'service_role'
     AND v_tenant IS DISTINCT FROM public.jwt_tenant_id() THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  UPDATE public.products 
  SET stock_qty = GREATEST(0, COALESCE(stock_qty, 0) + p_delta)
  WHERE id = p_product_id;
  
  INSERT INTO public.inventory_movements (product_id, delta, reason, tenant_id) 
  VALUES (p_product_id, p_delta, COALESCE(p_reason, 'adjust'), v_tenant);
END;
$$;


ALTER FUNCTION "public"."adjust_stock"("p_product_id" "uuid", "p_delta" integer, "p_reason" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."adjust_stock"("p_product_id" "uuid", "p_delta" integer, "p_reason" "text", "p_batch_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog, public'
    AS $$
DECLARE
  v_tenant uuid;
BEGIN
  IF NOT (COALESCE(auth.role(), '') = 'service_role' OR EXISTS (
    SELECT 1 FROM public.user_profiles up
    WHERE up.id = auth.uid() 
      AND up.role IN ('super_admin', 'admin', 'warehouse', 'moderator', 'super_admin', 'moderator')
  )) THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  -- ALT-136 (kural 12) kiracı kapısı: rol kapısı kiracıyı bilmez. Ürün çağıranın kiracısına ait değilse (ya da yoksa)
  -- çağrı reddedilir; hangisi olduğu sızdırılmaz. service_role sunucu tarafıdır, kapsam dışı
  -- (process_goods_receipt ile aynı desen). Hareket satırı kiracıyı ÜRÜNDEN alır (sütun varsayılanı değil).
  -- service_role + ürün yok: v_tenant NULL olur, INSERT NOT NULL ihlaliyle düşer (eskiden FK ihlaliyle düşüyordu).
  SELECT p.tenant_id INTO v_tenant FROM public.products p WHERE p.id = p_product_id;
  IF COALESCE(auth.role(), '') <> 'service_role'
     AND v_tenant IS DISTINCT FROM public.jwt_tenant_id() THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  UPDATE public.products 
  SET stock_qty = GREATEST(0, COALESCE(stock_qty, 0) + p_delta)
  WHERE id = p_product_id;

  INSERT INTO public.inventory_movements (product_id, delta, reason, batch_id, tenant_id)
  VALUES (p_product_id, p_delta, COALESCE(p_reason, 'adjust'), p_batch_id, v_tenant);
END;
$$;


ALTER FUNCTION "public"."adjust_stock"("p_product_id" "uuid", "p_delta" integer, "p_reason" "text", "p_batch_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."adjust_stock_v2"("p_product_id" "uuid", "p_delta" integer) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_catalog'
    AS $$
BEGIN
    UPDATE public.products
    SET stock_qty = COALESCE(stock_qty, 0) + p_delta,
        updated_at = NOW()
    WHERE id = p_product_id;
END;
$$;


ALTER FUNCTION "public"."adjust_stock_v2"("p_product_id" "uuid", "p_delta" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_audit_log_cagiran_kapisi"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
  if new.cagiran_kaynak is not null
     and (tg_op = 'INSERT' or new.cagiran_kaynak is distinct from old.cagiran_kaynak)
     and new.cagiran_kaynak is distinct from nullif(current_setting('katalog.cagiran', true), '') then
    raise exception 'admin_audit_log.cagiran_kaynak yalnız katalog_yukle tarafından yazılır' using errcode = '42501';
  end if;
  return new;
end
$$;


ALTER FUNCTION "public"."admin_audit_log_cagiran_kapisi"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_iade_detay"("p_id" "uuid") RETURNS TABLE("id" "uuid", "user_id" "uuid", "order_id" "uuid", "status" "text", "reason" "text", "description" "text", "refund_amount" numeric, "admin_notes" "text", "requested_at" timestamp with time zone, "approved_at" timestamp with time zone, "processed_at" timestamp with time zone, "completed_at" timestamp with time zone, "created_at" timestamp with time zone, "updated_at" timestamp with time zone)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_kiraci uuid := public.panel_yonetici_kiracisi();
begin
  if v_kiraci is null then
    raise exception 'yetkisiz' using errcode = '42501';
  end if;
  return query
    select r.id, r.user_id, r.order_id, r.status, r.reason, r.description, r.refund_amount, r.admin_notes,
           r.requested_at, r.approved_at, r.processed_at, r.completed_at, r.created_at, r.updated_at
      from public.venthub_returns r
     where r.id = p_id and r.tenant_id = v_kiraci;
end
$$;


ALTER FUNCTION "public"."admin_iade_detay"("p_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."admin_iade_detay"("p_id" "uuid") IS 'ALT-442 A1: yönetici iade detayı (tutar ve yönetici notu dahil); başka kiracının kaydı boş döner.';



CREATE OR REPLACE FUNCTION "public"."admin_iade_listesi"("p_durum" "text" DEFAULT NULL::"text", "p_limit" integer DEFAULT 50, "p_offset" integer DEFAULT 0) RETURNS TABLE("id" "uuid", "user_id" "uuid", "order_id" "uuid", "status" "text", "reason" "text", "description" "text", "refund_amount" numeric, "admin_notes" "text", "requested_at" timestamp with time zone, "approved_at" timestamp with time zone, "processed_at" timestamp with time zone, "completed_at" timestamp with time zone, "created_at" timestamp with time zone, "updated_at" timestamp with time zone, "toplam" bigint)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_kiraci uuid := public.panel_yonetici_kiracisi();
begin
  if v_kiraci is null then
    raise exception 'yetkisiz' using errcode = '42501';
  end if;
  if p_durum is not null and p_durum not in ('requested', 'approved', 'rejected', 'in_transit', 'received', 'refunded', 'cancelled') then
    raise exception 'gecersiz_durum' using errcode = '22023';
  end if;
  return query
    select r.id, r.user_id, r.order_id, r.status, r.reason, r.description, r.refund_amount, r.admin_notes,
           r.requested_at, r.approved_at, r.processed_at, r.completed_at, r.created_at, r.updated_at,
           count(*) over () as toplam
      from public.venthub_returns r
     where r.tenant_id = v_kiraci
       and (p_durum is null or r.status = p_durum)
     order by r.requested_at desc, r.id
     limit least(greatest(coalesce(p_limit, 50), 1), 200)
    offset greatest(coalesce(p_offset, 0), 0);
end
$$;


ALTER FUNCTION "public"."admin_iade_listesi"("p_durum" "text", "p_limit" integer, "p_offset" integer) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."admin_iade_listesi"("p_durum" "text", "p_limit" integer, "p_offset" integer) IS 'ALT-442 A1: yönetici (admin/super_admin) iade listesi; refund_amount ve admin_notes dahil. Kiracı canlı profil rolünden. Kolon izni AÇILMAZ (müşteri kendi iadesinin iç notunu okurdu).';



CREATE OR REPLACE FUNCTION "public"."admin_kupon_gecmisi"("p_kupon_kodu" "text" DEFAULT NULL::"text", "p_limit" integer DEFAULT 50, "p_offset" integer DEFAULT 0) RETURNS TABLE("id" "uuid", "at" timestamp with time zone, "actor" "uuid", "row_pk" "text", "action" "text", "before" "jsonb", "after" "jsonb", "comment" "text", "toplam" bigint)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_kiraci uuid := public.panel_yonetici_kiracisi();
  v_id text;
  -- Panelin gerçekten yazdığı anahtarlar (CouponsTableBody): oluşturma {code,type,value}; aç/kapat {is_active}; toplu {is_active,ids}.
  -- Başka anahtar ekrana DÖNMEZ (ileride denetim tetiği tam satır yazarsa created_by/tenant_id sızmasın).
  v_izinli constant text[] := array['code', 'type', 'value', 'is_active', 'ids'];
begin
  if v_kiraci is null then
    raise exception 'yetkisiz' using errcode = '42501';
  end if;
  -- Kupon koduyla süzme: gerçek denetim satırları kodu taşımaz (tekil aç/kapat row_pk = kupon id, toplu aç/kapat after.ids), bu yüzden
  -- kod ÖNCE kendi kiracısının kuponundan id'ye çözülür.
  if p_kupon_kodu is not null then
    select c.id::text into v_id from public.coupons c where c.tenant_id = v_kiraci and c.code = p_kupon_kodu limit 1;
  end if;
  return query
    select a.id, a.at, a.actor, a.row_pk, a.action,
           case when jsonb_typeof(a.before) = 'object'
                then (select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) from jsonb_each(a.before) e where e.key = any (v_izinli)) end,
           case when jsonb_typeof(a.after) = 'object'
                then (select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) from jsonb_each(a.after) e where e.key = any (v_izinli)) end,
           a.comment,
           count(*) over () as toplam
      from public.admin_audit_log a
     where a.tenant_id = v_kiraci
       and a.table_name = 'coupons'
       and (p_kupon_kodu is null
            or a.row_pk = p_kupon_kodu
            or (v_id is not null and a.row_pk = v_id)
            or a.after ->> 'code' = p_kupon_kodu
            or a.before ->> 'code' = p_kupon_kodu
            or (v_id is not null and jsonb_typeof(a.after -> 'ids') = 'array' and (a.after -> 'ids') ? v_id))
     order by a.at desc, a.id
     limit least(greatest(coalesce(p_limit, 50), 1), 200)
    offset greatest(coalesce(p_offset, 0), 0);
end
$$;


ALTER FUNCTION "public"."admin_kupon_gecmisi"("p_kupon_kodu" "text", "p_limit" integer, "p_offset" integer) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."admin_kupon_gecmisi"("p_kupon_kodu" "text", "p_limit" integer, "p_offset" integer) IS 'ALT-442 A1: kupon değişiklik geçmişi (admin_audit_log, yalnız table_name=coupons). Yeni tablo yok; yönetici kapılı, kiracı canlı profilden.';



CREATE OR REPLACE FUNCTION "public"."admin_list_all_users"() RETURNS TABLE("id" "uuid", "email" "text", "full_name" "text", "phone" "text", "role" "text", "created_at" timestamp with time zone, "updated_at" timestamp with time zone)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
  -- Authorization: yalnız admin ve super_admin (ALT-145 karne Y4: moderator çıkarıldı).
  IF NOT EXISTS (
    SELECT 1 FROM public.user_profiles up
    WHERE up.id = auth.uid() AND up.role IN ('admin','super_admin')
  ) THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  RETURN QUERY
  SELECT u.id,
         (u.email)::text        AS email,
         (up.full_name)::text   AS full_name,
         (up.phone)::text       AS phone,
         COALESCE((up.role)::text, 'user') AS role,
         COALESCE(up.created_at, u.created_at) AS created_at,
         COALESCE(up.updated_at, u.updated_at) AS updated_at
  FROM auth.users u
  LEFT JOIN public.user_profiles up ON up.id = u.id
  -- ALT-136 (kural 12) kiracı süzgeci: yalnız çağıranın kiracısındaki profiller. Profili olmayan auth.users satırı
  -- (LEFT JOIN, up NULL) kiracısı bilinemediği için LİSTELENMEZ: kiracısı bilinmeyen satırı yönetici listesine
  -- koymak başka kiracının e-postasını sızdırma riskidir. Her kayıt trg_handle_new_user_profile ile profil alır;
  -- profilsiz satır istisnadır ve bu listede görünmemesi bilinçli bir kayıptır (yönetim ekranı ona ulaşamaz).
  WHERE up.tenant_id = public.jwt_tenant_id()
  ORDER BY COALESCE(up.created_at, u.created_at) DESC;
END;
$$;


ALTER FUNCTION "public"."admin_list_all_users"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_list_users"() RETURNS TABLE("id" "uuid", "email" "text", "full_name" "text", "phone" "text", "role" "text", "created_at" timestamp with time zone, "updated_at" timestamp with time zone)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
  -- Authorization: yalnız admin ve super_admin (ALT-136: moderator ÇAĞIRAN olarak çıkarıldı; personelin e-postasını
  -- ve telefonunu açıyordu, moderator'ün /admin/users rotası yok: src/lib/rbac.ts).
  IF NOT EXISTS (
    SELECT 1 FROM public.user_profiles up
    WHERE up.id = auth.uid() AND up.role IN ('admin','super_admin')
  ) THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  RETURN QUERY
  SELECT u.id,
         (u.email)::text        AS email,
         (up.full_name)::text   AS full_name,
         (up.phone)::text       AS phone,
         (up.role)::text        AS role,
         up.created_at,
         up.updated_at
  FROM auth.users u
  LEFT JOIN public.user_profiles up ON up.id = u.id
  -- Satır ÖZNESİ: personel rolleri (moderator hesapları yöneticinin listesinde görünmeye DEVAM eder; yoksa
  -- yönetici onların rolünü düşüremez). Çağıran kapısından ayrıdır.
  WHERE up.role IN ('admin','moderator','super_admin')
    -- ALT-136 (kural 12) kiracı süzgeci: yalnız çağıranın kiracısındaki personel.
    AND up.tenant_id = public.jwt_tenant_id()
  ORDER BY up.created_at DESC;
END;
$$;


ALTER FUNCTION "public"."admin_list_users"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_publish_quote"("p_quote_id" "uuid", "p_valid_until" timestamp with time zone, "p_currency" "text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $_$
declare
  v_tenant   uuid := public.jwt_tenant_id();
  v_currency text := upper(trim(coalesce(p_currency, '')));
  v_before   jsonb;
  v_no       text;
  v_sent     timestamptz;
  v_toplam   numeric;
begin
  if not public.is_admin_user() then
    raise exception 'yetkisiz: teklif yayimlama admin gerektirir'
      using errcode = '42501';
  end if;

  if v_currency !~ '^[A-Z]{3}$' then
    raise exception 'gecersiz para birimi: % (uc harfli ISO kodu bekleniyor)', p_currency
      using errcode = 'P0001';
  end if;

  -- Cetvel §6: "gelecekte olsun" NOT NULL'dan daha sıkı ve bilerek eklendi.
  if p_valid_until is null or p_valid_until <= now() then
    raise exception 'gecersiz gecerlilik tarihi: gelecekte bir zaman olmali'
      using errcode = 'P0001';
  end if;

  -- Tenant süzgeci OKUMADA da uygulanır (DEFINER RLS'i atlar).
  select to_jsonb(q) into v_before
  from public.venthub_quotes q
  where q.id = p_quote_id and q.tenant_id = v_tenant;

  if v_before is null then
    raise exception 'teklif bulunamadi ya da baska bir kiraciya ait'
      using errcode = 'P0001';
  end if;

  if v_before ->> 'status' is distinct from 'draft' then
    raise exception 'yayim yalniz taslak tekliften yapilir (mevcut durum: %)',
      v_before ->> 'status'
      using errcode = 'P0001';
  end if;

  -- ÜÇÜ TEK İFADEDE: yayım kapısı satırın SON hâline bakar. Numara/damga/toplam BEFORE tetiğinden
  -- (trg_stamp_quote_published) gelir; RETURNING tetiğin yazdığı son hâli okur.
  update public.venthub_quotes
     set status      = 'quoted',
         valid_until = p_valid_until,
         currency    = v_currency
   where id = p_quote_id and tenant_id = v_tenant
  returning quote_no, sent_at, total_amount into v_no, v_sent, v_toplam;

  if not found then
    raise exception 'yayim yazilamadi (satir eslesmedi)' using errcode = 'P0001';
  end if;

  -- DENETİM GÖVDEDE, yazmayla AYNI transaction'da (CLAUDE.md #11).
  insert into public.admin_audit_log
    (actor, table_name, row_pk, action, before, after, comment, tenant_id)
  values (
    auth.uid(),
    'venthub_quotes',
    p_quote_id::text,
    'UPDATE',
    jsonb_build_object(
      'status',       v_before ->> 'status',
      'valid_until',  v_before ->> 'valid_until',
      'currency',     v_before ->> 'currency',
      'quote_no',     v_before ->> 'quote_no',
      'sent_at',      v_before ->> 'sent_at',
      'total_amount', v_before ->> 'total_amount'
    ),
    jsonb_build_object(
      'status',       'quoted',
      'valid_until',  p_valid_until,
      'currency',     v_currency,
      'quote_no',     v_no,
      'sent_at',      v_sent,
      'total_amount', v_toplam
    ),
    'admin_publish_quote',
    v_tenant
  );
end;
$_$;


ALTER FUNCTION "public"."admin_publish_quote"("p_quote_id" "uuid", "p_valid_until" timestamp with time zone, "p_currency" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."admin_publish_quote"("p_quote_id" "uuid", "p_valid_until" timestamp with time zone, "p_currency" "text") IS 'REC-54/E5 Faz 1: taslak teklifi yayimlar (draft -> quoted). Uc alani TEK ifadede yazar cunku yayim kapisi satirin son haline bakar. Yetki gövdede, denetim ayni transaction''da.';



CREATE OR REPLACE FUNCTION "public"."admin_resend_quote_published"("p_quote_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
declare
  v_tenant uuid := public.jwt_tenant_id();
  v_durum  text;
  v_gitti  timestamptz;
begin
  if not public.is_admin_user() then
    raise exception 'yetkisiz: yeniden gonderim admin gerektirir' using errcode = '42501';
  end if;

  -- Satır kilidi: eşzamanlı iki çağrı sıraya girer, tavan kontrolü ikisinde de doğru okur.
  select status, published_email_sent_at into v_durum, v_gitti
    from public.venthub_quotes
   where id = p_quote_id and tenant_id = v_tenant
     for update;

  if v_durum is null then
    raise exception 'teklif bulunamadi ya da baska bir kiraciya ait' using errcode = 'P0001';
  end if;
  if v_durum <> 'quoted' then
    raise exception 'yeniden gonderim yalniz yayimlanmis teklife (mevcut durum: %)', v_durum using errcode = 'P0001';
  end if;
  if v_gitti is not null then
    raise exception 'yayim e-postasi zaten gonderildi (%)', v_gitti using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.admin_audit_log
     where row_pk = p_quote_id::text
       and comment = 'admin_resend_quote_published'
       and at > now() - interval '15 minutes'
  ) then
    raise exception 'ayni teklif icin 15 dakika icinde ikinci yeniden gonderim reddedildi' using errcode = 'P0001';
  end if;

  -- Bayrak kapalıysa HATA (admin "gitti" sanmasın).
  perform public._quote_published_enqueue(p_quote_id, true);

  insert into public.admin_audit_log
    (actor, table_name, row_pk, action, before, after, comment, tenant_id)
  values (
    auth.uid(), 'venthub_quotes', p_quote_id::text, 'UPDATE',
    jsonb_build_object('published_email_sent_at', null),
    jsonb_build_object('yeniden_gonderim', 'kuyruga_alindi'),
    'admin_resend_quote_published', v_tenant
  );
end;
$$;


ALTER FUNCTION "public"."admin_resend_quote_published"("p_quote_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_search_products"("p_q" "text", "p_limit" integer DEFAULT 50, "p_offset" integer DEFAULT 0, "p_category_id" "uuid" DEFAULT NULL::"uuid") RETURNS TABLE("id" "uuid", "name" "text", "sku" "text", "model_code" "text", "brand" "text", "status" "text", "category_id" "uuid", "price" numeric, "purchase_price" numeric, "stock_qty" integer, "low_stock_threshold" integer, "is_featured" boolean, "slug" "text", "rank" real, "total_count" bigint)
    LANGUAGE "plpgsql" STABLE
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
declare
  v_limit int;
  v_offset int;
  v_tsq tsquery;
  v_raw text;
  v_raw_wildcard text;
begin
  v_limit  := least(greatest(p_limit, 1), 200);
  v_offset := greatest(p_offset, 0);
  v_raw    := coalesce(trim(p_q), '');
  v_raw_wildcard := replace(v_raw, ' ', '%');

  -- Empty query → return empty (caller should use normal Supabase query)
  if v_raw = '' then
    return;
  end if;

  v_tsq := plainto_tsquery('turkish', v_raw);

  return query
  with matched as (
    select
      p.id, p.name, p.sku, p.model_code, p.brand,
      p.status, p.category_id, p.price,
      -- REC-140 Faz 2-DB: products.purchase_price DEĞİL, product_costs (RLS: yalnız admin; diğeri NULL).
      c.purchase_price,
      p.stock_qty, p.low_stock_threshold, p.is_featured, p.slug,
      ts_rank(
        to_tsvector('turkish',
          coalesce(p.name,'') || ' ' ||
          coalesce(p.model_code,'') || ' ' ||
          coalesce(p.sku,'') || ' ' ||
          coalesce(p.brand,'') || ' ' ||
          coalesce(p.description_i18n->>'tr','') || ' ' ||
          coalesce(p.technical_specs::text,'')
        ),
        v_tsq
      ) as rank
    from public.products p
    left join public.product_costs c on c.product_id = p.id
    where (
      p.name ilike '%' || v_raw_wildcard || '%'
      or p.model_code ilike '%' || v_raw_wildcard || '%'
      or p.sku ilike '%' || v_raw_wildcard || '%'
      or p.brand ilike '%' || v_raw_wildcard || '%'
      or p.slug ilike '%' || v_raw_wildcard || '%'
      or p.technical_specs::text ilike '%' || v_raw || '%'
      or to_tsvector('turkish',
           coalesce(p.name,'') || ' ' ||
           coalesce(p.model_code,'') || ' ' ||
           coalesce(p.sku,'') || ' ' ||
           coalesce(p.brand,'') || ' ' ||
           coalesce(p.description_i18n->>'tr','') || ' ' ||
           coalesce(p.technical_specs::text,'')
         ) @@ v_tsq
    )
    and (p_category_id is null or p.category_id = p_category_id)
  )
  select
    m.id, m.name, m.sku, m.model_code, m.brand,
    m.status, m.category_id, m.price, m.purchase_price,
    m.stock_qty, m.low_stock_threshold, m.is_featured, m.slug,
    m.rank,
    count(*) over() as total_count
  from matched m
  order by m.rank desc nulls last, m.name asc
  limit v_limit
  offset v_offset;
end;
$$;


ALTER FUNCTION "public"."admin_search_products"("p_q" "text", "p_limit" integer, "p_offset" integer, "p_category_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."anonymize_user_personal_data"("p_user_id" "uuid", "p_request_id" "uuid" DEFAULT NULL::"uuid", "p_dry_run" boolean DEFAULT true) RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  v_retention_years int := 10;   -- VUK/TTK · legal.ts retentionOrders ile aynı olmalı
  v_cutoff timestamptz := now() - make_interval(years => v_retention_years);
  v_email text;
  v_rapor jsonb;
  v_saklanan int;
  v_anonim_siparis int;
  v_anonim_yazilan bigint;
  v_adres int; v_fatura_profil int; v_sepet int; v_proje int; v_sihirbaz int; v_iletisim int;
  v_erp jsonb;                   -- ALT-307 ERP-1b: erp_kvkk_temizle sayıları
  v_hedef_kiraci uuid;           -- ALT-355: hedef kullanıcının profil kiracısı (profil yoksa null)
  v_cagiran_kiraci uuid := public.jwt_tenant_id();   -- ALT-355: çağıranın kiracısı (service_role ve claim yoksa varsayılan kiracı)
begin
  if p_user_id is null then
    raise exception 'p_user_id zorunlu';
  end if;
  -- O1: NULL p_dry_run ESKİDEN YAZIYORDU (`if p_dry_run then return` NULL'da düşer). Davranış genişlemesi BİLEREK: NULL artık 22023 ile reddedilir, yazmaz.
  if p_dry_run is null then
    raise exception 'anonymize_user_personal_data: p_dry_run NULL olamaz (true ya da false verin)' using errcode = '22023';
  end if;

  -- Yetki: bu fonksiyon SECURITY DEFINER'dır, kapı gövdededir.
  if not public.is_admin_user() then
    raise exception 'forbidden: yalnız yönetici anonimleştirebilir';
  end if;

  -- ALT-355 (1) KİRACI KAPISI: hedef kullanıcı başka kiracıya aitse ya da başka kiracıda verisi varsa DUR (silme geri alınamaz).
  -- Profil satırı kilitlenir (for update): kapıdan silmeye kadar profil kiracısı değişemez, cari/kullanici_tercih için yeni bağ eklenemez.
  -- Profil yoksa (v_hedef_kiraci null) kapı geçmez: tenant_id taşıyan tablolarda başka kiracıdaki satır aranır.
  -- user_projects'te tenant_id YOK: kiracısı yalnız profilden bilinir; profilsiz kullanıcının projesi varsa kiracısı bilinemez, DUR.
  select tenant_id into v_hedef_kiraci from public.user_profiles where id = p_user_id for update;
  if (v_hedef_kiraci is not null and v_hedef_kiraci is distinct from v_cagiran_kiraci)
     or (v_hedef_kiraci is null and exists (select 1 from public.user_projects where user_id = p_user_id))
     or exists (select 1 from public.venthub_orders        where user_id = p_user_id and tenant_id is distinct from v_cagiran_kiraci)
     or exists (select 1 from public.data_subject_requests where user_id = p_user_id and tenant_id is distinct from v_cagiran_kiraci)
     or exists (select 1 from public.user_addresses        where user_id = p_user_id and tenant_id is distinct from v_cagiran_kiraci)
     or exists (select 1 from public.user_invoice_profiles where user_id = p_user_id and tenant_id is distinct from v_cagiran_kiraci)
     or exists (select 1 from public.shopping_carts        where user_id = p_user_id and tenant_id is distinct from v_cagiran_kiraci)
     or exists (select 1 from public.wizard_selections     where user_id = p_user_id and tenant_id is distinct from v_cagiran_kiraci)
     or exists (select 1 from public.cari                  where kullanici_id = p_user_id and tenant_id is distinct from v_cagiran_kiraci)
     or exists (select 1 from public.kullanici_tercih      where kullanici_id = p_user_id and tenant_id is distinct from v_cagiran_kiraci)
  then
    raise exception 'forbidden: hedef kullanıcı başka kiracıya ait, başka kiracıda verisi var ya da kiracısı bilinemiyor';
  end if;

  -- ALT-355 (2) TALEP EŞLEŞME KAPISI: p_request_id doluysa o talep bu kullanıcıya ve bu kiracıya ait olmalı.
  if p_request_id is not null and not exists (
    select 1 from public.data_subject_requests r
     where r.id = p_request_id and r.user_id = p_user_id and r.tenant_id = v_cagiran_kiraci
  ) then
    raise exception 'forbidden: p_request_id bu kullanıcıya/kiracıya ait değil';
  end if;

  select email into v_email from auth.users where id = p_user_id;

  -- Saklama yükümlülüğü ALTINDAKİ siparişler: ELLENMEZ.
  select count(*) into v_saklanan
  from public.venthub_orders
  where user_id = p_user_id and created_at >= v_cutoff and tenant_id = v_cagiran_kiraci;

  -- Saklama süresi DOLMUŞ siparişler: kişisel alanlar anonimleştirilir; tutar, tarih ve
  -- kalemler KORUNUR — muhasebe gerçeği silinmez, yalnız kişiyle bağı koparılır.
  select count(*) into v_anonim_siparis
  from public.venthub_orders
  where user_id = p_user_id and created_at < v_cutoff and tenant_id = v_cagiran_kiraci;

  select count(*) into v_adres from public.user_addresses where user_id = p_user_id and tenant_id = v_cagiran_kiraci;
  select count(*) into v_fatura_profil from public.user_invoice_profiles where user_id = p_user_id and tenant_id = v_cagiran_kiraci;
  select count(*) into v_sepet from public.shopping_carts where user_id = p_user_id and tenant_id = v_cagiran_kiraci;
  select count(*) into v_proje from public.user_projects where user_id = p_user_id;
  select count(*) into v_sihirbaz from public.wizard_selections where user_id = p_user_id and tenant_id = v_cagiran_kiraci;
  select count(*) into v_iletisim from public.contact_messages
   where v_email is not null and lower(email) = lower(v_email)
     and tenant_id = v_cagiran_kiraci;   -- ALT-355 (3): yalnız çağıran kiracının iletişim mesajları
  -- ALT-307 ERP-1b: ERP kullanıcı bağları (cari.kullanici_id, kullanici_tercih). Yalnız sayar, yazmaz.
  v_erp := public.erp_kvkk_temizle(p_user_id, true);

  v_rapor := jsonb_build_object(
    'user_id', p_user_id,
    'dry_run', p_dry_run,
    'silinen', jsonb_build_object(
      'user_addresses', v_adres,
      'user_invoice_profiles', v_fatura_profil,
      'shopping_carts', v_sepet,
      'user_projects', v_proje,
      'wizard_selections', v_sihirbaz
    ),
    'anonimlestirilen', jsonb_build_object(
      'user_profiles', 1,
      'contact_messages', v_iletisim,
      'venthub_orders', v_anonim_siparis
    ),
    'saklanan', jsonb_build_object(
      'venthub_orders', v_saklanan,
      'sebep', format('VUK/TTK saklama yükümlülüğü — %s yıl', v_retention_years),
      'cutoff', v_cutoff
    )
  );
  -- ALT-307 ERP-1b: rapor eki. cari ticari kayıttır (silinmez): kullanici_id bağı koparılır, anonimleştirme değil.
  v_rapor := jsonb_set(v_rapor, '{silinen,kullanici_tercih}', to_jsonb((v_erp ->> 'kullanici_tercih')::int));
  v_rapor := v_rapor || jsonb_build_object('bag_koparilan', jsonb_build_object('cari_kullanici_id', (v_erp ->> 'cari_kullanici_id')::int));

  if p_dry_run then
    return v_rapor || jsonb_build_object('uygulandi', false);
  end if;

  -- ── Saklama yükümlülüğü OLMAYAN veri: silinir ────────────────────────────
  delete from public.user_addresses where user_id = p_user_id and tenant_id = v_cagiran_kiraci;
  delete from public.user_invoice_profiles where user_id = p_user_id and tenant_id = v_cagiran_kiraci;
  delete from public.shopping_carts where user_id = p_user_id and tenant_id = v_cagiran_kiraci;  -- cart_items CASCADE
  delete from public.user_projects where user_id = p_user_id;
  delete from public.wizard_selections where user_id = p_user_id and tenant_id = v_cagiran_kiraci;
  -- ALT-307 ERP-1b: ERP kullanıcı bağları (aynı işlem; bir ifade düşerse hepsi geri alınır).
  perform public.erp_kvkk_temizle(p_user_id, false);

  -- ── Kalması gereken kayıtlarda kişisel alanlar ────────────────────────────
  update public.user_profiles
     set full_name = null, phone = null, updated_at = now()
   where id = p_user_id and tenant_id = v_cagiran_kiraci;

  if v_email is not null then
    -- `email` ve `name` NOT NULL (2026-08-16'da prod şemasından doğrulandı) — NULL'a
    -- ÇEKİLEMEZ. İlk yazımı `email = null` idi ve migration temiz uygulanırdı; hata
    -- ancak ilk gerçek KVKK talebinde ortaya çıkardı. Bu yüzden kimliksizleştirici
    -- sabit bir değer yazılıyor; satır kimliği ekleniyor ki farklı kişilerin mesajları
    -- aynı adreste birleşip "tek kişi" gibi görünmesin.
    update public.contact_messages
       set name = '[ANONİMLEŞTİRİLDİ]',
           email = 'anonim+' || id::text || '@kvkk.local',
           phone = null,
           ip_address = null
     where lower(email) = lower(v_email)
       and tenant_id = v_cagiran_kiraci;   -- ALT-355 (3)
  end if;

  -- ── Saklama süresi DOLMUŞ siparişler ──────────────────────────────────────
  -- Tek ifade: sipariş UPDATE'i + (O4) eşlik eden kayıtlar aynı kimliklerle kimliksizleşir (veri değiştiren CTE'ler her durumda çalışır).
  with a as (
    update public.venthub_orders
       set customer_name  = '[ANONİMLEŞTİRİLDİ]',
           customer_email = null,
           customer_phone = null,
           shipping_address = jsonb_build_object('anonim', true),
           billing_address  = jsonb_build_object('anonim', true),
           invoice_info     = jsonb_build_object('anonim', true),
           -- STS-86: sipariş satırına eklenen kişisel veri kolonları da temizlenir (ANONIM kapısı: yeni PII kolonu kapsam dışı kalırsa test kırmızı)
           invoice_profile        = null,
           on_bilgi_kopyasi       = null,
           yasal_onay_kaydi       = null,
           checkout_form_url      = null,
           onceki_odeme_tokenlari = '{}',
           -- O4: payment_token silinir; payment_debug İZİN LİSTESİNE iner (iade için gereken kalır); legal_consents istemcinin serbest JSON'u olduğu için silinir
           payment_token          = null,
           payment_debug          = public.payment_debug_izin_listesi(payment_debug),
           legal_consents         = null,
           anonimlestirildi_at    = now(),
           updated_at = now()
     where user_id = p_user_id and created_at < v_cutoff and tenant_id = v_cagiran_kiraci
    returning id
  ), s as (
    update public.misafir_sepet m set istemci_ozeti = null from a where m.siparis_id = a.id and m.tenant_id = v_cagiran_kiraci returning 1
  ), e as (
    update public.order_email_events oe
       set email_to = 'anonim+' || oe.order_id::text || '@kvkk.local', error = null
      from a where oe.order_id = a.id returning 1
  ), h as (
    update public.shipping_email_events se
       set email_to = 'anonim+' || se.order_id::text || '@kvkk.local'
      from a where se.order_id = a.id and se.tenant_id = v_cagiran_kiraci returning 1
  ), rn as (
    update public.refund_attempts ra
       set psp_result = public.payment_debug_izin_listesi(jsonb_build_object('raw', ra.psp_result)) -> 'raw',
           reason = case when ra.reason is null then null else 'anonimlestirildi' end
      from a where ra.order_id = a.id and ra.tenant_id = v_cagiran_kiraci returning 1
  ), nt as (
    update public.order_notes n set note = 'anonimlestirildi'
      from a where n.order_id = a.id and n.tenant_id = v_cagiran_kiraci returning 1
  )
  select count(*) into v_anonim_yazilan from a;

  insert into public.admin_audit_log (actor, table_name, row_pk, action, after, comment, tenant_id)
  values (
    auth.uid(), 'data_subject_requests', coalesce(p_request_id::text, p_user_id::text),
    'anonymize', v_rapor,
    'KVKK anonimleştirme — saklama yükümlülüğü altındaki siparişler korundu',
    v_cagiran_kiraci   -- ALT-355: denetim izi çağıran kiracının
  );

  if p_request_id is not null then
    update public.data_subject_requests
       set status = 'completed',
           completed_at = now(),
           handled_by = auth.uid(),
           retained_data_note = case
             when v_saklanan > 0 then format(
               '%s adet sipariş/fatura kaydı, VUK/TTK %s yıllık saklama yükümlülüğü nedeniyle '
               || 'silinmemiştir. Süre dolduğunda anonimleştirilir.', v_saklanan, v_retention_years)
             else null end,
           updated_at = now()
     where id = p_request_id and user_id = p_user_id and tenant_id = v_cagiran_kiraci;
  end if;

  return v_rapor || jsonb_build_object('uygulandi', true);
end;
$$;


ALTER FUNCTION "public"."anonymize_user_personal_data"("p_user_id" "uuid", "p_request_id" "uuid", "p_dry_run" boolean) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."anonymize_user_personal_data"("p_user_id" "uuid", "p_request_id" "uuid", "p_dry_run" boolean) IS 'KVKK silme talebi: saklama yükümlülüğü olmayan veriyi siler, sipariş/fatura kaydını korur. Varsayılan KURU ÇALIŞMA — uygulamak için p_dry_run => false.';



CREATE OR REPLACE FUNCTION "public"."arama_ad_isabeti"("p_ad_metni" "text", "p_q" "text") RETURNS integer
    LANGUAGE "sql" IMMUTABLE
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
  select count(*)::int
    from unnest(tsvector_to_array(to_tsvector('turkish', public.arama_normalize(p_q)))) k
   where k = any (tsvector_to_array(to_tsvector('turkish', public.arama_normalize(p_ad_metni))))
$$;


ALTER FUNCTION "public"."arama_ad_isabeti"("p_ad_metni" "text", "p_q" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."arama_bulanik_ifade"("p_q" "text") RETURNS "text"
    LANGUAGE "sql" IMMUTABLE
    SET "search_path" TO 'pg_catalog', 'public', 'extensions'
    AS $$
  select string_agg(
    case when length(k) <= 4 or k ~ '[0-9]'
      then 'arama_kelime @ ' || extensions.pgroonga_escape(k)
      else 'fuzzy_search(arama_kelime, ' || extensions.pgroonga_escape(k)
           || ', {"with_transposition": true, "max_distance": '
           || (case when length(k) = 5 then 1 else 2 end) || '})'
    end, ' && ')
  from unnest(public.arama_kelimeler(p_q)) k
$$;


ALTER FUNCTION "public"."arama_bulanik_ifade"("p_q" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."arama_dogrula"("p_govde" "text", "p_q" "text") RETURNS boolean
    LANGUAGE "sql" IMMUTABLE
    SET "search_path" TO 'pg_catalog', 'public', 'extensions'
    AS $$
  select coalesce(bool_and(
    exists (
      select 1 from unnest(string_to_array(p_govde, ' ')) w
      where w <> '' and length(w) >= 3 and length(k) >= 3
        and left(w,3) = left(k,3)
        and extensions.levenshtein(left(w, length(k)), k)
            <= (case when length(k) <= 4 then 0 when length(k) <= 6 then 1 else 2 end)
    )), false)
  from unnest(public.arama_kelimeler(p_q)) k
$$;


ALTER FUNCTION "public"."arama_dogrula"("p_govde" "text", "p_q" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."arama_eslesen_urunler"("p_q" "text") RETURNS TABLE("product_id" "uuid", "basamak" integer)
    LANGUAGE "plpgsql" STABLE
    SET "search_path" TO 'pg_catalog', 'public', 'extensions'
    AS $$
declare
  v_k        text[] := public.arama_kelimeler(p_q);
  v_n        int    := coalesce(array_length(v_k,1), 0);
  v_duzeltme text[];
  v_yeni     text;
  v_var      boolean;
  k          text;
  m          text;
  i          int;
  v_parca    text := '';
  v_sql      text;
  v_esik     int;
  v_sozluk   text;
begin
  if v_n = 0 then return; end if;

  -- BASAMAK 1 — kesin
  return query
    select psi.product_id, 1
      from public.product_search_index psi
     where psi.arama_ek &` public.arama_kesin_ifade(p_q);
  if found then return; end if;

  -- BASAMAK 21 — marka sözlüğü düzeltmesi
  v_duzeltme := '{}'::text[];
  v_var := false;
  foreach k in array v_k loop
    m := public.arama_marka_es(k);
    if m is not null and m <> k then v_var := true; end if;
    v_duzeltme := v_duzeltme || coalesce(m, k);
  end loop;
  if v_var then
    v_yeni := array_to_string(v_duzeltme, ' ');
    return query
      select psi.product_id, 21
        from public.product_search_index psi
       where psi.arama_ek &` public.arama_kesin_ifade(v_yeni);
    if found then return; end if;
  end if;

  -- BASAMAK 22 — genel yazım hatası (aday + doğrulama)
  return query
    select psi.product_id, 22
      from public.product_search_index psi
     where psi.arama_kelime &` public.arama_bulanik_ifade(p_q)
       and public.arama_dogrula(psi.arama_kelime, p_q);
  if found then return; end if;

  -- BASAMAK 23 — bitişik yazım ("jetfan" → "jet fan")
  if v_n = 1 and length(v_k[1]) >= 6 then
    for i in 3..(length(v_k[1]) - 3) loop
      v_yeni := left(v_k[1], i) || ' ' || substr(v_k[1], i + 1);
      return query
        select psi.product_id, 23
          from public.product_search_index psi
         where psi.arama_ek &` public.arama_kesin_ifade(v_yeni);
      if found then return; end if;
    end loop;
  end if;

  -- BASAMAK 24 — katalog sözlüğü düzeltmesi ("kanal tipi fann" → "kanal tipi fan"); URN-166
  v_sozluk := public.arama_sozluk_ifade(p_q);
  if v_sozluk is not null then
    return query
      select psi.product_id, 24
        from public.product_search_index psi
       where psi.arama_ek &` v_sozluk;
    if found then return; end if;
  end if;

  -- BASAMAK 3 — esnek: kelimelerin tamamı değil, çoğu
  -- ⚠UNION ALL + having: `&\`` boolean bağlamda kullanılamadığı için toplama yapılamıyor.
  if v_n >= 2 then
    foreach k in array v_k loop
      v_parca := v_parca || (case when v_parca = '' then '' else ' union all ' end)
        || format('select psi.product_id from public.product_search_index psi where psi.arama_ek &%s %L',
                  '`', 'arama_ek @ ' || extensions.pgroonga_escape(k));
    end loop;
    for v_esik in reverse (v_n - 1) .. greatest(1, (v_n + 1) / 2) loop
      v_sql := format(
        'select t.product_id, 3 from (%s) t group by t.product_id having count(*) >= %s',
        v_parca, v_esik);
      return query execute v_sql;
      if found then return; end if;
    end loop;
  end if;
end;
$$;


ALTER FUNCTION "public"."arama_eslesen_urunler"("p_q" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."arama_govde_kokleri"("p_t" "text") RETURNS "text"[]
    LANGUAGE "sql" IMMUTABLE
    SET "search_path" TO 'pg_catalog', 'public', 'extensions'
    AS $$
  select coalesce(array_agg(x.k order by x.ord), '{}'::text[])
  from (
    select w.ord,
           coalesce(
             (select left(w.kel, length(w.kel) - length(e.ek))
                from unnest(array['larinin','lerinin','larini','lerini','lari','leri','lar','ler',
                                  'inin','unun','nin','nun','si','su','i','u']) with ordinality as e(ek, o)
               where length(w.kel) - length(e.ek) >= 3 and w.kel like '%' || e.ek
               order by e.o
               limit 1),
             w.kel) as k
      from unnest(string_to_array(public.arama_normalize(p_t), ' ')) with ordinality as w(kel, ord)
     where w.kel <> '' and w.kel <> all (array['tipi','ve','ile','type','and','with'])
  ) x
$$;


ALTER FUNCTION "public"."arama_govde_kokleri"("p_t" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."arama_indeksi_tazele"("p_ids" "uuid"[] DEFAULT NULL::"uuid"[]) RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
declare
  v_sayi integer;
begin
  insert into public.product_search_index
    (product_id, tenant_id, search_body, search_document, updated_at)
  select
    p.id,
    p.tenant_id,
    -- search_body: kimlik + açıklama (technical_specs HARİÇ, yukarıda gerekçeli)
    concat_ws(' ',
      p.name,
      p.name_i18n->>'tr',  p.name_i18n->>'en',
      p.model_code, p.sku, p.brand,
      f.name, f.name_i18n->>'tr', f.name_i18n->>'en',
      c.name, sc.name,
      p.description_i18n->>'tr', p.description_i18n->>'en'
    ),
    -- search_document: ağırlıklı. Varsayılan ts_rank dizisi {D,C,B,A}={0.1,0.2,0.4,1.0}.
      setweight(to_tsvector('turkish', coalesce(concat_ws(' ',
        p.name, p.name_i18n->>'tr', p.name_i18n->>'en'), '')), 'A')
   || setweight(to_tsvector('turkish', coalesce(concat_ws(' ',
        p.model_code, p.sku, p.brand), '')), 'B')
   || setweight(to_tsvector('turkish', coalesce(concat_ws(' ',
        f.name, f.name_i18n->>'tr', f.name_i18n->>'en'), '')), 'C')
   || setweight(to_tsvector('turkish', coalesce(concat_ws(' ',
        c.name, sc.name,
        p.description_i18n->>'tr', p.description_i18n->>'en',
        p.technical_specs::text), '')), 'D'),
    now()
  from public.products p
  left join public.product_families f
    on f.id = p.family_id
   and f.deleted_at is null
   and f.tenant_id = p.tenant_id          -- ⛔tenant sınırı (kural 12)
  left join public.categories c
    on c.id = p.category_id
   and c.tenant_id = p.tenant_id          -- ⛔tenant sınırı (kural 12)
  left join public.categories sc
    on sc.id = p.subcategory_id
   and sc.tenant_id = p.tenant_id         -- ⛔tenant sınırı (kural 12)
  where p_ids is null or p.id = any(p_ids)
  on conflict (product_id) do update
    set tenant_id       = excluded.tenant_id,
        search_body     = excluded.search_body,
        search_document = excluded.search_document,
        updated_at      = now();

  get diagnostics v_sayi = row_count;
  return v_sayi;
end;
$$;


ALTER FUNCTION "public"."arama_indeksi_tazele"("p_ids" "uuid"[]) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."arama_indeksi_tazele"("p_ids" "uuid"[]) IS 'REC-340 Adim 2: verilen urunlerin (NULL ise HEPSININ) arama govdesini yeniden uretir. SECURITY DEFINER — tenant siniri JOIN sartinda ELLE yazili (plan section 6).';



CREATE OR REPLACE FUNCTION "public"."arama_kelimeler"("p_q" "text") RETURNS "text"[]
    LANGUAGE "sql" IMMUTABLE
    SET "search_path" TO 'pg_catalog', 'public'
    AS $_$
  with t as (
    select k, o
      from unnest(string_to_array(public.arama_normalize(p_q), ' ')) with ordinality u(k, o)
     where k <> ''
  )
  select coalesce(array_agg(t.k order by t.o), '{}'::text[])
    from t
   where not (t.k = any (array['mm','cm'])
              and exists (select 1 from t t2 where t2.k ~ '^[0-9]+([.,][0-9]+)?$'))
$_$;


ALTER FUNCTION "public"."arama_kelimeler"("p_q" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."arama_kesin_ifade"("p_q" "text") RETURNS "text"
    LANGUAGE "sql" IMMUTABLE
    SET "search_path" TO 'pg_catalog', 'public', 'extensions'
    AS $$
  select string_agg('arama_ek @ ' || extensions.pgroonga_escape(k), ' && ')
  from unnest(public.arama_kelimeler(p_q)) k
$$;


ALTER FUNCTION "public"."arama_kesin_ifade"("p_q" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."arama_kuyrugu_bosalt"("p_tavan" integer DEFAULT 5000) RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
declare
  v_ids   uuid[];
  v_sayi  integer := 0;
begin
  -- Kuyruktan alınan satırlar AYNI işlemde silinir; `for update skip locked` iki cron
  -- koşumunun çakışmasını engeller (pg_cron bir işi gecikirse üst üste binebilir).
  with alinan as (
    delete from public.search_reindex_queue q
     where q.id in (
       select id from public.search_reindex_queue
        order by id
        limit greatest(p_tavan, 1)
        for update skip locked
     )
    returning q.kapsam, q.ref_id
  )
  select array_agg(distinct p.id)
    into v_ids
    from alinan a
    join public.products p
      on (a.kapsam = 'urun'     and p.id             = a.ref_id)
      or (a.kapsam = 'aile'     and p.family_id      = a.ref_id)
      or (a.kapsam = 'kategori' and (p.category_id   = a.ref_id
                                  or p.subcategory_id = a.ref_id));

  if v_ids is null or cardinality(v_ids) = 0 then
    return 0;
  end if;

  v_sayi := public.arama_indeksi_tazele(v_ids);
  return v_sayi;
end;
$$;


ALTER FUNCTION "public"."arama_kuyrugu_bosalt"("p_tavan" integer) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."arama_kuyrugu_bosalt"("p_tavan" integer) IS 'REC-340 Adim 2: kuyrugu bosaltip etkilenen urunlerin arama govdesini tazeler. pg_cron kosar.';



CREATE OR REPLACE FUNCTION "public"."arama_marka_es"("p_k" "text") RETURNS "text"
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'pg_catalog', 'public', 'extensions'
    AS $$
  select m from unnest(public.arama_marka_kelimeleri()) m
  where extensions.levenshtein(m, p_k) <= (case when length(p_k) <= 4 then 1 else 2 end)
  order by extensions.levenshtein(m, p_k)
  limit 1
$$;


ALTER FUNCTION "public"."arama_marka_es"("p_k" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."arama_marka_kelimeleri"() RETURNS "text"[]
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
  select coalesce(array_agg(distinct k), '{}'::text[])
  from public.brands b,
       unnest(string_to_array(public.arama_normalize(b.name), ' ')) k
  where k <> '' and length(k) >= 3
$$;


ALTER FUNCTION "public"."arama_marka_kelimeleri"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."arama_normalize"("p_t" "text") RETURNS "text"
    LANGUAGE "sql" IMMUTABLE
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
  select replace(
           translate(lower(translate(coalesce(p_t,''), 'İ', 'i')),
                     'ıİşŞğĞüÜöÖçÇâîû', 'iisSgGuUoOcCaiu'),
           chr(775), '')
$$;


ALTER FUNCTION "public"."arama_normalize"("p_t" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."arama_sozluk_ifade"("p_q" "text") RETURNS "text"
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'pg_catalog', 'public', 'extensions'
    AS $$
  with vocab as (
    select regexp_replace(w, '[^a-z0-9]', '', 'g') as w
      from public.product_search_index psi,
           unnest(string_to_array(psi.arama_kelime, ' ')) w
     group by 1
    having length(regexp_replace(w, '[^a-z0-9]', '', 'g')) >= 3
  ),
  q as (
    select k, o from unnest(public.arama_kelimeler(p_q)) with ordinality u(k, o)
  ),
  c as (
    select q.o, q.k,
           exists (select 1 from vocab v where v.w = q.k) as tam,
           case
             when exists (select 1 from vocab v where v.w = q.k) then array[q.k]
             else (select array_agg(v.w order by v.w)
                     from vocab v
                    where length(q.k) between 4 and 6
                      and q.k !~ '[0-9]'
                      and left(v.w, 1) = left(q.k, 1)
                      and extensions.levenshtein(v.w, q.k) <= 1)
           end as arr
      from q
  )
  select case
           when bool_and(c.arr is not null) and bool_or(not c.tam)
           then string_agg(
                  '(' || (select string_agg('arama_ek @ ' || extensions.pgroonga_escape(x), ' || ')
                            from unnest(c.arr) x) || ')',
                  ' && ' order by c.o)
         end
    from c
$$;


ALTER FUNCTION "public"."arama_sozluk_ifade"("p_q" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."bump_rate_limit"("p_key" "text", "p_limit" integer, "p_window_seconds" integer) RETURNS TABLE("allowed" boolean, "remaining" integer, "reset_at" timestamp with time zone)
    LANGUAGE "plpgsql"
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
DECLARE
  now_ts timestamptz := now();
  bucket_ts timestamptz := date_trunc('minute', now_ts);
  window_start timestamptz := now_ts - make_interval(secs => p_window_seconds);
  total int := 0;
  resets_at timestamptz := bucket_ts + interval '1 minute';
BEGIN
  -- upsert current bucket
  INSERT INTO public.rate_limits(key, bucket, count)
  VALUES (p_key, bucket_ts, 1)
  ON CONFLICT (key, bucket) DO UPDATE SET count = public.rate_limits.count + 1;

  -- sum counts within window
  SELECT COALESCE(sum(count), 0) INTO total
  FROM public.rate_limits
  WHERE key = p_key AND bucket >= date_trunc('minute', window_start);

  IF total <= p_limit THEN
    RETURN QUERY SELECT true AS allowed, greatest(p_limit - total, 0) AS remaining, resets_at AS reset_at;
  ELSE
    RETURN QUERY SELECT false AS allowed, 0 AS remaining, resets_at AS reset_at;
  END IF;
END $$;


ALTER FUNCTION "public"."bump_rate_limit"("p_key" "text", "p_limit" integer, "p_window_seconds" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cari_banka_oku"("p_cari_id" "uuid") RETURNS TABLE("id" "uuid", "banka" "text", "sube" "text", "iban" "text", "para" "text", "birincil" boolean, "updated_at" timestamp with time zone)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
#variable_conflict use_column
declare
  v_kiraci uuid := public.erp_kiracim();
begin
  if v_kiraci is null then
    raise exception 'cari_banka_oku: kiraci cozulemedi' using errcode = '42501';
  end if;
  if not (public.erp_yetki_k('cari', 'onayla') or public.erp_yetki_k('muhasebe', 'gor')) then
    raise exception 'cari_banka_oku: yetki yok' using errcode = '42501';
  end if;
  if p_cari_id is null then
    raise exception 'cari_banka_oku: p_cari_id bos' using errcode = '22004';
  end if;
  return query
  select b.id, b.banka, b.sube, b.iban, b.para, b.birincil, b.updated_at
    from public.cari_banka b
   where b.tenant_id = v_kiraci and b.cari_id = p_cari_id
   order by b.birincil desc, b.created_at, b.id;
end
$$;


ALTER FUNCTION "public"."cari_banka_oku"("p_cari_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."cari_banka_oku"("p_cari_id" "uuid") IS 'Finans okuma (cari.onayla ya da muhasebe.gor): carinin banka hesapları; IBAN TAM döner. Yabancı ya da olmayan cari 0 satır. ALT-307 ERP-1b.';



CREATE OR REPLACE FUNCTION "public"."cari_banka_sil"("p_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_kiraci uuid := public.erp_kiracim();
begin
  if v_kiraci is null then
    raise exception 'cari_banka_sil: kiraci cozulemedi' using errcode = '42501';
  end if;
  if not public.erp_yetki_k('cari', 'onayla') then
    raise exception 'cari_banka_sil: yetki yok' using errcode = '42501';
  end if;
  if p_id is null then
    raise exception 'cari_banka_sil: p_id bos' using errcode = '22004';
  end if;
  delete from public.cari_banka b where b.id = p_id and b.tenant_id = v_kiraci;
  if not found then
    raise exception 'cari_banka_sil: kayit yok' using errcode = 'P0002';
  end if;
end
$$;


ALTER FUNCTION "public"."cari_banka_sil"("p_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."cari_banka_sil"("p_id" "uuid") IS 'Finans yazma (cari.onayla): banka satırını siler; satır yok ya da başka kiracıda ise P0002. ALT-307 ERP-1b.';



CREATE OR REPLACE FUNCTION "public"."cari_banka_yaz"("p_cari_id" "uuid", "p_id" "uuid", "p_beklenen" timestamp with time zone, "p_banka" "text", "p_sube" "text", "p_iban" "text", "p_para" "text", "p_birincil" boolean) RETURNS TABLE("id" "uuid", "banka" "text", "sube" "text", "iban" "text", "para" "text", "birincil" boolean, "updated_at" timestamp with time zone)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
#variable_conflict use_column
declare
  v_kiraci uuid := public.erp_kiracim();
  v_guncel timestamptz;
  v_id uuid;
begin
  if v_kiraci is null then
    raise exception 'cari_banka_yaz: kiraci cozulemedi' using errcode = '42501';
  end if;
  if not public.erp_yetki_k('cari', 'onayla') then
    raise exception 'cari_banka_yaz: yetki yok' using errcode = '42501';
  end if;
  if p_cari_id is null or p_para is null or p_birincil is null or (p_id is not null and p_beklenen is null) then
    raise exception 'cari_banka_yaz: zorunlu arguman bos' using errcode = '22004';
  end if;
  if p_banka is not null and (btrim(p_banka) = '' or char_length(p_banka) > 200) then
    raise exception 'cari_banka_yaz: banka gecersiz' using errcode = '22023';
  end if;
  if p_sube is not null and (btrim(p_sube) = '' or char_length(p_sube) > 200) then
    raise exception 'cari_banka_yaz: sube gecersiz' using errcode = '22023';
  end if;
  if p_iban is not null and (btrim(p_iban) = '' or char_length(p_iban) not between 15 and 34) then
    raise exception 'cari_banka_yaz: iban gecersiz' using errcode = '22023';
  end if;
  if p_para not in ('TRY', 'USD', 'EUR') then
    raise exception 'cari_banka_yaz: para gecersiz' using errcode = '22023';
  end if;
  if not exists (select 1 from public.cari c where c.tenant_id = v_kiraci and c.id = p_cari_id) then
    raise exception 'cari_banka_yaz: cari yok' using errcode = 'P0002';
  end if;

  if p_id is null then
    if p_birincil then
      update public.cari_banka b set birincil = false where b.tenant_id = v_kiraci and b.cari_id = p_cari_id and b.birincil;
    end if;
    insert into public.cari_banka as b (tenant_id, cari_id, banka, sube, iban, para, birincil)
    values (v_kiraci, p_cari_id, p_banka, p_sube, p_iban, p_para, p_birincil)
    returning b.id into v_id;
  else
    select b.updated_at into v_guncel
      from public.cari_banka b
     where b.id = p_id and b.tenant_id = v_kiraci and b.cari_id = p_cari_id
       for update;
    if not found then
      raise exception 'cari_banka_yaz: kayit yok' using errcode = 'P0002';
    end if;
    if date_trunc('milliseconds', v_guncel) is distinct from date_trunc('milliseconds', p_beklenen) then
      raise exception 'cari_banka_yaz: eszamanli degisiklik, yeniden okuyun' using errcode = '40001';
    end if;
    if p_birincil then
      update public.cari_banka b set birincil = false
       where b.tenant_id = v_kiraci and b.cari_id = p_cari_id and b.birincil and b.id <> p_id;
    end if;
    update public.cari_banka b
       set banka = p_banka, sube = p_sube, iban = p_iban, para = p_para, birincil = p_birincil
     where b.id = p_id and b.tenant_id = v_kiraci and b.cari_id = p_cari_id;
    v_id := p_id;
  end if;

  return query
  select b.id, b.banka, b.sube, b.iban, b.para, b.birincil, b.updated_at
    from public.cari_banka b
   where b.id = v_id and b.tenant_id = v_kiraci;
end
$$;


ALTER FUNCTION "public"."cari_banka_yaz"("p_cari_id" "uuid", "p_id" "uuid", "p_beklenen" timestamp with time zone, "p_banka" "text", "p_sube" "text", "p_iban" "text", "p_para" "text", "p_birincil" boolean) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."cari_banka_yaz"("p_cari_id" "uuid", "p_id" "uuid", "p_beklenen" timestamp with time zone, "p_banka" "text", "p_sube" "text", "p_iban" "text", "p_para" "text", "p_birincil" boolean) IS 'Finans yazma (cari.onayla): p_id NULL ekler, dolu günceller (p_beklenen zorunlu, uyuşmazlık 40001); başka carinin/kiracının satırı P0002; p_birincil diğer birincili düşürür; birincil yarışı 23505 (çevrilmez); her CHECK ve NOT NULL RPC içinde önceden doğrulanır. ALT-307 ERP-1b.';



CREATE OR REPLACE FUNCTION "public"."cari_blokaj_mi"("p_cari_id" "uuid") RETURNS boolean
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_kiraci uuid := public.erp_kiracim();
  v_blokaj boolean;
begin
  if v_kiraci is null then
    raise exception 'cari_blokaj_mi: kiraci cozulemedi' using errcode = '42501';
  end if;
  if not public.erp_yetki_k('cari', 'gor') then
    raise exception 'cari_blokaj_mi: yetki yok' using errcode = '42501';
  end if;
  if p_cari_id is null then
    raise exception 'cari_blokaj_mi: p_cari_id bos' using errcode = '22004';
  end if;
  select f.blokaj into v_blokaj
    from public.cari_finans f
   where f.tenant_id = v_kiraci and f.cari_id = p_cari_id;
  return v_blokaj;
end
$$;


ALTER FUNCTION "public"."cari_blokaj_mi"("p_cari_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."cari_blokaj_mi"("p_cari_id" "uuid") IS 'Satışçı özeti (cari.gor): yalnız blokaj bayrağı (boolean); cari bu kiracıda yoksa ya da yabancıysa NULL. Başka finans alanı DÖNMEZ. ALT-307 ERP-1b.';



CREATE OR REPLACE FUNCTION "public"."cari_finans_liste"("p_limit" integer, "p_sonra_kod" "text") RETURNS TABLE("cari_id" "uuid", "kod" "text", "unvan" "text", "vade_gun" integer, "odeme" "text", "risk_limiti" numeric, "blokaj" boolean, "blokaj_neden" "text", "muhasebe_kodu" "text", "tevkifat" "text", "updated_at" timestamp with time zone)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
#variable_conflict use_column
declare
  v_kiraci uuid := public.erp_kiracim();
begin
  if v_kiraci is null then
    raise exception 'cari_finans_liste: kiraci cozulemedi' using errcode = '42501';
  end if;
  if not (public.erp_yetki_k('cari', 'onayla') or public.erp_yetki_k('muhasebe', 'gor')) then
    raise exception 'cari_finans_liste: yetki yok' using errcode = '42501';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 200 then
    raise exception 'cari_finans_liste: p_limit 1..200 olmali' using errcode = '22023';
  end if;
  if p_sonra_kod is not null and char_length(p_sonra_kod) > 20 then
    raise exception 'cari_finans_liste: p_sonra_kod cok uzun' using errcode = '22023';
  end if;
  return query
  select f.cari_id, c.kod, c.unvan, f.vade_gun, f.odeme, f.risk_limiti, f.blokaj, f.blokaj_neden, f.muhasebe_kodu, f.tevkifat, f.updated_at
    from public.cari_finans f
    join public.cari c on c.tenant_id = f.tenant_id and c.id = f.cari_id
   where f.tenant_id = v_kiraci
     and (p_sonra_kod is null or c.kod collate "C" > p_sonra_kod collate "C")
   order by c.kod collate "C"
   limit p_limit;
end
$$;


ALTER FUNCTION "public"."cari_finans_liste"("p_limit" integer, "p_sonra_kod" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."cari_finans_liste"("p_limit" integer, "p_sonra_kod" "text") IS 'Finans listesi (cari.onayla ya da muhasebe.gor): kod sırasıyla (collate C) anahtar kümeli sayfalama; p_limit 1..200. Yetkisiz 42501; p_limit geçersiz 22023. ALT-307 ERP-1b.';



CREATE OR REPLACE FUNCTION "public"."cari_finans_oku"("p_cari_idler" "uuid"[]) RETURNS TABLE("cari_id" "uuid", "kod" "text", "unvan" "text", "vade_gun" integer, "odeme" "text", "risk_limiti" numeric, "blokaj" boolean, "blokaj_neden" "text", "muhasebe_kodu" "text", "tevkifat" "text", "updated_at" timestamp with time zone)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
#variable_conflict use_column
declare
  v_kiraci uuid := public.erp_kiracim();
begin
  if v_kiraci is null then
    raise exception 'cari_finans_oku: kiraci cozulemedi' using errcode = '42501';
  end if;
  if not (public.erp_yetki_k('cari', 'onayla') or public.erp_yetki_k('muhasebe', 'gor')) then
    raise exception 'cari_finans_oku: yetki yok' using errcode = '42501';
  end if;
  if p_cari_idler is null or cardinality(p_cari_idler) = 0 or cardinality(p_cari_idler) > 200 then
    raise exception 'cari_finans_oku: p_cari_idler 1..200 eleman olmali' using errcode = '22023';
  end if;
  return query
  select f.cari_id, c.kod, c.unvan, f.vade_gun, f.odeme, f.risk_limiti, f.blokaj, f.blokaj_neden, f.muhasebe_kodu, f.tevkifat, f.updated_at
    from public.cari_finans f
    join public.cari c on c.tenant_id = f.tenant_id and c.id = f.cari_id
   where f.tenant_id = v_kiraci and f.cari_id = any (p_cari_idler)
   order by c.kod collate "C";
end
$$;


ALTER FUNCTION "public"."cari_finans_oku"("p_cari_idler" "uuid"[]) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."cari_finans_oku"("p_cari_idler" "uuid"[]) IS 'Finans okuma (cari.onayla ya da muhasebe.gor): seçili carilerin finans alanları (kod, unvan dahil). Yetkisiz 42501; dizi NULL/boş/200''den büyük 22023; yabancı ya da olmayan kimlik 0 satır. ALT-307 ERP-1b.';



CREATE OR REPLACE FUNCTION "public"."cari_finans_yaz"("p_cari_id" "uuid", "p_beklenen" timestamp with time zone, "p_vade_gun" integer, "p_odeme" "text", "p_risk_limiti" numeric, "p_blokaj" boolean, "p_blokaj_neden" "text", "p_muhasebe_kodu" "text", "p_tevkifat" "text") RETURNS TABLE("cari_id" "uuid", "kod" "text", "unvan" "text", "vade_gun" integer, "odeme" "text", "risk_limiti" numeric, "blokaj" boolean, "blokaj_neden" "text", "muhasebe_kodu" "text", "tevkifat" "text", "updated_at" timestamp with time zone)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
#variable_conflict use_column
declare
  v_kiraci uuid := public.erp_kiracim();
  v_guncel timestamptz;
begin
  if v_kiraci is null then
    raise exception 'cari_finans_yaz: kiraci cozulemedi' using errcode = '42501';
  end if;
  if not public.erp_yetki_k('cari', 'onayla') then
    raise exception 'cari_finans_yaz: yetki yok' using errcode = '42501';
  end if;
  -- Argüman: zorunlu NULL 22004; CHECK'in yanında RPC içinde de doğrulanır (ihlal PG günlüğüne satır dökmeden 22023 olur).
  if p_cari_id is null or p_beklenen is null or p_blokaj is null then
    raise exception 'cari_finans_yaz: zorunlu arguman bos' using errcode = '22004';
  end if;
  if p_vade_gun is not null and p_vade_gun < 0 then
    raise exception 'cari_finans_yaz: vade_gun negatif olamaz' using errcode = '22023';
  end if;
  if p_odeme is not null and p_odeme not in ('pesin', 'havale', 'cek', 'senet', 'kart') then
    raise exception 'cari_finans_yaz: odeme degeri gecersiz' using errcode = '22023';
  end if;
  if p_risk_limiti is not null and (p_risk_limiti <= 0 or p_risk_limiti >= 100000000000000) then
    raise exception 'cari_finans_yaz: risk_limiti aralik disi' using errcode = '22023';
  end if;
  if p_blokaj_neden is not null and (btrim(p_blokaj_neden) = '' or char_length(p_blokaj_neden) > 2000) then
    raise exception 'cari_finans_yaz: blokaj_neden gecersiz' using errcode = '22023';
  end if;
  if p_muhasebe_kodu is not null and (btrim(p_muhasebe_kodu) = '' or char_length(p_muhasebe_kodu) > 200) then
    raise exception 'cari_finans_yaz: muhasebe_kodu gecersiz' using errcode = '22023';
  end if;
  if p_tevkifat is not null and (btrim(p_tevkifat) = '' or char_length(p_tevkifat) > 200) then
    raise exception 'cari_finans_yaz: tevkifat gecersiz' using errcode = '22023';
  end if;

  select f.updated_at into v_guncel
    from public.cari_finans f
   where f.tenant_id = v_kiraci and f.cari_id = p_cari_id
     for update;
  if not found then
    raise exception 'cari_finans_yaz: kayit yok' using errcode = 'P0002';
  end if;
  if date_trunc('milliseconds', v_guncel) is distinct from date_trunc('milliseconds', p_beklenen) then
    raise exception 'cari_finans_yaz: eszamanli degisiklik, yeniden okuyun' using errcode = '40001';
  end if;

  update public.cari_finans f
     set vade_gun = p_vade_gun, odeme = p_odeme, risk_limiti = p_risk_limiti, blokaj = p_blokaj,
         blokaj_neden = p_blokaj_neden, muhasebe_kodu = p_muhasebe_kodu, tevkifat = p_tevkifat
   where f.tenant_id = v_kiraci and f.cari_id = p_cari_id;

  return query
  select f.cari_id, c.kod, c.unvan, f.vade_gun, f.odeme, f.risk_limiti, f.blokaj, f.blokaj_neden, f.muhasebe_kodu, f.tevkifat, f.updated_at
    from public.cari_finans f
    join public.cari c on c.tenant_id = f.tenant_id and c.id = f.cari_id
   where f.tenant_id = v_kiraci and f.cari_id = p_cari_id;
end
$$;


ALTER FUNCTION "public"."cari_finans_yaz"("p_cari_id" "uuid", "p_beklenen" timestamp with time zone, "p_vade_gun" integer, "p_odeme" "text", "p_risk_limiti" numeric, "p_blokaj" boolean, "p_blokaj_neden" "text", "p_muhasebe_kodu" "text", "p_tevkifat" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."cari_finans_yaz"("p_cari_id" "uuid", "p_beklenen" timestamp with time zone, "p_vade_gun" integer, "p_odeme" "text", "p_risk_limiti" numeric, "p_blokaj" boolean, "p_blokaj_neden" "text", "p_muhasebe_kodu" "text", "p_tevkifat" "text") IS 'Finans yazma (cari.onayla): tüm finans formunu yazar; p_beklenen (milisaniyeye kırpılmış updated_at) uyuşmazsa 40001; cari yok ya da yabancı P0002; yetkisiz 42501; değer doğrulaması 22023/22004. ALT-307 ERP-1b.';



CREATE OR REPLACE FUNCTION "public"."cari_kimlik_oku"("p_cari_idler" "uuid"[]) RETURNS TABLE("cari_id" "uuid", "kod" "text", "unvan" "text")
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
#variable_conflict use_column
declare
  v_kiraci uuid := public.erp_kiracim();
begin
  if v_kiraci is null then
    raise exception 'cari_kimlik_oku: kiraci cozulemedi' using errcode = '42501';
  end if;
  if not (public.erp_yetki_k('cari', 'onayla') or public.erp_yetki_k('muhasebe', 'gor')) then
    raise exception 'cari_kimlik_oku: yetki yok' using errcode = '42501';
  end if;
  if p_cari_idler is null or cardinality(p_cari_idler) = 0 or cardinality(p_cari_idler) > 200 then
    raise exception 'cari_kimlik_oku: p_cari_idler 1..200 eleman olmali' using errcode = '22023';
  end if;
  return query
  select c.id, c.kod, c.unvan
    from public.cari c
   where c.tenant_id = v_kiraci and c.id = any (p_cari_idler)
   order by c.kod collate "C";
end
$$;


ALTER FUNCTION "public"."cari_kimlik_oku"("p_cari_idler" "uuid"[]) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."cari_kimlik_oku"("p_cari_idler" "uuid"[]) IS 'Finans okuma kapısı (cari.onayla ya da muhasebe.gor): yalnız (cari_id, kod, unvan); ham cari satırı dönmez. ALT-307 ERP-1b.';



CREATE OR REPLACE FUNCTION "public"."cari_risk_ozet_oku"("p_cari_idler" "uuid"[]) RETURNS TABLE("cari_id" "uuid", "risk_limiti" numeric, "kullanim_orani" integer)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
#variable_conflict use_column
declare
  v_kiraci uuid := public.erp_kiracim();
begin
  if v_kiraci is null then
    raise exception 'cari_risk_ozet_oku: kiraci cozulemedi' using errcode = '42501';
  end if;
  if not public.erp_yetki_k('cari', 'gor') then
    raise exception 'cari_risk_ozet_oku: yetki yok' using errcode = '42501';
  end if;
  if p_cari_idler is null or cardinality(p_cari_idler) = 0 or cardinality(p_cari_idler) > 200 then
    raise exception 'cari_risk_ozet_oku: p_cari_idler 1..200 eleman olmali' using errcode = '22023';
  end if;
  return query
  select c.id, f.risk_limiti, null::integer
    from public.cari c
    left join public.cari_finans f on f.tenant_id = c.tenant_id and f.cari_id = c.id
   where c.tenant_id = v_kiraci and c.id = any (p_cari_idler)
   order by c.kod collate "C";
end
$$;


ALTER FUNCTION "public"."cari_risk_ozet_oku"("p_cari_idler" "uuid"[]) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."cari_risk_ozet_oku"("p_cari_idler" "uuid"[]) IS 'Satışçı özeti (cari.gor): (cari_id, risk_limiti, kullanim_orani); kullanim_orani şimdilik NULL (ERP-3 doldurur). Yabancı kimlik 0 satır. Dönüş sütun kümesi sabit. ALT-307 ERP-1b.';



CREATE OR REPLACE FUNCTION "public"."cari_teminat_oku"("p_cari_id" "uuid") RETURNS TABLE("id" "uuid", "tur" "text", "tutar" numeric, "para" "text", "vade" "date", "aciklama" "text", "updated_at" timestamp with time zone)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
#variable_conflict use_column
declare
  v_kiraci uuid := public.erp_kiracim();
begin
  if v_kiraci is null then
    raise exception 'cari_teminat_oku: kiraci cozulemedi' using errcode = '42501';
  end if;
  if not (public.erp_yetki_k('cari', 'onayla') or public.erp_yetki_k('muhasebe', 'gor')) then
    raise exception 'cari_teminat_oku: yetki yok' using errcode = '42501';
  end if;
  if p_cari_id is null then
    raise exception 'cari_teminat_oku: p_cari_id bos' using errcode = '22004';
  end if;
  return query
  select t.id, t.tur, t.tutar, t.para, t.vade, t.aciklama, t.updated_at
    from public.cari_teminat t
   where t.tenant_id = v_kiraci and t.cari_id = p_cari_id
   order by t.vade nulls last, t.created_at, t.id;
end
$$;


ALTER FUNCTION "public"."cari_teminat_oku"("p_cari_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."cari_teminat_oku"("p_cari_id" "uuid") IS 'Finans okuma (cari.onayla ya da muhasebe.gor): carinin teminatları. Yabancı ya da olmayan cari 0 satır. ALT-307 ERP-1b.';



CREATE OR REPLACE FUNCTION "public"."cari_teminat_sil"("p_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_kiraci uuid := public.erp_kiracim();
begin
  if v_kiraci is null then
    raise exception 'cari_teminat_sil: kiraci cozulemedi' using errcode = '42501';
  end if;
  if not public.erp_yetki_k('cari', 'onayla') then
    raise exception 'cari_teminat_sil: yetki yok' using errcode = '42501';
  end if;
  if p_id is null then
    raise exception 'cari_teminat_sil: p_id bos' using errcode = '22004';
  end if;
  delete from public.cari_teminat t where t.id = p_id and t.tenant_id = v_kiraci;
  if not found then
    raise exception 'cari_teminat_sil: kayit yok' using errcode = 'P0002';
  end if;
end
$$;


ALTER FUNCTION "public"."cari_teminat_sil"("p_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."cari_teminat_sil"("p_id" "uuid") IS 'Finans yazma (cari.onayla): teminat satırını siler; satır yok ya da başka kiracıda ise P0002. ALT-307 ERP-1b.';



CREATE OR REPLACE FUNCTION "public"."cari_teminat_yaz"("p_cari_id" "uuid", "p_id" "uuid", "p_beklenen" timestamp with time zone, "p_tur" "text", "p_tutar" numeric, "p_para" "text", "p_vade" "date", "p_aciklama" "text") RETURNS TABLE("id" "uuid", "tur" "text", "tutar" numeric, "para" "text", "vade" "date", "aciklama" "text", "updated_at" timestamp with time zone)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
#variable_conflict use_column
declare
  v_kiraci uuid := public.erp_kiracim();
  v_guncel timestamptz;
  v_id uuid;
begin
  if v_kiraci is null then
    raise exception 'cari_teminat_yaz: kiraci cozulemedi' using errcode = '42501';
  end if;
  if not public.erp_yetki_k('cari', 'onayla') then
    raise exception 'cari_teminat_yaz: yetki yok' using errcode = '42501';
  end if;
  if p_cari_id is null or p_tur is null or p_para is null or (p_id is not null and p_beklenen is null) then
    raise exception 'cari_teminat_yaz: zorunlu arguman bos' using errcode = '22004';
  end if;
  if p_tur not in ('cek', 'senet', 'mektup', 'nakit', 'ipotek') then
    raise exception 'cari_teminat_yaz: tur gecersiz' using errcode = '22023';
  end if;
  if p_tutar is not null and (p_tutar < 0 or p_tutar >= 100000000000000) then
    raise exception 'cari_teminat_yaz: tutar aralik disi' using errcode = '22023';
  end if;
  if p_para not in ('TRY', 'USD', 'EUR') then
    raise exception 'cari_teminat_yaz: para gecersiz' using errcode = '22023';
  end if;
  if p_aciklama is not null and (btrim(p_aciklama) = '' or char_length(p_aciklama) > 2000) then
    raise exception 'cari_teminat_yaz: aciklama gecersiz' using errcode = '22023';
  end if;
  if not exists (select 1 from public.cari c where c.tenant_id = v_kiraci and c.id = p_cari_id) then
    raise exception 'cari_teminat_yaz: cari yok' using errcode = 'P0002';
  end if;

  if p_id is null then
    insert into public.cari_teminat as t (tenant_id, cari_id, tur, tutar, para, vade, aciklama)
    values (v_kiraci, p_cari_id, p_tur, p_tutar, p_para, p_vade, p_aciklama)
    returning t.id into v_id;
  else
    select t.updated_at into v_guncel
      from public.cari_teminat t
     where t.id = p_id and t.tenant_id = v_kiraci and t.cari_id = p_cari_id
       for update;
    if not found then
      raise exception 'cari_teminat_yaz: kayit yok' using errcode = 'P0002';
    end if;
    if date_trunc('milliseconds', v_guncel) is distinct from date_trunc('milliseconds', p_beklenen) then
      raise exception 'cari_teminat_yaz: eszamanli degisiklik, yeniden okuyun' using errcode = '40001';
    end if;
    update public.cari_teminat t
       set tur = p_tur, tutar = p_tutar, para = p_para, vade = p_vade, aciklama = p_aciklama
     where t.id = p_id and t.tenant_id = v_kiraci and t.cari_id = p_cari_id;
    v_id := p_id;
  end if;

  return query
  select t.id, t.tur, t.tutar, t.para, t.vade, t.aciklama, t.updated_at
    from public.cari_teminat t
   where t.id = v_id and t.tenant_id = v_kiraci;
end
$$;


ALTER FUNCTION "public"."cari_teminat_yaz"("p_cari_id" "uuid", "p_id" "uuid", "p_beklenen" timestamp with time zone, "p_tur" "text", "p_tutar" numeric, "p_para" "text", "p_vade" "date", "p_aciklama" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."cari_teminat_yaz"("p_cari_id" "uuid", "p_id" "uuid", "p_beklenen" timestamp with time zone, "p_tur" "text", "p_tutar" numeric, "p_para" "text", "p_vade" "date", "p_aciklama" "text") IS 'Finans yazma (cari.onayla): p_id NULL ekler, dolu günceller (p_beklenen zorunlu, uyuşmazlık 40001); başka carinin/kiracının satırı P0002; her CHECK ve NOT NULL RPC içinde önceden doğrulanır. ALT-307 ERP-1b.';



CREATE OR REPLACE FUNCTION "public"."create_quote_with_items"("p_quote" "jsonb", "p_items" "jsonb") RETURNS "uuid"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'pg_catalog', 'public', 'pg_temp'
    AS $$
declare
  v_servis  boolean := (current_user = 'service_role');
  v_user    uuid;
  v_tenant  uuid;
  v_kalem   int;
  v_quote   uuid;
begin
  if p_quote is null or jsonb_typeof(p_quote) <> 'object' then
    raise exception 'teklif basligi nesne olmali' using errcode = '22023';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) < 1 then
    raise exception 'teklif en az bir kalem icermeli' using errcode = '22023';
  end if;
  v_kalem := jsonb_array_length(p_items);

  if v_servis then
    v_tenant := nullif(p_quote ->> 'tenant_id', '')::uuid;
    if v_tenant is null then
      raise exception 'misafir teklifinde tenant_id zorunlu' using errcode = '22023';
    end if;
    v_user := null;
    if v_kalem > 50 then
      raise exception 'kalem sayisi siniri asildi (%/50)', v_kalem using errcode = '22023';
    end if;
    if exists (
      select 1 from jsonb_array_elements(p_items) e
       where coalesce(nullif(e ->> 'qty', '')::int, 0) not between 1 and 9999
    ) then
      raise exception 'adet 1..9999 araliginda olmali' using errcode = '22023';
    end if;
  else
    v_user := auth.uid();
    if v_user is null then
      raise exception 'oturum yok: teklif talebi kimlik gerektirir' using errcode = '42501';
    end if;
    v_tenant := public.jwt_tenant_id();
  end if;

  insert into public.venthub_quotes
    (tenant_id, user_id, contact_name, contact_email, contact_phone, source, source_project_id)
  values (
    v_tenant,
    v_user,
    p_quote ->> 'contact_name',
    p_quote ->> 'contact_email',
    p_quote ->> 'contact_phone',
    p_quote ->> 'source',
    nullif(p_quote ->> 'source_project_id', '')::uuid
  )
  returning id into v_quote;

  insert into public.venthub_quote_items (quote_id, tenant_id, product_id, product_name, qty, note)
  select v_quote,
         v_tenant,
         (e ->> 'product_id')::uuid,
         e ->> 'product_name',
         (e ->> 'qty')::int,
         nullif(e ->> 'note', '')
    from jsonb_array_elements(p_items) e;

  return v_quote;
end;
$$;


ALTER FUNCTION "public"."create_quote_with_items"("p_quote" "jsonb", "p_items" "jsonb") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."create_quote_with_items"("p_quote" "jsonb", "p_items" "jsonb") IS 'REC-295: teklif basligi + kalemleri tek transaction. SECURITY INVOKER (RLS yururlukte). Dal: current_user=service_role (misafir, tenant zorunlu, 1..50 kalem) / authenticated (user_id=auth.uid()). Kalemsiz cagri reddedilir.';



CREATE OR REPLACE FUNCTION "public"."custom_access_token_hook"("event" "jsonb") RETURNS "jsonb"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  claims jsonb;
  user_role text;
  tenant_id_val text;
BEGIN
  -- Retrieve the user's role and tenant_id from the database user_profiles table
  SELECT role, tenant_id::text INTO user_role, tenant_id_val
  FROM public.user_profiles
  WHERE id = (event->>'user_id')::uuid;

  claims := event->'claims';

  -- Ensure app_metadata is not null
  IF (claims->'app_metadata') IS NULL THEN
    claims := jsonb_set(claims, '{app_metadata}', '{}'::jsonb);
  END IF;

  -- Inject the role into JWT claims as user_role
  IF user_role IS NOT NULL THEN
    claims := jsonb_set(claims, '{user_role}', to_jsonb(user_role));
    claims := jsonb_set(claims, '{app_metadata, user_role}', to_jsonb(user_role));
  ELSE
    claims := jsonb_set(claims, '{user_role}', '"user"'::jsonb);
    claims := jsonb_set(claims, '{app_metadata, user_role}', '"user"'::jsonb);
  END IF;

  -- Inject tenant_id into JWT claims as tenant_id (both root and app_metadata)
  IF tenant_id_val IS NOT NULL THEN
    claims := jsonb_set(claims, '{tenant_id}', to_jsonb(tenant_id_val));
    claims := jsonb_set(claims, '{app_metadata, tenant_id}', to_jsonb(tenant_id_val));
  ELSE
    claims := jsonb_set(claims, '{tenant_id}', '"d3b07384-d113-495f-a558-8c38634e0000"'::jsonb);
    claims := jsonb_set(claims, '{app_metadata, tenant_id}', '"d3b07384-d113-495f-a558-8c38634e0000"'::jsonb);
  END IF;

  -- Put the modified claims back in the event
  event := jsonb_set(event, '{claims}', claims);
  RETURN event;
END;
$$;


ALTER FUNCTION "public"."custom_access_token_hook"("event" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."denetim_izi_fiyat_ozet"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $_$
declare
  v_tavan  constant int := 2000;
  v_hdr    text;
  v_yontem text;
  v_oturum text;
  v_ek     text;
begin
  v_hdr := nullif(current_setting('request.headers', true), '');
  if v_hdr is not null and pg_input_is_valid(v_hdr, 'jsonb') then
    v_yontem := (v_hdr::jsonb) ->> 'x-degisiklik-yontemi';
    v_oturum := (v_hdr::jsonb) ->> 'x-degisiklik-oturumu';
  end if;
  if v_yontem is not null
     and v_yontem not in ('panel', 'liste', 'csv', 'yeniden_hesap', 'maliyet_yenileme', 'sistem') then
    v_yontem := null;
  end if;
  if v_oturum is not null
     and v_oturum !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    v_oturum := null;
  end if;
  v_ek := ' | yontem=' || coalesce(v_yontem, 'BILINMIYOR')
       || case when v_oturum is not null then ' | oturum=' || v_oturum else '' end;

  -- Fiyat-otoritesi kolonları: ödeme tutarı `net/gross` yoksa `sale_price`/`base_price`/`discount_percentage`/
  -- `valid_*` kolonlarından da üretilir (order-validate) → hepsi değişiklik ölçütüdür (plan-challenger 2.1).
  if tg_op = 'INSERT' then
    insert into public.admin_audit_log (actor, table_name, row_pk, action, before, after, comment, tenant_id)
    select auth.uid(), tg_table_name, 'OZET', tg_op, null::jsonb,
           coalesce(jsonb_agg(d.sonra order by d.sira) filter (where d.sira <= v_tavan), '[]'::jsonb),
           'REC-412 Faz 0.5 fiyat gunlugu OZET (turetilmis satirlar). actor NULL ise BILINMIYOR demektir, sistem DEMEZ. '
             || 'session_user=' || session_user || v_ek
             || ' | satir=' || count(*) || ' | urun=' || count(distinct d.product_id)
             || case when count(*) > v_tavan then ' | kirpildi=evet' else '' end,
           d.tenant_id
      from (
        select n.tenant_id, n.product_id,
               row_number() over (partition by n.tenant_id order by n.id) as sira,
               jsonb_build_object(
                 'id', n.id, 'product_id', n.product_id, 'price_list_id', n.price_list_id,
                 'net_price', n.net_price, 'gross_price', n.gross_price, 'base_price', n.base_price,
                 'sale_price', n.sale_price, 'discount_percentage', n.discount_percentage,
                 'valid_from', n.valid_from, 'valid_until', n.valid_until,
                 'is_active', n.is_active, 'currency', n.currency, 'is_derived', n.is_derived) as sonra
          from yeni_t n
         where n.is_derived is true
      ) d
     group by d.tenant_id;

  elsif tg_op = 'UPDATE' then
    insert into public.admin_audit_log (actor, table_name, row_pk, action, before, after, comment, tenant_id)
    select auth.uid(), tg_table_name, 'OZET', tg_op,
           coalesce(jsonb_agg(d.once  order by d.sira) filter (where d.sira <= v_tavan), '[]'::jsonb),
           coalesce(jsonb_agg(d.sonra order by d.sira) filter (where d.sira <= v_tavan), '[]'::jsonb),
           'REC-412 Faz 0.5 fiyat gunlugu OZET (turetilmis satirlar). actor NULL ise BILINMIYOR demektir, sistem DEMEZ. '
             || 'session_user=' || session_user || v_ek
             || ' | satir=' || count(*) || ' | urun=' || count(distinct d.product_id)
             || case when count(*) > v_tavan then ' | kirpildi=evet' else '' end,
           d.tenant_id
      from (
        select n.tenant_id, n.product_id,
               row_number() over (partition by n.tenant_id order by n.id) as sira,
               jsonb_build_object(
                 'id', o.id, 'product_id', o.product_id, 'price_list_id', o.price_list_id,
                 'net_price', o.net_price, 'gross_price', o.gross_price, 'base_price', o.base_price,
                 'sale_price', o.sale_price, 'discount_percentage', o.discount_percentage,
                 'valid_from', o.valid_from, 'valid_until', o.valid_until,
                 'is_active', o.is_active, 'currency', o.currency, 'is_derived', o.is_derived) as once,
               jsonb_build_object(
                 'id', n.id, 'product_id', n.product_id, 'price_list_id', n.price_list_id,
                 'net_price', n.net_price, 'gross_price', n.gross_price, 'base_price', n.base_price,
                 'sale_price', n.sale_price, 'discount_percentage', n.discount_percentage,
                 'valid_from', n.valid_from, 'valid_until', n.valid_until,
                 'is_active', n.is_active, 'currency', n.currency, 'is_derived', n.is_derived) as sonra
          from yeni_t n
          join eski_t o on o.id = n.id
         where o.is_derived is true
           and n.is_derived is true
           and (o.net_price, o.gross_price, o.base_price, o.sale_price, o.discount_percentage,
                o.valid_from, o.valid_until, o.is_active, o.currency)
               is distinct from
               (n.net_price, n.gross_price, n.base_price, n.sale_price, n.discount_percentage,
                n.valid_from, n.valid_until, n.is_active, n.currency)
      ) d
     group by d.tenant_id;

  else
    insert into public.admin_audit_log (actor, table_name, row_pk, action, before, after, comment, tenant_id)
    select auth.uid(), tg_table_name, 'OZET', tg_op,
           coalesce(jsonb_agg(d.once order by d.sira) filter (where d.sira <= v_tavan), '[]'::jsonb),
           null::jsonb,
           'REC-412 Faz 0.5 fiyat gunlugu OZET (turetilmis satirlar). actor NULL ise BILINMIYOR demektir, sistem DEMEZ. '
             || 'session_user=' || session_user || v_ek
             || ' | satir=' || count(*) || ' | urun=' || count(distinct d.product_id)
             || case when count(*) > v_tavan then ' | kirpildi=evet' else '' end,
           d.tenant_id
      from (
        select o.tenant_id, o.product_id,
               row_number() over (partition by o.tenant_id order by o.id) as sira,
               jsonb_build_object(
                 'id', o.id, 'product_id', o.product_id, 'price_list_id', o.price_list_id,
                 'net_price', o.net_price, 'gross_price', o.gross_price, 'base_price', o.base_price,
                 'sale_price', o.sale_price, 'discount_percentage', o.discount_percentage,
                 'valid_from', o.valid_from, 'valid_until', o.valid_until,
                 'is_active', o.is_active, 'currency', o.currency, 'is_derived', o.is_derived) as once
          from eski_t o
         where o.is_derived is true
      ) d
     group by d.tenant_id;
  end if;

  return null;
end;
$_$;


ALTER FUNCTION "public"."denetim_izi_fiyat_ozet"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."denetim_izi_fiyat_ozet"() IS 'REC-412 Faz 0.5: product_prices turetilmis satirlari icin ifade duzeyi ozet gunlugu (tenant basina, degisen satirlarin eski->yeni dizisi, tavan 2000). FAIL-CLOSED. Elle ezilmis satirlar satir tetigindedir.';



CREATE OR REPLACE FUNCTION "public"."denetim_izi_maliyet_ozet"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $_$
declare
  v_tavan  constant int := 5000;
  v_hdr    text;
  v_yontem text;
  v_oturum text;
  v_ek     text;
begin
  v_hdr := nullif(current_setting('request.headers', true), '');
  if v_hdr is not null and pg_input_is_valid(v_hdr, 'jsonb') then
    v_yontem := (v_hdr::jsonb) ->> 'x-degisiklik-yontemi';
    v_oturum := (v_hdr::jsonb) ->> 'x-degisiklik-oturumu';
  end if;
  if v_yontem is not null
     and v_yontem not in ('panel', 'liste', 'csv', 'yeniden_hesap', 'maliyet_yenileme', 'sistem') then
    v_yontem := null;
  end if;
  if v_oturum is not null
     and v_oturum !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    v_oturum := null;
  end if;
  v_ek := ' | yontem=' || coalesce(v_yontem, 'BILINMIYOR')
       || case when v_oturum is not null then ' | oturum=' || v_oturum else '' end;

  -- Yalnız İKİ maliyet kolonu değişen satırlar. purchase_price/purchase_currency de değişenler satır tetiğinin
  -- (denetim_izi_products_upd) konusudur, burada ELENİR (çift kayıt olmasın).
  insert into public.admin_audit_log (actor, table_name, row_pk, action, before, after, comment, tenant_id)
  select auth.uid(), tg_table_name, 'OZET', 'UPDATE',
         coalesce(jsonb_agg(d.once  order by d.sira) filter (where d.sira <= v_tavan), '[]'::jsonb),
         coalesce(jsonb_agg(d.sonra order by d.sira) filter (where d.sira <= v_tavan), '[]'::jsonb),
         'REC-412 Faz 0.5b maliyet gunlugu OZET (cost_in_base, purchase_rate_to_base). actor NULL ise BILINMIYOR '
           || 'demektir, sistem DEMEZ. session_user=' || session_user || v_ek
           || ' | satir=' || count(*)
           || case when count(*) > v_tavan then ' | kirpildi=evet' else '' end,
         d.tenant_id
    from (
      select n.tenant_id,
             row_number() over (partition by n.tenant_id order by n.id) as sira,
             jsonb_build_object('id', o.id, 'cost_in_base', o.cost_in_base,
                                'purchase_rate_to_base', o.purchase_rate_to_base) as once,
             jsonb_build_object('id', n.id, 'cost_in_base', n.cost_in_base,
                                'purchase_rate_to_base', n.purchase_rate_to_base) as sonra
        from yeni_t n
        join eski_t o on o.id = n.id
       where (o.cost_in_base, o.purchase_rate_to_base)
             is distinct from
             (n.cost_in_base, n.purchase_rate_to_base)
         and o.purchase_price is not distinct from n.purchase_price
         and o.purchase_currency is not distinct from n.purchase_currency
    ) d
   group by d.tenant_id;

  return null;
end;
$_$;


ALTER FUNCTION "public"."denetim_izi_maliyet_ozet"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."denetim_izi_maliyet_ozet"() IS 'REC-412 Faz 0.5b: products cost_in_base/purchase_rate_to_base icin ifade duzeyi ozet gunlugu (tenant basina, eski->yeni dizisi, tavan 5000). FAIL-CLOSED. purchase_price/currency degisen satirlar satir tetigindedir.';



CREATE OR REPLACE FUNCTION "public"."denetim_izi_maskeli_yaz"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $_$
declare
  v_eski jsonb;
  v_yeni jsonb;
  v_eski_m jsonb;
  v_yeni_m jsonb;
  v_pk text;
  v_tenant uuid;
  v_before jsonb;
  v_after jsonb;
  v_anahtar text;
  v_atla text[] := array['updated_at'];
  v_maske jsonb := '{}'::jsonb;
  v_acik text[] := array[]::text[];
  v_gizli boolean := false;
  v_iste boolean := false;
  v_arg text;
  v_kolon text;
  v_bicim text;
  v_hdr text;
  v_yontem text;
  v_oturum text;
  v_ek text;
begin
  -- Bağımsız değişken sözleşmesi: atla:<kolon> · yontem:iste · maske:<kolon>=<biçim> · acik:<kolon> (ALT-311). Başka her şey, boş ad,
  -- tekrar ve acik/maske çakışması 22023 verir (yazım hatası yazımı durdurur; değer açık yazılmaz).
  if tg_nargs > 0 then
    foreach v_arg in array tg_argv loop
      if v_arg like 'atla:%' and length(v_arg) > 5 then
        v_atla := v_atla || substr(v_arg, 6);
      elsif v_arg = 'yontem:iste' then
        v_iste := true;
      elsif v_arg like 'acik:%' then
        v_kolon := substr(v_arg, 6);
        if v_kolon = '' or v_acik @> array[v_kolon] or v_maske ? v_kolon then
          raise exception 'denetim_izi_maskeli_yaz: bos, tekrarlanan ya da cakisan acik bagimsiz degiskeni' using errcode = '22023';
        end if;
        v_acik := v_acik || v_kolon;
      elsif v_arg like 'maske:%' and position('=' in v_arg) > 6 then
        v_kolon := substr(v_arg, 7, position('=' in v_arg) - 7);
        v_bicim := substr(v_arg, position('=' in v_arg) + 1);
        if v_kolon = '' or v_bicim not in ('ilk4_son4', 'son4') then
          raise exception 'denetim_izi_maskeli_yaz: bilinmeyen maske bicimi' using errcode = '22023';
        end if;
        if v_maske ? v_kolon or v_acik @> array[v_kolon] then
          raise exception 'denetim_izi_maskeli_yaz: tekrarlanan ya da cakisan maske bagimsiz degiskeni' using errcode = '22023';
        end if;
        v_maske := v_maske || jsonb_build_object(v_kolon, v_bicim);
      else
        raise exception 'denetim_izi_maskeli_yaz: bilinmeyen ya da bicimsiz bagimsiz degisken' using errcode = '22023';
      end if;
    end loop;
  end if;

  -- GİZLİ KİP: en az bir acik:<kolon> varsa, acik ya da maske listesinde OLMAYAN her kolon {"dolu": bool} yazılır (varsayılan gizli: tabloya sonradan
  -- eklenen kolon hiçbir değişiklik gerekmeden gizli doğar). acik: yoksa eski kip: listede olmayan her kolon ham yazılır (cari tetiği).
  v_gizli := cardinality(v_acik) > 0;

  -- Başlıklar (PostgREST request.headers, anahtarlar küçük harf). Boş dize / geçersiz JSON / dışı değer = NULL.
  v_hdr := nullif(current_setting('request.headers', true), '');
  if v_hdr is not null and pg_catalog.pg_input_is_valid(v_hdr, 'jsonb') then
    v_yontem := (v_hdr::jsonb) ->> 'x-degisiklik-yontemi';
    v_oturum := (v_hdr::jsonb) ->> 'x-degisiklik-oturumu';
  end if;
  if v_yontem is not null
     and v_yontem not in ('panel', 'liste', 'csv', 'yeniden_hesap', 'maliyet_yenileme', 'sistem') then
    v_yontem := null;
  end if;
  if v_oturum is not null
     and v_oturum !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    v_oturum := null;
  end if;
  v_ek := case
            when v_yontem is not null then ' | yontem=' || v_yontem
            when v_iste then ' | yontem=BILINMIYOR'
            else ''
          end
       || case when v_oturum is not null then ' | oturum=' || v_oturum else '' end;

  v_eski := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_yeni := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;

  -- Listelenen her kolon (acik ve maske) satırda bulunmalı: yazım hatası değerin açık yazılmasına ya da sessizce atlanmasına yol açmasın.
  for v_kolon in select jsonb_object_keys(v_maske) union all select unnest(v_acik)
  loop
    if not (coalesce(v_yeni, v_eski) ? v_kolon) then
      raise exception 'denetim_izi_maskeli_yaz: listelenen kolon satirda yok' using errcode = '22023';
    end if;
  end loop;

  -- Maskeli kopyalar: ham JSON ile aynı, yalnız maske kolonları maskeli. jsonb_set katıdır: to_jsonb(NULL::text) SQL NULL verir ve
  -- tüm nesneyi NULL yapardı; bu yüzden NULL kolon açıkça JSON null olur.
  v_eski_m := v_eski;
  v_yeni_m := v_yeni;
  for v_kolon, v_bicim in select m.key, m.value from jsonb_each_text(v_maske) m
  loop
    if v_eski is not null then
      v_eski_m := jsonb_set(v_eski_m, array[v_kolon],
        coalesce(to_jsonb(case v_bicim
                            when 'ilk4_son4' then public.erp_maske_ilk4_son4(v_eski ->> v_kolon)
                            else public.erp_maske_son4(v_eski ->> v_kolon)
                          end), 'null'::jsonb));
    end if;
    if v_yeni is not null then
      v_yeni_m := jsonb_set(v_yeni_m, array[v_kolon],
        coalesce(to_jsonb(case v_bicim
                            when 'ilk4_son4' then public.erp_maske_ilk4_son4(v_yeni ->> v_kolon)
                            else public.erp_maske_son4(v_yeni ->> v_kolon)
                          end), 'null'::jsonb));
    end if;
  end loop;

  -- Gizli kipte listede olmayan kolonun değeri yazılmaz: yalnız dolu mu. dolu = SQL NULL ya da JSON null DEĞİL ve (metinse) boşluktan
  -- ibaret DEĞİL (boolean false ve 0 dolu sayılır: blokaj gibi iki durumlu alanlarda bilgi <kolon>_degisti işaretindedir). jsonb_set'in
  -- üçüncü argümanı hiçbir zaman SQL NULL olmaz.
  if v_gizli then
    for v_kolon in select jsonb_object_keys(coalesce(v_yeni, v_eski))
    loop
      if v_acik @> array[v_kolon] or v_maske ? v_kolon then
        continue;
      end if;
      if v_eski is not null then
        v_eski_m := jsonb_set(v_eski_m, array[v_kolon], jsonb_build_object('dolu', coalesce(
          case
            when (v_eski -> v_kolon) is null then false
            when jsonb_typeof(v_eski -> v_kolon) = 'null' then false
            when jsonb_typeof(v_eski -> v_kolon) = 'string' then (v_eski ->> v_kolon) ~ '[^[:space:]]'
            else true
          end, false)));
      end if;
      if v_yeni is not null then
        v_yeni_m := jsonb_set(v_yeni_m, array[v_kolon], jsonb_build_object('dolu', coalesce(
          case
            when (v_yeni -> v_kolon) is null then false
            when jsonb_typeof(v_yeni -> v_kolon) = 'null' then false
            when jsonb_typeof(v_yeni -> v_kolon) = 'string' then (v_yeni ->> v_kolon) ~ '[^[:space:]]'
            else true
          end, false)));
      end if;
    end loop;
  end if;

  -- Satır kimliği ve tenant JSONB üzerinden okunur.
  v_pk := coalesce(v_yeni ->> 'id', v_eski ->> 'id');
  v_tenant := nullif(coalesce(v_yeni ->> 'tenant_id', v_eski ->> 'tenant_id'), '')::uuid;

  if tg_op = 'UPDATE' then
    -- Fark HAM değerlerde hesaplanır; yazılan değer maskeli ya da gizlidir. Anlamlı değişiklik yoksa satır YAZILMAZ (no-op UPDATE elemesi).
    -- Maske kolonunda maskeler eşit ama ham farklıysa <kolon>_degisti; gizli kolonda HER değişimde <kolon>_degisti (dolu iki yanda aynı çıkabilir).
    v_before := '{}'::jsonb;
    v_after := '{}'::jsonb;
    for v_anahtar in select jsonb_object_keys(v_yeni)
    loop
      if v_anahtar <> all (v_atla) and (v_yeni -> v_anahtar) is distinct from (v_eski -> v_anahtar) then
        v_before := v_before || jsonb_build_object(v_anahtar, v_eski_m -> v_anahtar);
        v_after := v_after || jsonb_build_object(v_anahtar, v_yeni_m -> v_anahtar);
        if v_maske ? v_anahtar then
          if (v_eski_m -> v_anahtar) is not distinct from (v_yeni_m -> v_anahtar) then
            v_after := v_after || jsonb_build_object(v_anahtar || '_degisti', true);
          end if;
        elsif v_gizli and not (v_acik @> array[v_anahtar]) then
          v_after := v_after || jsonb_build_object(v_anahtar || '_degisti', true);
        end if;
      end if;
    end loop;
    if v_after = '{}'::jsonb then
      return new;
    end if;
  else
    v_before := v_eski_m;
    v_after := v_yeni_m;
  end if;

  -- Hata yakalayıcı YOK: fail-closed, kasıtlı (denetim yazılamazsa asıl yazım da düşer).
  insert into public.admin_audit_log (actor, table_name, row_pk, action, before, after, comment, tenant_id)
  values (
    auth.uid(),
    tg_table_name,
    v_pk,
    tg_op,
    v_before,
    v_after,
    'REC-292 DML tetigi. actor NULL ise BILINMIYOR demektir, sistem DEMEZ. '
      || 'session_user=' || session_user
      || v_ek,
    v_tenant
  );

  return case when tg_op = 'DELETE' then old else new end;
end;
$_$;


ALTER FUNCTION "public"."denetim_izi_maskeli_yaz"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."denetim_izi_maskeli_yaz"() IS 'ALT-307 ERP-1b: denetim_izi_yaz ile ayni sozlesme + maske:<kolon>=<bicim> (ilk4_son4: IBAN, son4: TCKN/VKN). Fark ham degerde, yazilan maskeli; <kolon>_degisti isareti; NULL kolon JSON null; bilinmeyen arguman 22023. FAIL-CLOSED. ALT-311: acik:<kolon> GIZLI KIP: en az bir acik: varsa acik ya da maske listesinde olmayan her kolon {"dolu": bool} yazilir (varsayilan gizli; yeni kolon otomatik gizli); guncellemede gizli kolon icin <kolon>_degisti her degisimde; bos, tekrarlanan ve cakisan acik/maske 22023.';



CREATE OR REPLACE FUNCTION "public"."denetim_izi_yaz"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $_$
declare
  v_eski    jsonb;
  v_yeni    jsonb;
  v_pk      text;
  v_tenant  uuid;
  v_before  jsonb;
  v_after   jsonb;
  v_anahtar text;
  v_atla    text[] := array['updated_at'];
  v_iste    boolean := false;
  v_arg     text;
  v_hdr     text;
  v_yontem  text;
  v_oturum  text;
  v_ek      text;
  v_cagiran text;
begin
  -- TG_ARGV sözleşmesi: `atla:<kolon>` = diff'ten ele · `yontem:iste` = başlıksızda BILINMIYOR etiketi.
  -- ALT-311: başka her bağımsız değişken (bilinmeyen anahtar, boş atla: adı, yontem: ile başka değer) 22023 verir; eskiden sessizce yok sayılırdı
  -- ve yanlış yazılmış bir tetik ne hata verirdi ne beklenen davranışı sağlardı. atla:<kolon> kolonunun varlığı burada DOĞRULANMAZ (sonradan
  -- düşürülen kolon sıcak tablonun denetimini kırmasın); o doğrulama uygulama anında ön-guard'da ve CI'dadır.
  if tg_nargs > 0 then
    foreach v_arg in array tg_argv loop
      if v_arg like 'atla:%' and length(v_arg) > 5 then
        v_atla := v_atla || substr(v_arg, 6);
      elsif v_arg = 'yontem:iste' then
        v_iste := true;
      else
        raise exception 'denetim_izi_yaz: bilinmeyen ya da bicimsiz bagimsiz degisken' using errcode = '22023';
      end if;
    end loop;
  end if;

  -- Başlıklar (PostgREST `request.headers`, anahtarlar küçük harf). Boş dize / geçersiz JSON / dışı değer = NULL.
  v_hdr := nullif(current_setting('request.headers', true), '');
  if v_hdr is not null and pg_input_is_valid(v_hdr, 'jsonb') then
    v_yontem := (v_hdr::jsonb) ->> 'x-degisiklik-yontemi';
    v_oturum := (v_hdr::jsonb) ->> 'x-degisiklik-oturumu';
  end if;
  if v_yontem is not null
     and v_yontem not in ('panel', 'liste', 'csv', 'yeniden_hesap', 'maliyet_yenileme', 'sistem') then
    v_yontem := null;
  end if;
  if v_oturum is not null
     and v_oturum !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    v_oturum := null;
  end if;
  v_ek := case
            when v_yontem is not null then ' | yontem=' || v_yontem
            when v_iste then ' | yontem=BILINMIYOR'
            else ''
          end
       || case when v_oturum is not null then ' | oturum=' || v_oturum else '' end;

  -- ALT-245 M2: katalog_yukle işlem-yerel `katalog.cagiran` ayarını yazar; kapalı listedeki değer cagiran_kaynak kolonuna gider, başka her şey NULL.
  -- KANIT DEĞİL, ATIF YARDIMI: ham SQL oturumu ayarı taklit edebilir. Etiketsiz yazımı REDDETMEK bu fonksiyonun işi değil (kayıtçıdır; ret BEFORE tetikte).
  v_cagiran := nullif(current_setting('katalog.cagiran', true), '');
  if v_cagiran is not null and v_cagiran <> all (array['panel', 'katalog_betigi', 'unopim_paketi']) then
    v_cagiran := null;
  end if;

  v_eski := case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end;
  v_yeni := case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end;

  -- Satır kimliği ve tenant JSONB üzerinden okunur: olmayan alan hatası doğmaz (REC-292 notu).
  v_pk     := coalesce(v_yeni->>'id', v_eski->>'id',
                       case when tg_table_name = 'katalog_model_stok' then coalesce(v_yeni->>'model_id', v_eski->>'model_id') end);
  v_tenant := nullif(coalesce(v_yeni->>'tenant_id', v_eski->>'tenant_id'), '')::uuid;

  if tg_op = 'UPDATE' then
    -- NO-OP UPDATE ELEMESİ: `ON CONFLICT DO UPDATE` satır değişmese de tetiği ateşler; elenmezse tablo
    -- kendi gürültüsüyle dolar. `updated_at` her tabloda, ek elemeler `atla:` argümanıyla.
    v_before := '{}'::jsonb;
    v_after  := '{}'::jsonb;
    for v_anahtar in select jsonb_object_keys(v_yeni)
    loop
      if v_anahtar <> all (v_atla) and (v_yeni->v_anahtar) is distinct from (v_eski->v_anahtar) then
        v_before := v_before || jsonb_build_object(v_anahtar, v_eski->v_anahtar);
        v_after  := v_after  || jsonb_build_object(v_anahtar, v_yeni->v_anahtar);
      end if;
    end loop;

    -- Anlamlı değişiklik yoksa satır YAZILMAZ. Fail-open DEĞİL: yazılacak bir olgu yok.
    if v_after = '{}'::jsonb then
      return new;
    end if;
  else
    v_before := v_eski;
    v_after  := v_yeni;
  end if;

  -- ⛔Hata yakalayıcı YOK — fail-closed, kasıtlı (REC-292 OPS H1).
  if v_tenant is null then
    insert into public.admin_audit_log (actor, table_name, row_pk, action, before, after, comment, cagiran_kaynak)
    values (
      auth.uid(),
      tg_table_name,
      v_pk,
      tg_op,
      v_before,
      v_after,
      'REC-292 DML tetigi. actor NULL ise BILINMIYOR demektir, sistem DEMEZ. '
        || 'session_user=' || session_user
        || ' | tenant DAMGASI VARSAYILANDIR (tabloda tenant_id yok)'
        || v_ek,
      v_cagiran
    );
  else
    insert into public.admin_audit_log (actor, table_name, row_pk, action, before, after, comment, tenant_id, cagiran_kaynak)
    values (
      auth.uid(),
      tg_table_name,
      v_pk,
      tg_op,
      v_before,
      v_after,
      'REC-292 DML tetigi. actor NULL ise BILINMIYOR demektir, sistem DEMEZ. '
        || 'session_user=' || session_user
        || v_ek,
      v_tenant,
      v_cagiran
    );
  end if;

  return case when tg_op = 'DELETE' then old else new end;
end;
$_$;


ALTER FUNCTION "public"."denetim_izi_yaz"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."denetim_izi_yaz"() IS 'REC-292: DML denetim izi. FAIL-CLOSED (hata yakalayici YOK, kasitli). tenant ve id JSONB uzerinden okunur. REC-412 Faz 0.5: TG_ARGV atla:<kolon> / yontem:iste; istek basligi x-degisiklik-yontemi ve x-degisiklik-oturumu comment alanina yazilir (istemci beyani). TRUNCATE bu tetigi ATESLEMEZ. ALT-245 M2: katalog_yukle islem-yerel katalog.cagiran ayari (panel, katalog_betigi, unopim_paketi) admin_audit_log.cagiran_kaynak kolonuna yazilir; kanit degil atif yardimidir. katalog_model_stok satir kimligi model_id. ALT-311: tanimadigi bagimsiz degiskeni (bilinmeyen anahtar, bos atla: adi, yontem:iste disinda deger) 22023 ile reddeder; atla:<kolon> kolon varligi calisma zamaninda dogrulanmaz (uygulama on-guardi ve CI dogrular). Finans sinifi tablolar (cari_finans, cari_teminat, cari_banka) denetim_izi_maskeli_yaz kullanir.';



CREATE OR REPLACE FUNCTION "public"."display_price"("p_product_id" "uuid") RETURNS numeric
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'public', 'pg_catalog'
    AS $$
  select case
           when pl.user_type = 'individual' then pp.gross_price
           else pp.net_price
         end
    from public.product_prices pp
    join public.price_lists pl on pl.id = pp.price_list_id
   where pp.product_id = p_product_id
     and pp.is_active = true
     and pp.currency = 'TRY'
   order by (pl.user_type = public.jwt_price_segment()) desc,  -- önce kendi segmentin
            (pl.user_type = 'individual') desc,                -- sonra herkese açık liste
            pp.valid_from desc
   limit 1
$$;


ALTER FUNCTION "public"."display_price"("p_product_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."jwt_tenant_id"() RETURNS "uuid"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_catalog'
    AS $$
DECLARE
  claims_str text;
  tenant_id_val text;
BEGIN
  -- Extract raw JWT claims string safely
  claims_str := current_setting('request.jwt.claims', true);
  
  IF claims_str IS NULL OR claims_str = '' THEN
    RETURN 'd3b07384-d113-495f-a558-8c38634e0000'::uuid;
  END IF;
  
  -- Parse JSON and extract app_metadata -> tenant_id
  tenant_id_val := claims_str::jsonb -> 'app_metadata' ->> 'tenant_id';
  
  IF tenant_id_val IS NULL OR tenant_id_val = '' THEN
    RETURN 'd3b07384-d113-495f-a558-8c38634e0000'::uuid;
  END IF;
  
  RETURN tenant_id_val::uuid;
EXCEPTION
  WHEN OTHERS THEN
    RETURN 'd3b07384-d113-495f-a558-8c38634e0000'::uuid;
END;
$$;


ALTER FUNCTION "public"."jwt_tenant_id"() OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."products" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "brand" "text" NOT NULL,
    "price" numeric(10,2) DEFAULT 0.00,
    "sku" "text" NOT NULL,
    "category_id" "uuid",
    "subcategory_id" "uuid",
    "status" "text" DEFAULT 'draft'::"text" NOT NULL,
    "is_featured" boolean DEFAULT false NOT NULL,
    "technical_specs" "jsonb",
    "stock_qty" integer DEFAULT 0,
    "low_stock_threshold" integer DEFAULT 10,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "low_stock_override" boolean DEFAULT false NOT NULL,
    "purchase_price" numeric(12,2) DEFAULT 0 NOT NULL,
    "slug" "text",
    "model_code" "text",
    "warehouse_location" "text",
    "supplier_name" "text",
    "family_id" "uuid",
    "tenant_id" "uuid" DEFAULT "public"."jwt_tenant_id"() NOT NULL,
    "purchase_currency" character varying(3) DEFAULT 'TRY'::character varying NOT NULL,
    "barcode" "text",
    "tax_rate" numeric(5,2) DEFAULT 20.00 NOT NULL,
    "is_taxable" boolean DEFAULT true NOT NULL,
    "weight_kg" numeric(10,3),
    "width_mm" numeric(10,1),
    "height_mm" numeric(10,1),
    "depth_mm" numeric(10,1),
    "deleted_at" timestamp with time zone,
    "description_i18n" "jsonb",
    "purchase_rate_to_base" numeric(18,6),
    "cost_in_base" numeric(14,4),
    "last_purchase_cost" numeric,
    "last_purchase_currency" character(3),
    "last_purchased_at" timestamp with time zone,
    "name_i18n" "jsonb",
    CONSTRAINT "products_last_purchase_cost_check" CHECK (("last_purchase_cost" >= (0)::numeric)),
    CONSTRAINT "products_purchase_price_nonneg" CHECK (("purchase_price" >= (0)::numeric)),
    CONSTRAINT "products_sku_adres_ayirici_yok" CHECK (("sku" !~* '(^p-|-p-)'::"text")),
    CONSTRAINT "products_sku_format_check" CHECK (("sku" ~ '^[A-Z0-9-]+$'::"text")),
    CONSTRAINT "products_status_check" CHECK (("status" = ANY (ARRAY['active'::"text", 'draft'::"text", 'archived'::"text"])))
);


ALTER TABLE "public"."products" OWNER TO "postgres";


COMMENT ON COLUMN "public"."products"."model_code" IS 'Distributor/Manufacturer model code (MPN). Display on PDP as Model; fallback to SKU if null.';



COMMENT ON COLUMN "public"."products"."purchase_rate_to_base" IS 'Alış anı TCMB kuru (snapshot). İlk backfill = backfill günü Efektif Satış; gerçek alım-anı kuru T010 Satınalma ile gelecek.';



COMMENT ON COLUMN "public"."products"."cost_in_base" IS 'Donmuş TL maliyet = purchase_price × purchase_rate_to_base (purchase_currency=TRY ise kur 1).';



CREATE OR REPLACE FUNCTION "public"."display_price"("p" "public"."products") RETURNS numeric
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'public', 'pg_catalog'
    AS $$
  select case
           when pl.user_type = 'individual' then pp.gross_price
           else pp.net_price
         end
    from public.product_prices pp
    join public.price_lists pl on pl.id = pp.price_list_id
   where pp.product_id = p.id
     and pp.is_active = true
     and pp.currency = 'TRY'
   order by (pl.user_type = public.jwt_price_segment()) desc,  -- önce kendi segmentin
            (pl.user_type = 'individual') desc,                -- sonra herkese açık liste
            pp.valid_from desc
   limit 1
$$;


ALTER FUNCTION "public"."display_price"("p" "public"."products") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."display_price"("p" "public"."products") IS 'Vitrin fiyatı (PostgREST computed column): motor cache''inden çağıranın segmentine uygun satır. Bireysel/anon → brüt (KDV dahil), bayi/kurumsal → net. Fiyat yoksa NULL → "Teklif Alın".';



CREATE OR REPLACE FUNCTION "public"."display_price_tax_included"("p" "public"."products") RETURNS boolean
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'public', 'pg_catalog'
    AS $$
  select public.jwt_price_segment() = 'individual'
$$;


ALTER FUNCTION "public"."display_price_tax_included"("p" "public"."products") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."display_price_tax_included"("p" "public"."products") IS 'display_price KDV dahil mi? (bireysel/anon = true). Satır parametresi PostgREST computed column sözleşmesi gereği; değer segmentten türer.';



CREATE OR REPLACE FUNCTION "public"."enforce_invoice_only_for_paid_order"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  odeme text;
BEGIN
  SELECT payment_status INTO odeme
  FROM public.venthub_orders WHERE id = NEW.order_id;

  IF odeme IS DISTINCT FROM 'paid' THEN
    RAISE EXCEPTION
      'Faturalandirma yalnizca odemesi tamamlanmis siparis icin yapilabilir (siparis odeme durumu: %). Cetvel: legal-compliance-standard 2.3',
      COALESCE(odeme, 'YOK');
  END IF;

  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."enforce_invoice_only_for_paid_order"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."enforce_quote_status_transition"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public', 'pg_temp'
    AS $$
declare
  izinli boolean := false;
begin
  -- GİRİŞ KİLİDİ (§4 "GİRİŞLER") — belge yalnız iki kapıdan doğar.
  if tg_op = 'INSERT' then
    if new.status not in ('draft', 'requested') then
      raise exception 'giris kilidi: teklif yalnizca draft ya da requested olarak acilabilir (denenen: %)', new.status
        using errcode = 'P0001';
    end if;
    return new;
  end if;

  -- MUHATAP KİLİDİ ÖN KORUMALARI (durum değişmese de çalışır): muhatap kanıtı user_id boşluğuna dayanır, o yüzden
  -- (1) dolu user_id boşaltılamaz, (2) kabul/dönüşüm yazılırken user_id aynı güncellemede değiştirilemez.
  if old.user_id is not null and new.user_id is null then  -- [KAPI:user_bosalt]
    raise exception 'muhatap kilidi: dolu user_id bosaltilamaz (cetvel §2.5)'
      using errcode = 'P0001';
  end if;
  if new.status in ('accepted', 'converted') and old.status is distinct from new.status
     and old.user_id is distinct from new.user_id then  -- [KAPI:user_ayni_update]
    raise exception 'muhatap kilidi: durum ve user_id ayni guncellemede degisemez (cetvel §2.5)'
      using errcode = 'P0001';
  end if;

  -- KABUL SONRASI DONDURMA: kabul edilmiş teklifte kabulü tanımlayan alanlar (kanal, revizyon, damga, tutar, para birimi) değişemez.
  -- accept_ip bu listede değildir (maskeleme temizler). Satır karşılaştırması NULL'a duyarlıdır (`is distinct from`).
  if new.status in ('accepted', 'converted') and old.status = 'accepted'
     and (old.accept_channel, old.accepted_revision_no, old.accepted_at, old.total_amount, old.currency)
         is distinct from
         (new.accept_channel, new.accepted_revision_no, new.accepted_at, new.total_amount, new.currency) then  -- [KAPI:dondur]
    raise exception 'muhatap kilidi: kabul sonrasi kabul alanlari degisemez (cetvel §2.5.1)'
      using errcode = 'P0001';
  end if;

  if old.status = new.status then
    return new;
  end if;

  -- İZİNLİ GEÇİŞLER — SSOT aynası (yukarıdaki sözdizimi sözleşmesine tabi)
  if old.status = 'requested' and new.status in ('draft', 'rejected') then
    izinli := true;
  end if;
  if old.status = 'draft' and new.status in ('quoted', 'cancelled') then
    izinli := true;
  end if;
  if old.status = 'quoted' and new.status in ('accepted', 'rejected', 'expired', 'superseded', 'cancelled') then
    izinli := true;
  end if;
  if old.status = 'accepted' and new.status in ('converted') then
    izinli := true;
  end if;

  if not izinli then
    raise exception 'gecersiz teklif durum gecisi: % -> %', old.status, new.status
      using errcode = 'P0001';
  end if;

  -- 'converted' bağlantı + kod yolundan gelen kabulde kapalıdır: eski kanal link_code ise ya da teklifin kabul kanıtı varsa (kanal sonradan
  -- değiştirilmiş olsa bile) reddedilir.
  if new.status = 'converted' and (
       old.accept_channel is not distinct from 'link_code'  -- [KAPI:converted_kanit]
       or exists (select 1 from public.teklif_kabul_kaniti k
                   where k.eylem = 'kabul' and k.quote_id = new.id and k.tenant_id = new.tenant_id)
     ) then
    raise exception 'muhatap kilidi: baglanti + kod yolundan gelen kabul converted olamaz (cetvel §2.5.1)'
      using errcode = 'P0001';
  end if;

  -- ⭐ MUHATAP KİLİDİ (§2.5 / §15 R15): hesapsız belge ONAY yönüne yürüyemez; TEK İSTİSNA bağlantı + kod kanıtıdır (§2.5.1).
  -- Kapsam user_id'nin ŞİMDİKİ değerine bağlı DEĞİLDİR: önce ya da sonra boş olan ya da kanalı 'link_code' olan her kabul kanıt ister.
  -- 'converted' bu yoldaki kabullerde kapalı kalır (kapsam dışı). Kapı kanal adına değil KANIT SATIRINA bağlıdır: eylem = 'kabul', aynı teklif
  -- + kiracı + kabul edilen revizyon; tutar, para birimi ve alıcı türü kanıtla aynı. Karşılaştırmalar `is distinct from` ile (NULL geçirmez).
  if new.status in ('accepted', 'converted')
     and (old.user_id is null or new.user_id is null or new.accept_channel is not distinct from 'link_code') then
    if new.status = 'converted'
       or new.buyer_kind is null
       or new.accept_channel is distinct from 'link_code'
       or new.accepted_at is null
       or not exists (
         -- [KAPI:kanit]
         select 1
           from public.teklif_kabul_kaniti k
          where k.eylem = 'kabul'
            and k.quote_id = new.id
            and k.tenant_id = new.tenant_id
            and k.revision_no is not distinct from new.accepted_revision_no
            and k.toplam_kdv_haric is not distinct from new.total_amount
            and k.para_birimi is not distinct from new.currency
            and k.buyer_kind is not distinct from new.buyer_kind
            and k.maske_at is null
       ) then
      raise exception 'muhatap kilidi: hesapsiz teklif % durumuna gecemez (cetvel §2.5)', new.status
        using errcode = 'P0001';
    end if;
  end if;

  -- EK TEYİT: kanıt teyit istiyorsa kabul, satıcı teyidi (damga + teyit eden) kanıttan SONRA yazılmadıkça geçmez; user_id'den bağımsızdır.
  if new.status = 'accepted' and exists (
       select 1
         from public.teklif_kabul_kaniti k
        where k.eylem = 'kabul'  -- [KAPI:teyit]
          and k.quote_id = new.id
          and k.tenant_id = new.tenant_id
          and k.revision_no is not distinct from new.accepted_revision_no
          and k.teyit_gerekli
          and not (new.accept_confirmed_at is not null and new.accept_confirmed_by is not null
                   and new.accept_confirmed_at >= k.sunucu_damgasi)
     ) then
    raise exception 'muhatap kilidi: bu kabul ek satici teyidi ister (cetvel §2.5.1)'
      using errcode = 'P0001';
  end if;

  -- SÜRE VE SÜRÜM KAPISI (§6 kapı 2, §5/3, §7.2) — 'accepted' yazan HER çağıran için (admin ve service_role dahil).
  if new.status = 'accepted' then
    if new.superseded_by is not null
       or public.teklif_suresi_doldu(new.valid_until)  -- [KAPI:sure]
       or new.accepted_revision_no is distinct from new.revision_no then
      raise exception 'kabul kapisi: teklif guncel degil, suresi gecmis ya da kabul edilen revizyon yazili degil (cetvel §6, §7.2)'
        using errcode = 'P0001';
    end if;
  end if;

  -- YAYIM KAPISI (§6, §15 R10) — süresiz ya da para birimsiz belge yayımlanamaz.
  if new.status = 'quoted' and (new.valid_until is null or new.currency is null) then
    raise exception 'yayim kapisi: draft -> quoted icin valid_until ve currency zorunlu (cetvel §6/R10)'
      using errcode = 'P0001';
  end if;

  -- DÖNÜŞÜM KAPISI (§10)
  if new.status = 'converted' and new.converted_order_id is null then
    raise exception 'donusum kapisi: converted_order_id olmadan converted yazilamaz (cetvel §10)'
      using errcode = 'P0001';
  end if;

  return new;
end;
$$;


ALTER FUNCTION "public"."enforce_quote_status_transition"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."enforce_role_change"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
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
$$;


ALTER FUNCTION "public"."enforce_role_change"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."erp_agac_dongu_kapisi"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_ust uuid;
  v_dongu boolean := false;
begin
  if auth.uid() is not null and new.tenant_id is distinct from public.erp_kiracim() then
    raise exception 'erp_agac_dongu_kapisi: kiraci disi yazim' using errcode = '42501';
  end if;
  if tg_table_name = 'cari' then
    v_ust := new.ana_cari_id;
  elsif tg_table_name = 'yer' then
    v_ust := new.ust_id;
  else
    raise exception 'erp_agac_dongu_kapisi: bilinmeyen tablo' using errcode = '22023';
  end if;
  if v_ust is null then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(new.tenant_id::text || ':' || tg_table_name || ':agac', 0));
  if tg_table_name = 'cari' then
    with recursive atalar (id, ust) as (
      select c.id, c.ana_cari_id from public.cari c where c.tenant_id = new.tenant_id and c.id = v_ust
      union
      select c.id, c.ana_cari_id from public.cari c join atalar a on c.id = a.ust where c.tenant_id = new.tenant_id
    )
    select exists (select 1 from atalar a where a.id = new.id) into v_dongu;
  else
    with recursive atalar (id, ust) as (
      select y.id, y.ust_id from public.yer y where y.tenant_id = new.tenant_id and y.id = v_ust
      union
      select y.id, y.ust_id from public.yer y join atalar a on y.id = a.ust where y.tenant_id = new.tenant_id
    )
    select exists (select 1 from atalar a where a.id = new.id) into v_dongu;
  end if;
  if v_dongu then
    raise exception 'erp_agac_dongu_kapisi: agac dongusu' using errcode = '23514';
  end if;
  return new;
end
$$;


ALTER FUNCTION "public"."erp_agac_dongu_kapisi"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."erp_agac_dongu_kapisi"() IS 'Ağaç döngü kapısı (cari.ana_cari_id, yer.ust_id): kiracı kapısı, kiracı+tablo başına advisory kilit, özyinelemeli atalar taraması; döngü 23514. ALT-307 ERP-1b.';



CREATE OR REPLACE FUNCTION "public"."erp_alan_modul_mu"("p_alan" "text", "p_modul" "text") RETURNS boolean
    LANGUAGE "sql" IMMUTABLE
    SET "search_path" TO ''
    AS $$
  select coalesce(
    case p_alan
      when 'siparis' then p_modul in ('satis', 'cari')
      when 'lojistik' then p_modul in ('satis', 'stok')
      when 'iade' then p_modul in ('servis', 'satis')
      when 'servis' then p_modul in ('servis', 'cari')
      when 'teklif' then p_modul in ('satis', 'cari')
      when 'kupon' then p_modul = 'magaza'
      when 'urun' then p_modul = 'katalog'
      when 'kategori' then p_modul = 'katalog'
      when 'stok' then p_modul = 'stok'
      when 'stok-ayar' then p_modul = 'stok'
      when 'fiyat' then p_modul = 'katalog'
      when 'satinalma' then p_modul = 'satinalma'
      when 'fatura' then p_modul = 'muhasebe'
      when 'site-ayar' then p_modul = 'magaza'
      else false
    end,
    false)
$$;


ALTER FUNCTION "public"."erp_alan_modul_mu"("p_alan" "text", "p_modul" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."erp_alan_modul_mu"("p_alan" "text", "p_modul" "text") IS 'İç yardımcı: firma rolü alanının modüle eşlenip eşlenmediği (moduller.js ALAN_MODUL, 14 alan). Bilinmeyen alan ya da NULL modül = false. ALT-276 ERP-1a.';



CREATE OR REPLACE FUNCTION "public"."erp_cari_finans_tohumu"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $_$
declare
  v_vade integer := 30;
  v_odeme text := 'havale';
  v_ayar jsonb;
  v_t text;
begin
  select fa.deger into v_ayar
    from public.firma_ayar fa
   where fa.tenant_id = new.tenant_id and fa.alan = 'cari';
  if v_ayar is not null then
    v_t := v_ayar ->> 'vade';
    if v_t ~ '^[0-9]{1,4}$' then
      v_vade := v_t::integer;
    end if;
    v_t := v_ayar ->> 'odeme';
    if v_t in ('pesin', 'havale', 'cek', 'senet', 'kart') then
      v_odeme := v_t;
    end if;
  end if;
  insert into public.cari_finans (tenant_id, cari_id, vade_gun, odeme)
  values (new.tenant_id, new.id, v_vade, v_odeme);
  return new;
end
$_$;


ALTER FUNCTION "public"."erp_cari_finans_tohumu"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."erp_cari_finans_tohumu"() IS 'AFTER INSERT cari: cari_finans satırını firma_ayar cari alanındaki vade/odeme ile (yoksa 30 gün / havale) açar; yalnız yeni satırın kiracısının ayarını okur. ALT-307 ERP-1b.';



CREATE OR REPLACE FUNCTION "public"."erp_eylem_k"("p_eylem" "text") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select coalesce(public.erp_yetki_ic(null::text, p_eylem), false)
$$;


ALTER FUNCTION "public"."erp_eylem_k"("p_eylem" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."erp_eylem_k"("p_eylem" "text") IS 'Çağıran için modülsüz (rol düzeyi) eylem kararı: kullanici, ayar, gor vb. Paket kapısı uygulanmaz. FAIL-CLOSED. ALT-276 ERP-1a.';



CREATE OR REPLACE FUNCTION "public"."erp_kiracim"() RETURNS "uuid"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select up.tenant_id
    from public.user_profiles up
   where up.id = (select auth.uid())
     and up.role::text <> 'user'
$$;


ALTER FUNCTION "public"."erp_kiracim"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."erp_kiracim"() IS 'Çağıranın ERP kiracısı: user_profiles.tenant_id; oturum, profil yoksa ya da rol user (panelsiz) ise NULL. jwt_tenant_id() gibi varsayılan kiracıya DÜŞMEZ. ALT-276 ERP-1a.';



CREATE OR REPLACE FUNCTION "public"."erp_kod_tetigi"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $_$
declare
  v_tur text := tg_argv[0];
  v_on text;
  v_sayi bigint;
begin
  if auth.uid() is not null and new.tenant_id is distinct from public.erp_kiracim() then
    raise exception 'erp_kod_tetigi: kiraci disi yazim' using errcode = '42501';
  end if;
  v_on := case v_tur when 'cari' then 'C' when 'proje' then 'P' when 'yer' then 'Y' end;
  if v_on is null then
    raise exception 'erp_kod_tetigi: bilinmeyen tur' using errcode = '22023';
  end if;

  if tg_op = 'UPDATE' then
    if new.kod is distinct from old.kod then
      raise exception 'erp_kod_tetigi: kod degistirilemez' using errcode = '23514';
    end if;
    return new;
  end if;

  if new.kod is null then
    v_sayi := public.erp_sayac_al(new.tenant_id, v_tur);
    -- erp_sayac.son integer: üretilen sayı 9 haneyi aşarsa açık hata (aksi hâlde her açılış CHECK adıyla düşerdi). İşlem geri alınır, sayaç artmaz.
    if v_sayi > 999999999 then
      raise exception 'kod sayaci 9 hane sinirini asti' using errcode = '23514';
    end if;
    -- lpad hedef uzunluktan uzun metni KESER: 5 haneli sayıda geniş yer ayrılır.
    new.kod := v_on || '-' || lpad(v_sayi::text, greatest(4, char_length(v_sayi::text)), '0');
  else
    -- Verilmiş kod (yalnız service_role içe aktarımı): ÖNCE biçim (10+ haneli koddan ::integer taşması 22003 doğmasın), sonra sayaç.
    if new.kod !~ ('^' || v_on || '-[0-9]{4,9}$') then
      raise exception 'erp_kod_tetigi: kod bicimi gecersiz' using errcode = '23514';
    end if;
    v_sayi := substr(new.kod, 3)::bigint;
    insert into public.erp_sayac as s (tenant_id, tur, son)
    values (new.tenant_id, v_tur, v_sayi::integer)
    on conflict (tenant_id, tur) do update set son = greatest(s.son, excluded.son);
  end if;
  return new;
end
$_$;


ALTER FUNCTION "public"."erp_kod_tetigi"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."erp_kod_tetigi"() IS 'Kayıt kodu tetiği (cari C-0001, proje P-0001, yer Y-0001; tg_argv[0] = tur). İlk adım kiracı kapısı. Kod yalnız tetik yazar; UPDATE ile değişmez; verilmiş kod biçim doğrulamasından sonra sayacı greatest ile yükseltir; 9 hane aşılırsa 23514. ALT-307 ERP-1b.';



CREATE OR REPLACE FUNCTION "public"."erp_kullanici_kiraci_kapisi"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_sorumlu_bak boolean := true;
  v_kullanici_bak boolean := true;
begin
  -- Denetim YALNIZ eklemede ve DEĞİŞEN alanlarda koşar (tenant_id değişimi ikisini de yeniden açar). Niçin: KVKK anonimleştirmesi
  -- (erp_kvkk_temizle: `update cari set kullanici_id = null`) bu tetiği tetikler; sorumlunun profili sonradan başka kiracıya
  -- taşınmışsa DEĞİŞMEYEN sorumlu_id'yi yeniden denetlemek 23514 verir ve bütün anonimleştirmeyi geri alırdı (denetim bulgusu 4).
  -- OLD yalnız UPDATE'te okunur (INSERT'te atanmamıştır).
  if tg_op = 'UPDATE' then
    v_sorumlu_bak := new.sorumlu_id is distinct from old.sorumlu_id or new.tenant_id is distinct from old.tenant_id;
    if tg_table_name = 'cari' then
      v_kullanici_bak := new.kullanici_id is distinct from old.kullanici_id or new.tenant_id is distinct from old.tenant_id;
    end if;
  end if;
  if v_sorumlu_bak and new.sorumlu_id is not null and not exists (
    select 1 from public.user_profiles up where up.id = new.sorumlu_id and up.tenant_id = new.tenant_id
  ) then
    raise exception 'erp_kullanici_kiraci_kapisi: sorumlu kullanici bu kiracida degil' using errcode = '23514';
  end if;
  -- İç içe IF kasıtlı: PL/pgSQL ifadeyi ilk koşuda çözer, `and` kısa devresi alan çözümlemesini atlatmaz; proje satırında kullanici_id
  -- alanı YOKTUR ve tek ifadede (tg_table_name = 'cari' and new.kullanici_id ...) proje tetiği "record new has no field" ile düşerdi.
  if tg_table_name = 'cari' then
    if v_kullanici_bak and new.kullanici_id is not null and not exists (
      select 1 from public.user_profiles up where up.id = new.kullanici_id and up.tenant_id = new.tenant_id
    ) then
      raise exception 'erp_kullanici_kiraci_kapisi: bagli kullanici bu kiracida degil' using errcode = '23514';
    end if;
  end if;
  return new;
end
$$;


ALTER FUNCTION "public"."erp_kullanici_kiraci_kapisi"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."erp_kullanici_kiraci_kapisi"() IS 'cari.sorumlu_id, cari.kullanici_id ve proje.sorumlu_id aynı kiracıdaki user_profiles satırını göstermeli; aksi 23514. Denetim yalnız eklemede ve DEĞİŞEN alanlarda (tenant_id değişimi dahil) koşar: taşınmış sorumlu KVKK anonimleştirmesini düşürmez. ALT-307 ERP-1b.';



CREATE OR REPLACE FUNCTION "public"."erp_kvkk_temizle"("p_user_id" "uuid", "p_dry_run" boolean) RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_cari integer;
  v_tercih integer;
begin
  select count(*) into v_cari from public.cari c where c.kullanici_id = p_user_id;
  select count(*) into v_tercih from public.kullanici_tercih kt where kt.kullanici_id = p_user_id;
  if not p_dry_run then
    update public.cari c set kullanici_id = null where c.kullanici_id = p_user_id;
    delete from public.kullanici_tercih kt where kt.kullanici_id = p_user_id;
  end if;
  return jsonb_build_object('cari_kullanici_id', v_cari, 'kullanici_tercih', v_tercih);
end
$$;


ALTER FUNCTION "public"."erp_kvkk_temizle"("p_user_id" "uuid", "p_dry_run" boolean) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."erp_kvkk_temizle"("p_user_id" "uuid", "p_dry_run" boolean) IS 'İç (kimseye açık değil): KVKK silme talebinde cari.kullanici_id bağını koparır ve kullanici_tercih satırlarını siler; dry_run yazmaz. Sayıları jsonb döner. cari_yetkili/cari_adres kalır (saklama kararı OPS-748). ALT-307 ERP-1b.';



CREATE OR REPLACE FUNCTION "public"."erp_maske_ilk4_son4"("p_deger" "text") RETURNS "text"
    LANGUAGE "sql" IMMUTABLE
    SET "search_path" TO ''
    AS $$
  select case
           when p_deger is null then null
           when char_length(s.d) <= 8 then repeat('*', char_length(s.d))
           else left(s.d, 4) || repeat('*', char_length(s.d) - 8) || right(s.d, 4)
         end
    from (select upper(regexp_replace(p_deger, '[[:space:]]', '', 'g')) as d) s
$$;


ALTER FUNCTION "public"."erp_maske_ilk4_son4"("p_deger" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."erp_maske_ilk4_son4"("p_deger" "text") IS 'Saf yardımcı (denetim izi için): boşlukları siler, büyük harfe çevirir; NULL → NULL; 8 karakter ve altı hep *; aksi hâlde ilk 4 + * tekrarı + son 4 (26 haneli IBAN: 18 yıldız). Yalnız denetim_izi_maskeli_yaz çağırır. ALT-307 ERP-1b.';



CREATE OR REPLACE FUNCTION "public"."erp_maske_son4"("p_deger" "text") RETURNS "text"
    LANGUAGE "sql" IMMUTABLE
    SET "search_path" TO ''
    AS $$
  select case
           when p_deger is null then null
           when char_length(s.d) <= 4 then repeat('*', char_length(s.d))
           else repeat('*', char_length(s.d) - 4) || right(s.d, 4)
         end
    from (select upper(regexp_replace(p_deger, '[[:space:]]', '', 'g')) as d) s
$$;


ALTER FUNCTION "public"."erp_maske_son4"("p_deger" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."erp_maske_son4"("p_deger" "text") IS 'Saf yardımcı (denetim izi için): boşlukları siler, büyük harfe çevirir; NULL → NULL; 4 karakter ve altı hep *; aksi hâlde * tekrarı + son 4 (11 haneli TCKN: 7 yıldız, 10 haneli VKN: 6). Yalnız denetim_izi_maskeli_yaz çağırır. ALT-307 ERP-1b.';



CREATE OR REPLACE FUNCTION "public"."erp_proje_durum_tetigi"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  if new.tenant_id is distinct from old.tenant_id then
    raise exception 'erp_proje_durum_tetigi: tenant_id degistirilemez' using errcode = '23514';
  end if;
  if old.durum = 'kazanildi' and new.durum is distinct from old.durum then
    raise exception 'erp_proje_durum_tetigi: kazanildi durumundan cikis yok' using errcode = '23514';
  end if;
  return new;
end
$$;


ALTER FUNCTION "public"."erp_proje_durum_tetigi"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."erp_proje_durum_tetigi"() IS 'Satış Projesi durum geçişi: yalnız kazanildi durumundan çıkış yasak (23514); tenant_id değişimi reddedilir. ALT-307 ERP-1b.';



CREATE OR REPLACE FUNCTION "public"."erp_sayac_al"("p_tenant_id" "uuid", "p_tur" "text") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_son integer;
begin
  if p_tenant_id is null or p_tur is null then
    raise exception 'erp_sayac_al: kiraci ve tur zorunlu' using errcode = '22004';
  end if;
  insert into public.erp_sayac as s (tenant_id, tur, son)
  values (p_tenant_id, p_tur, 1)
  on conflict (tenant_id, tur) do update set son = s.son + 1
  returning s.son into v_son;
  return v_son;
end
$$;


ALTER FUNCTION "public"."erp_sayac_al"("p_tenant_id" "uuid", "p_tur" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."erp_sayac_al"("p_tenant_id" "uuid", "p_tur" "text") IS 'Kiracı + tür için bir sonraki kayıt sayısını verir (cari, proje, yer). Yalnız kod tetikleri çağırır: hiçbir istemci rolüne EXECUTE yok. Satır kilidi işlem sonuna kadar sürer. ALT-276 ERP-1a.';



CREATE OR REPLACE FUNCTION "public"."erp_yetki_alan_k"("p_alan" "text", "p_eylem" "text") RETURNS boolean
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_uid uuid := auth.uid();
  v_kiraci uuid;
  v_profil_rol text;
  v_atanan uuid;
  v_rol_id uuid;
  v_sistem boolean;
  v_moduller text[];
  v_eylemler text[];
begin
  if v_uid is null or p_alan is null or p_eylem is null or p_eylem not in ('gor', 'ekle', 'degistir', 'sil') then
    return false;
  end if;

  select up.tenant_id, up.role::text
    into v_kiraci, v_profil_rol
    from public.user_profiles up
   where up.id = v_uid;

  if v_kiraci is null or v_profil_rol is null or v_profil_rol = 'user' then
    return false;
  end if;

  -- alan satış modülünün alanı olmalı; paket kapısı: satis modülü kiracının aboneliğinde olmalı
  if not public.erp_alan_modul_mu(p_alan, 'satis') then
    return false;
  end if;
  if not exists (select 1 from public.tenant_modules tm where tm.tenant_id = v_kiraci and tm.modul = 'satis') then
    return false;
  end if;

  select kr.rol_id into v_atanan
    from public.kullanici_rol kr
   where kr.tenant_id = v_kiraci and kr.kullanici_id = v_uid;

  if v_atanan is not null then
    select tr.id, tr.sistem, tr.moduller, tr.eylemler
      into v_rol_id, v_sistem, v_moduller, v_eylemler
      from public.tenant_roles tr
     where tr.tenant_id = v_kiraci and tr.id = v_atanan;
  else
    select tr.id, tr.sistem, tr.moduller, tr.eylemler
      into v_rol_id, v_sistem, v_moduller, v_eylemler
      from public.tenant_roles tr
     where tr.tenant_id = v_kiraci and tr.sistem and tr.kod = v_profil_rol;
  end if;

  if v_rol_id is null then
    return false;
  end if;

  if v_sistem then
    return coalesce('satis' = any (v_moduller) and p_eylem = any (v_eylemler), false);
  end if;

  return exists (
    select 1
      from public.role_permissions rp
     where rp.tenant_id = v_kiraci
       and rp.rol_id = v_rol_id
       and rp.alan = p_alan
       and (case p_eylem when 'gor' then rp.g when 'ekle' then rp.e when 'degistir' then rp.d else rp.s end)
  );
end
$$;


ALTER FUNCTION "public"."erp_yetki_alan_k"("p_alan" "text", "p_eylem" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."erp_yetki_alan_k"("p_alan" "text", "p_eylem" "text") IS 'Çağıran için ALAN + eylem kararı (erp_yetki_k modül düzeyindedir, bu alan düzeyindedir). FAIL-CLOSED: oturum yok, panelsiz profil, kiracı yok, satis paketi yok, rol çözülemedi, kayıt yok → false. Politikalarda (select public.erp_yetki_alan_k(...)) kalıbıyla çağrılır. STS-46.';



CREATE OR REPLACE FUNCTION "public"."erp_yetki_ic"("p_modul" "text", "p_eylem" "text") RETURNS boolean
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_uid uuid := auth.uid();
  v_kiraci uuid;
  v_profil_rol text;
  v_atanan uuid;
  v_rol_id uuid;
  v_sistem boolean;
  v_moduller text[];
  v_eylemler text[];
begin
  if v_uid is null or p_eylem is null then
    return false;
  end if;

  select up.tenant_id, up.role::text
    into v_kiraci, v_profil_rol
    from public.user_profiles up
   where up.id = v_uid;

  -- Profil yok, kiracı NULL ya da PANELSIZ (site müşterisi): kullanici_rol satırı olsa bile hiçbir şey vermez.
  if v_kiraci is null or v_profil_rol is null or v_profil_rol = 'user' then
    return false;
  end if;

  -- Paket kapısı: modül kiracının aboneliğinde değilse kapalı.
  if p_modul is not null and not exists (
    select 1 from public.tenant_modules tm
     where tm.tenant_id = v_kiraci and tm.modul = p_modul
  ) then
    return false;
  end if;

  -- Rol çözümü: atanmış rol varsa o (sistem ya da firma), yoksa profil rolü adlı sistem rolü.
  select kr.rol_id into v_atanan
    from public.kullanici_rol kr
   where kr.tenant_id = v_kiraci and kr.kullanici_id = v_uid;

  if v_atanan is not null then
    select tr.id, tr.sistem, tr.moduller, tr.eylemler
      into v_rol_id, v_sistem, v_moduller, v_eylemler
      from public.tenant_roles tr
     where tr.tenant_id = v_kiraci and tr.id = v_atanan;
  else
    select tr.id, tr.sistem, tr.moduller, tr.eylemler
      into v_rol_id, v_sistem, v_moduller, v_eylemler
      from public.tenant_roles tr
     where tr.tenant_id = v_kiraci and tr.sistem and tr.kod = v_profil_rol;
  end if;

  -- Rol çözülemedi: kapalı (atanan rol bulunamadıysa profil rolüne düşülmez).
  if v_rol_id is null then
    return false;
  end if;

  -- Sistem rolü: modül ∈ moduller ve eylem ∈ eylemler.
  if v_sistem then
    return coalesce((p_modul is null or p_modul = any (v_moduller)) and p_eylem = any (v_eylemler), false);
  end if;

  -- Firma rolü. 'kullanici' ve 'firma_ayar' firma rolüne hiç verilmez (yalnız sistem rollerinde).
  if p_eylem in ('kullanici', 'firma_ayar') then
    return false;
  end if;

  if p_eylem in ('gor', 'ekle', 'degistir', 'sil') then
    return exists (
      select 1
        from public.role_permissions rp
       where rp.tenant_id = v_kiraci
         and rp.rol_id = v_rol_id
         and (case p_eylem when 'gor' then rp.g when 'ekle' then rp.e when 'degistir' then rp.d else rp.s end)
         and (p_modul is null or public.erp_alan_modul_mu(rp.alan, p_modul))
    );
  end if;

  -- onayla / maliyet / ayar: rolün eylem listesinden; modül, rolün görebildiği bir alanla açık olmalı.
  if p_eylem not in ('onayla', 'maliyet', 'ayar') or not coalesce(p_eylem = any (v_eylemler), false) then
    return false;
  end if;

  return p_modul is null or exists (
    select 1
      from public.role_permissions rp
     where rp.tenant_id = v_kiraci
       and rp.rol_id = v_rol_id
       and rp.g
       and public.erp_alan_modul_mu(rp.alan, p_modul)
  );
end
$$;


ALTER FUNCTION "public"."erp_yetki_ic"("p_modul" "text", "p_eylem" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."erp_yetki_ic"("p_modul" "text", "p_eylem" "text") IS 'İç tek karar noktası (kimseye açık değil): erp_yetki_k ve erp_eylem_k bunu çağırır. FAIL-CLOSED; panelsiz (user) false; kullanici_rol sistem ya da firma rolünü gösterebilir. ALT-276 ERP-1a.';



CREATE OR REPLACE FUNCTION "public"."erp_yetki_k"("p_modul" "text", "p_eylem" "text") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select coalesce(
    p_modul = any (array['satis', 'cari', 'stok', 'satinalma', 'servis', 'uretim', 'muhasebe', 'magaza', 'katalog'])
    and public.erp_yetki_ic(p_modul, p_eylem),
    false)
$$;


ALTER FUNCTION "public"."erp_yetki_k"("p_modul" "text", "p_eylem" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."erp_yetki_k"("p_modul" "text", "p_eylem" "text") IS 'Çağıran için modül + eylem kararı (satır argümanı yok; politikalarda (select public.erp_yetki_k(...)) initplan kalıbıyla). Bilinmeyen/NULL modül, oturum yok, panelsiz, paket dışı = false. ALT-276 ERP-1a.';



CREATE OR REPLACE FUNCTION "public"."erp_yetkilerim"() RETURNS TABLE("modul" "text", "eylem" "text")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select m.modul, e.eylem
    from unnest(array['satis', 'cari', 'stok', 'satinalma', 'servis', 'uretim', 'muhasebe', 'magaza']) as m(modul)
   cross join unnest(array['gor', 'ekle', 'degistir', 'onayla', 'sil', 'maliyet', 'ayar', 'kullanici', 'firma_ayar']) as e(eylem)
   where public.erp_yetki_ic(m.modul, e.eylem)
  union all
  select '*'::text, e2.eylem
    from unnest(array['gor', 'ekle', 'degistir', 'onayla', 'sil', 'maliyet', 'ayar', 'kullanici', 'firma_ayar']) as e2(eylem)
   where public.erp_yetki_ic(null::text, e2.eylem)
$$;


ALTER FUNCTION "public"."erp_yetkilerim"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."erp_yetkilerim"() IS 'Çağıranın izin kümesi (modul, eylem): arayüzün tek izin kaynağı, TS''te ikinci matris yok. katalog modülü çıkarılır; modul = ''*'' satırı modülsüz eylemdir. ALT-276 ERP-1a.';



CREATE OR REPLACE FUNCTION "public"."firma_ayar_bicim_gecerli"("p_alan" "text", "p_deger" "jsonb") RETURNS boolean
    LANGUAGE "plpgsql" IMMUTABLE
    SET "search_path" TO ''
    AS $_$
declare
  v_tablo constant jsonb := $j${
    "firma": {
      "firma_adi": "S~200", "telefon": "S~40", "whatsapp": "S~40", "eposta": "S~200", "calisma_saatleri": "S~200", "adres": "S~500",
      "instagram": "R~^https://[^[:space:]<>\"]{1,200}$", "linkedin": "R~^https://[^[:space:]<>\"]{1,200}$", "firma_turu": "E~sirket|sahis", "ticaret_unvani": "S~300",
      "vkn": "R~^[0-9]{10}$", "tckn": "R~^[0-9]{11}$", "vergi_dairesi": "S~120", "mersis_no": "R~^[0-9]{16}$", "ticaret_sicil_no": "S~60",
      "e_belge_mukellefiyet": "E~efatura|earsiv|kagit", "ozel_entegrator": "S~120",
      "gb_etiketi": "R~^urn:mail:[^@[:space:]<>\"]{1,100}@[^@[:space:].<>\"]{1,100}(\\.[^@[:space:].<>\"]{1,100}){1,5}$",
      "pk_etiketi": "R~^urn:mail:[^@[:space:]<>\"]{1,100}@[^@[:space:].<>\"]{1,100}(\\.[^@[:space:].<>\"]{1,100}){1,5}$",
      "belge_banka_hesaplari": "L~20", "mali_yil_basi": "I~1~12",
      "kep_adresi": "S~200", "iade_adresi": "S~500", "kargo_firmalari": "L~10"
    },
    "magaza": {
      "satis_kipi": "E~teklif|satis|ikisi", "fiyat_gosterimi": "E~kdv_dahil|kdv_haric|gizli", "stok_bilgisi": "E~goster|sor|gizle", "montaj": "E~var|yok",
      "kart_acik": "B", "taksit_azami": "V~1|3|6|9|12", "havale_acik": "B", "iban": "R~^TR[0-9]{2}( ?[0-9]{4}){5} ?[0-9]{2}$", "alici_adi": "S~200",
      "kargo_modeli": "E~sabit|esik|agirlik", "kargo_ucreti": "N~0~100000", "ucretsiz_kargo_siniri": "N~0~1000000000", "kargo_kg_basi": "N~0~100000",
      "kargo_taban": "N~0~100000", "teslim_suresi_yazisi": "S~200", "kargo_agirlik_siniri": "N~0~10000",
      "teslimat_kargo": "B", "teslimat_magaza": "B", "teslimat_nakliye": "B",
      "kisa_tanitim": "S~500", "site_basligi": "S~120", "arama_aciklamasi": "S~300"
    },
    "bayi": {
      "basvuru_acik": "B", "pesin_iskonto": "N~0~100", "vade_gun": "I~0~365", "risk_asimi": "E~uyar|onaya_dus", "min_siparis_tutari": "N~0~1000000000"
    }
  }$j$::jsonb;
  v_spec jsonb;
  v_k text;
  v_v jsonb;
  v_t text;
  v_tur text;
  v_arg text;
  v_a text;
  v_b text;
  v_say numeric;
  v_ogeler jsonb;
  v_o jsonb;
begin
  v_spec := v_tablo -> p_alan;
  if v_spec is null then
    return true; -- bu yardımcı yalnız firma, magaza ve bayi için karar verir; diğer alanların kısıtı tablo CHECK'indedir
  end if;
  if p_deger is null or jsonb_typeof(p_deger) <> 'object' then
    return false;
  end if;

  for v_k, v_v in select e.key, e.value from jsonb_each(p_deger) as e loop
    v_t := v_spec ->> v_k;
    if v_t is null then
      return false; -- tanımsız anahtar
    end if;
    v_tur := split_part(v_t, '~', 1);
    v_arg := substr(v_t, length(v_tur) + 2);

    if v_tur = 'S' then
      if jsonb_typeof(v_v) <> 'string' or char_length(v_v #>> '{}') not between 1 and v_arg::int then return false; end if;
    elsif v_tur = 'E' then
      if jsonb_typeof(v_v) <> 'string' or not ((v_v #>> '{}') = any (string_to_array(v_arg, '|'))) then return false; end if;
    elsif v_tur = 'R' then
      if jsonb_typeof(v_v) <> 'string' or char_length(v_v #>> '{}') > 200 or (v_v #>> '{}') !~ v_arg then return false; end if;
    elsif v_tur = 'B' then
      if jsonb_typeof(v_v) <> 'boolean' then return false; end if;
    elsif v_tur = 'V' then
      if jsonb_typeof(v_v) <> 'number' or not ((v_v #>> '{}') = any (string_to_array(v_arg, '|'))) then return false; end if;
    elsif v_tur = 'I' or v_tur = 'N' then
      if jsonb_typeof(v_v) <> 'number' then return false; end if;
      v_a := split_part(v_arg, '~', 1);
      v_b := split_part(v_arg, '~', 2);
      v_say := (v_v #>> '{}')::numeric;
      if v_say < v_a::numeric or v_say > v_b::numeric then return false; end if;
      if v_tur = 'I' and (v_v #>> '{}') !~ '^-?[0-9]+$' then return false; end if;
    elsif v_tur = 'L' then
      if jsonb_typeof(v_v) <> 'array' or jsonb_array_length(v_v) > v_arg::int then return false; end if;
      v_ogeler := v_v;
      for v_o in select a.value from jsonb_array_elements(v_ogeler) as a loop
        if jsonb_typeof(v_o) <> 'string' or char_length(v_o #>> '{}') not between 1 and 64 then return false; end if;
      end loop;
    else
      return false; -- tablo hatası: tanınmayan tür kodu sessizce geçmesin
    end if;
  end loop;

  -- MM-3: posta etiketi gönderici etiketiyle aynı olamaz.
  if p_alan = 'firma' and p_deger ? 'gb_etiketi' and p_deger ? 'pk_etiketi'
     and lower(p_deger ->> 'gb_etiketi') = lower(p_deger ->> 'pk_etiketi') then
    return false;
  end if;
  return true;
end
$_$;


ALTER FUNCTION "public"."firma_ayar_bicim_gecerli"("p_alan" "text", "p_deger" "jsonb") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."firma_ayar_bicim_gecerli"("p_alan" "text", "p_deger" "jsonb") IS 'firma_ayar_deger_bicim_ck yardımcısı (ALT-417, STS-100): firma, magaza ve bayi alanlarının anahtar tablosu ve tür/sınır doğrulaması. IMMUTABLE, SECURITY INVOKER.';



CREATE OR REPLACE FUNCTION "public"."firma_ayar_denetim_maskele"("p_alan" "text", "p_deger" "jsonb") RETURNS "jsonb"
    LANGUAGE "plpgsql" IMMUTABLE
    SET "search_path" TO ''
    AS $$
declare
  v jsonb := p_deger;
  k text;
begin
  if v is null or jsonb_typeof(v) <> 'object' then
    return v;
  end if;
  if p_alan in ('gorunum', 'genel') then
    return v;
  end if;
  if p_alan not in ('firma', 'magaza', 'bayi') then
    -- Tanınmayan/denetimsiz alan: değerler gizli, anahtarlar görünür.
    for k in select jsonb_object_keys(v) loop
      v := jsonb_set(v, array[k], '"***"'::jsonb);
    end loop;
    return v;
  end if;
  if v ? 'tckn' then
    v := jsonb_set(v, '{tckn}', case when jsonb_typeof(v -> 'tckn') = 'string'
      then to_jsonb(public.erp_maske_son4(v ->> 'tckn')) else '"***"'::jsonb end);
  end if;
  if v ? 'vkn' then
    v := jsonb_set(v, '{vkn}', case when jsonb_typeof(v -> 'vkn') = 'string'
      then to_jsonb(public.erp_maske_son4(v ->> 'vkn')) else '"***"'::jsonb end);
  end if;
  if v ? 'iban' then
    v := jsonb_set(v, '{iban}', case when jsonb_typeof(v -> 'iban') = 'string'
      then to_jsonb(public.erp_maske_ilk4_son4(v ->> 'iban')) else '"***"'::jsonb end);
  end if;
  if v ? 'belge_banka_hesaplari' then
    v := jsonb_set(v, '{belge_banka_hesaplari}', case when jsonb_typeof(v -> 'belge_banka_hesaplari') = 'array'
      then coalesce((
        select jsonb_agg(case when jsonb_typeof(e.value) = 'string' and char_length(e.value #>> '{}') >= 15
                              then to_jsonb(public.erp_maske_ilk4_son4(e.value #>> '{}')) else '"***"'::jsonb end order by e.ord)
          from jsonb_array_elements(v -> 'belge_banka_hesaplari') with ordinality as e(value, ord)
      ), '[]'::jsonb)
      else '"***"'::jsonb end);
  end if;
  return v;
end
$$;


ALTER FUNCTION "public"."firma_ayar_denetim_maskele"("p_alan" "text", "p_deger" "jsonb") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."firma_ayar_denetim_maskele"("p_alan" "text", "p_deger" "jsonb") IS 'Saf yardımcı (denetim izi için): firma/magaza/bayi alanında tckn, vkn (son 4), iban ve belge_banka_hesaplari (ilk 4 + son 4; kısa öğe "***") maskelenir; gorunum/genel olduğu gibi; diğer her alanda bütün değerler "***". Yalnız firma_ayar_denetim_yaz çağırır. ALT-441.';



CREATE OR REPLACE FUNCTION "public"."firma_ayar_denetim_yaz"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $_$
declare
  v_eski jsonb;
  v_yeni jsonb;
  v_eski_m jsonb;
  v_yeni_m jsonb;
  v_before jsonb;
  v_after jsonb;
  v_a text;
  v_hdr text;
  v_yontem text;
  v_oturum text;
  v_ek text;
  v_tenant uuid;
  v_pk text;
begin
  v_hdr := nullif(current_setting('request.headers', true), '');
  if v_hdr is not null and pg_catalog.pg_input_is_valid(v_hdr, 'jsonb') then
    v_yontem := (v_hdr::jsonb) ->> 'x-degisiklik-yontemi';
    v_oturum := (v_hdr::jsonb) ->> 'x-degisiklik-oturumu';
  end if;
  if v_yontem is not null and v_yontem not in ('panel', 'liste', 'csv', 'yeniden_hesap', 'maliyet_yenileme', 'sistem') then
    v_yontem := null;
  end if;
  if v_oturum is not null and v_oturum !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    v_oturum := null;
  end if;
  -- yontem ve oturum İSTEMCİ BEYANIDIR, kanıt değildir (actor auth.uid()'den gelir).
  v_ek := case when v_yontem is not null then ' | yontem=' || v_yontem else '' end
       || case when v_oturum is not null then ' | oturum=' || v_oturum else '' end;

  v_eski := case when tg_op in ('UPDATE', 'DELETE') then old.deger end;
  v_yeni := case when tg_op in ('INSERT', 'UPDATE') then new.deger end;
  v_pk := coalesce(case when tg_op = 'DELETE' then old.alan else new.alan end, '');
  v_tenant := case when tg_op = 'DELETE' then old.tenant_id else new.tenant_id end;
  v_eski_m := public.firma_ayar_denetim_maskele(case when tg_op in ('UPDATE', 'DELETE') then old.alan end, v_eski);
  v_yeni_m := public.firma_ayar_denetim_maskele(case when tg_op in ('INSERT', 'UPDATE') then new.alan end, v_yeni);

  if tg_op = 'UPDATE' then
    -- Yalnız deger ya da satır kimliği (tenant_id, alan) değiştiyse yaz (updated_at tek başına yazılmaz); fark ham değerde, yazılan maskeli.
    if v_eski is not distinct from v_yeni and old.tenant_id = new.tenant_id and old.alan = new.alan then
      return new;
    end if;
    v_before := '{}'::jsonb;
    v_after := '{}'::jsonb;
    if old.tenant_id <> new.tenant_id or old.alan <> new.alan then
      v_before := jsonb_build_object('_satir_kimligi', jsonb_build_object('tenant_id', old.tenant_id, 'alan', old.alan));
      v_after := jsonb_build_object('_satir_kimligi', jsonb_build_object('tenant_id', new.tenant_id, 'alan', new.alan));
    end if;
    for v_a in select k from (select jsonb_object_keys(v_yeni) as k union select jsonb_object_keys(v_eski)) s
    loop
      if (v_yeni -> v_a) is distinct from (v_eski -> v_a) then
        v_before := v_before || jsonb_build_object(v_a, coalesce(v_eski_m -> v_a, 'null'::jsonb));
        v_after := v_after || jsonb_build_object(v_a, coalesce(v_yeni_m -> v_a, 'null'::jsonb));
        if (v_eski_m -> v_a) is not distinct from (v_yeni_m -> v_a) then
          v_after := v_after || jsonb_build_object(v_a || '_degisti', true);
        end if;
      end if;
    end loop;
  else
    v_before := v_eski_m;
    v_after := v_yeni_m;
  end if;

  -- Hata yakalayıcı YOK: fail-closed, kasıtlı (denetim yazılamazsa asıl yazım da düşer).
  insert into public.admin_audit_log (actor, table_name, row_pk, action, before, after, comment, tenant_id)
  values (
    auth.uid(), tg_table_name, v_pk, tg_op, v_before, v_after,
    'ALT-441 firma_ayar denetim izi. actor NULL ise BILINMIYOR demektir, sistem DEMEZ. session_user=' || session_user || v_ek,
    v_tenant
  );

  return case when tg_op = 'DELETE' then old else new end;
end;
$_$;


ALTER FUNCTION "public"."firma_ayar_denetim_yaz"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."firma_ayar_denetim_yaz"() IS 'ALT-441: firma_ayar denetim izi tetiği. row_pk = alan; deger alan bazlı maskeli (firma_ayar_denetim_maskele); UPDATE yalnız deger ya da satır kimliği değişince; maske eşit ama ham farklıysa <anahtar>_degisti. FAIL-CLOSED (denetim yazılamazsa yazım düşer).';



CREATE TABLE IF NOT EXISTS "public"."venthub_orders" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "order_number" "text" NOT NULL,
    "user_id" "uuid",
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "total_amount" numeric(10,2) DEFAULT 0.00 NOT NULL,
    "shipping_method" "text" DEFAULT 'standard'::"text",
    "shipping_address" "jsonb" NOT NULL,
    "billing_address" "jsonb" NOT NULL,
    "invoice_profile" "jsonb",
    "payment_method" "text",
    "payment_status" "text" DEFAULT 'pending'::"text",
    "conversation_id" "text",
    "shipping_carrier" "text",
    "shipping_tracking_number" "text",
    "shipped_at" timestamp with time zone,
    "delivered_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "customer_name" "text",
    "customer_email" "text",
    "carrier" "text",
    "tracking_url" "text",
    "subtotal_snapshot" numeric(10,2),
    "legal_consents" "jsonb",
    "invoice_type" "text",
    "invoice_info" "jsonb",
    "payment_token" "text",
    "customer_phone" "text",
    "tracking_number" "text",
    "payment_debug" "jsonb",
    "coupon_code" "text",
    "coupon_discount" numeric DEFAULT 0,
    "locale" "text" DEFAULT 'tr'::"text",
    "tenant_id" "uuid" DEFAULT 'd3b07384-d113-495f-a558-8c38634e0000'::"uuid" NOT NULL,
    "paid_at" timestamp with time zone,
    "paid_email_sent_at" timestamp with time zone,
    "currency" "text" DEFAULT 'TRY'::"text" NOT NULL,
    "misafir" boolean DEFAULT false NOT NULL,
    "misafir_sepet_id" "uuid",
    "kargo_tutari" numeric(10,2),
    "anonimlestirildi_at" timestamp with time zone,
    "checkout_form_url" "text",
    "form_acildi_at" timestamp with time zone,
    "form_kilidi_at" timestamp with time zone,
    "form_kilidi_sahibi" "uuid",
    "onceki_odeme_tokenlari" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "on_bilgi_kopyasi" "text",
    "yasal_onay_kaydi" "jsonb",
    CONSTRAINT "venthub_orders_coupon_discount_check" CHECK (("coupon_discount" >= (0)::numeric)),
    CONSTRAINT "venthub_orders_kargo_tutari_ck" CHECK ((("kargo_tutari" IS NULL) OR ("kargo_tutari" >= (0)::numeric))),
    CONSTRAINT "venthub_orders_payment_status_check" CHECK (("payment_status" = ANY (ARRAY['pending'::"text", 'paid'::"text", 'failed'::"text", 'refunded'::"text", 'partial_refunded'::"text"]))),
    CONSTRAINT "venthub_orders_sahip_ck" CHECK ((("user_id" IS NOT NULL) OR ("anonimlestirildi_at" IS NOT NULL) OR ("misafir" AND ("customer_email" IS NOT NULL)))),
    CONSTRAINT "venthub_orders_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'confirmed'::"text", 'processing'::"text", 'shipped'::"text", 'delivered'::"text", 'cancelled'::"text"]))),
    CONSTRAINT "venthub_orders_yasal_onay_kaydi_ck" CHECK ((("yasal_onay_kaydi" IS NULL) OR ("jsonb_typeof"("yasal_onay_kaydi") = 'object'::"text")))
);


ALTER TABLE "public"."venthub_orders" OWNER TO "postgres";


COMMENT ON TABLE "public"."venthub_orders" IS 'Payment system fixed on 2025-09-03 - all required columns added | @graphql({"disabled": true})';



COMMENT ON COLUMN "public"."venthub_orders"."status" IS 'Order status: pending, confirmed, processing, shipped, delivered, cancelled';



COMMENT ON COLUMN "public"."venthub_orders"."payment_status" IS 'Payment status: pending, paid, failed, refunded';



COMMENT ON COLUMN "public"."venthub_orders"."paid_at" IS 'Odemenin onaylandigi an (T137-VH). shipped_at/delivered_at ile simetrik. Yalniz payment_status paid OLMAYAN bir degerden paid a GECERKEN, ILK KEZ damgalanir.';



COMMENT ON COLUMN "public"."venthub_orders"."paid_email_sent_at" IS 'IDEMPOTANS ANAHTARI (T137-VH): odeme onayi e-postasinin GONDERILDIGI an. NULL = henuz gonderilmedi. Yalniz gonderim BASARILI olduktan sonra damgalanir; uc gondermeden ONCE buraya bakar. paid_at ile KARISTIRILMAMALI: biri ticari olgu, bu bildirim olgusu.';



COMMENT ON COLUMN "public"."venthub_orders"."currency" IS 'Siparisin islem para birimi (ISO 4217). ADIM-1de DEFAULT TRY tasir; ADIM-2de varsayilan dusurulur ve yazici acikca gonderir. Cetvel: docs/standards/payment-ledger-standard.md';



COMMENT ON COLUMN "public"."venthub_orders"."misafir" IS 'Üyeliksiz (misafir) sipariş. true ise customer_email zorunludur (venthub_orders_sahip_ck). STS-86.';



COMMENT ON COLUMN "public"."venthub_orders"."misafir_sepet_id" IS 'Siparişi doğuran misafir_sepet satırı; UNIQUE: bir sepet bir kez tüketilir. FK RESTRICT. STS-86.';



COMMENT ON COLUMN "public"."venthub_orders"."kargo_tutari" IS 'Kargo brüt (KDV dahil) tutarı; yalnız > 0 iken yazılır, aksi NULL. total_amount bunu İÇERİR; subtotal_snapshot içermez. STS-86.';



COMMENT ON COLUMN "public"."venthub_orders"."anonimlestirildi_at" IS 'Kişisel verinin anonimleştirildiği an; doluysa user_id NULL olabilir. STS-86.';



COMMENT ON COLUMN "public"."venthub_orders"."checkout_form_url" IS 'İyzico ödeme formu adresi (sürdürme için saklanır). STS-86 P2 yazar.';



COMMENT ON COLUMN "public"."venthub_orders"."form_acildi_at" IS 'Ödeme formunun açıldığı an; order-housekeeping süreyi buradan sayar. STS-86 P2 yazar.';



COMMENT ON COLUMN "public"."venthub_orders"."form_kilidi_at" IS 'Form açma sahiplenme kilidinin alındığı an. STS-86 P2 yazar.';



COMMENT ON COLUMN "public"."venthub_orders"."form_kilidi_sahibi" IS 'Form açma kilidini alan süreç kimliği; token yazımı bu değere koşulludur. STS-86 P2 yazar.';



COMMENT ON COLUMN "public"."venthub_orders"."onceki_odeme_tokenlari" IS 'Yeni token yazılırken eskisinin taşındığı dizi (geç callback eşleşmesi). STS-86 P2 yazar.';



COMMENT ON COLUMN "public"."venthub_orders"."on_bilgi_kopyasi" IS 'Siparişe özgü ön bilgilendirme metninin kopyası (nullable). Eski legal_consents''e dokunulmaz. STS-86.';



COMMENT ON COLUMN "public"."venthub_orders"."yasal_onay_kaydi" IS 'Yasal onay kaydı (jsonb nesne): sunucu saati (sunucu_zamani), metin sürümü/özeti, onaylanan anahtarlar (onBilgi, mesafeli). İstemci ts''si yazılmaz. Eski legal_consents''e dokunulmaz. STS-86.';



CREATE OR REPLACE FUNCTION "public"."fn_admin_get_orders"("p_id" "text" DEFAULT NULL::"text", "p_conv" "text" DEFAULT NULL::"text", "p_status" "text" DEFAULT NULL::"text", "p_limit" integer DEFAULT 10) RETURNS SETOF "public"."venthub_orders"
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  select *
  from venthub_orders
  where (p_id is null or id = p_id::uuid)
    and (p_conv is null or conversation_id = p_conv)
    and (p_status is null or status = p_status)
  order by created_at desc
  limit coalesce(p_limit, 10);
$$;


ALTER FUNCTION "public"."fn_admin_get_orders"("p_id" "text", "p_conv" "text", "p_status" "text", "p_limit" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."fn_admin_update_order_status"("p_id" "text" DEFAULT NULL::"text", "p_status" "text" DEFAULT NULL::"text", "p_conv" "text" DEFAULT NULL::"text") RETURNS "public"."venthub_orders"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  v_row venthub_orders;
begin
  update venthub_orders
     set status = p_status
   where (p_id is not null and id = p_id::uuid)
      or (p_id is null and p_conv is not null and conversation_id = p_conv)
  returning * into v_row;

  return v_row;
end;
$$;


ALTER FUNCTION "public"."fn_admin_update_order_status"("p_id" "text", "p_status" "text", "p_conv" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."fn_enrich_product_specs"() RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
BEGIN
    -- 1. Çap Ayıklama (100, 120, 150, 90)
    UPDATE public.products 
    SET technical_specs = jsonb_set(COALESCE(technical_specs, '{}'::jsonb), '{connection_diameter}', 
        CASE 
            WHEN name ~ '90' THEN '"90 mm"'
            WHEN name ~ '100' THEN '"100 mm"'
            WHEN name ~ '120' THEN '"120 mm"'
            WHEN name ~ '150' THEN '"150 mm"'
            WHEN name ~ '230' THEN '"230 mm"'
            WHEN name ~ '300' THEN '"300 mm"'
            ELSE '"Standart"'
        END::jsonb);

    -- 2. Motor Ömrü (LL)
    UPDATE public.products 
    SET technical_specs = jsonb_set(technical_specs, '{motor_life}', '"Long Life (Ball Bearing)"'::jsonb)
    WHERE name ILIKE '%LL%';

    -- 3. Fonksiyon (Timer / Tımer)
    UPDATE public.products 
    SET technical_specs = jsonb_set(technical_specs, '{features}', '["Zaman Ayarlı (Timer)"]'::jsonb)
    WHERE name ILIKE '%Timer%' OR name ILIKE '%Tımer%';

    -- 4. Tasarım Tipi
    UPDATE public.products 
    SET technical_specs = jsonb_set(technical_specs, '{design_type}', 
        CASE 
            WHEN name ILIKE '%FLEXO%' THEN '"Esnek Montaj (Slim Body)"'
            WHEN name ILIKE '%FILO%' THEN '"Hemzemin (Ultra Slim Front)"'
            WHEN name ILIKE '%GHOST%' THEN '"Gizli Montaj (In-line)"'
            ELSE '"Standart Tasarım"'
        END::jsonb);
END;
$$;


ALTER FUNCTION "public"."fn_enrich_product_specs"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."fts_search_products"("p_q" "text", "p_limit" integer DEFAULT 20, "p_filters" "jsonb" DEFAULT '{}'::"jsonb") RETURNS TABLE("id" "uuid", "name" "text", "sku" "text", "brand" "text", "price" numeric, "rank" real, "family_slug" "text", "cover_image_path" "text")
    LANGUAGE "plpgsql" STABLE
    SET "search_path" TO 'pg_catalog', 'public', 'extensions'
    AS $$
declare
  v_limit int;
  v_tsq   tsquery;
begin
  -- Tavan 500: kapı betiği geniş vakalarda GERÇEK sayıyı okuyabilsin diye (istemci 20 yollar).
  v_limit := least(greatest(p_limit, 1), 500);
  v_tsq   := plainto_tsquery('turkish', coalesce(p_q,''));

  return query
  select s.id, s.name, s.sku, s.brand, s.price,
         (s.metin_rank - (s.basamak::real / 100.0::real))::real as rank,   -- anlamı eskisiyle aynı
         s.family_slug, s.cover_image_path
    from (
      select p.id, p.name, p.sku, p.brand,
             public.display_price(p.id) as price,       -- INV-PRICE-1: ham p.price DEĞİL (ALT-73: tüm-satır yerine id)
             e.basamak,
             public.arama_ad_isabeti(concat_ws(' ', p.name, p.name_i18n->>'tr', p.name_i18n->>'en'), p_q) as ad_isabet,
             ts_rank(psi.search_document, v_tsq) as metin_rank,
             f.slug as family_slug,
             img.path as cover_image_path
        from public.arama_eslesen_urunler(p_q) e
        join public.products p on p.id = e.product_id
        join public.product_search_index psi on psi.product_id = p.id
        left join public.product_families f
          on f.id = p.family_id and f.deleted_at is null
        left join lateral (
          select pi.path from public.product_images pi
           where pi.product_id = p.id
           order by pi.sort_order
           limit 1
        ) img on true
       where (
           (not (p_filters ? 'category_id'))
           or p.category_id = (p_filters->>'category_id')::uuid
           or p.subcategory_id = (p_filters->>'category_id')::uuid
         )
         and p.status = 'active'
         and p.deleted_at is null
    ) s
   -- K3.1e: sıra açık sütunlarla. Öneri kutusu AYNI dört anahtarı kullanır.
   order by s.basamak asc, s.ad_isabet desc, s.metin_rank desc, s.name asc
   limit v_limit;
end;
$$;


ALTER FUNCTION "public"."fts_search_products"("p_q" "text", "p_limit" integer, "p_filters" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."generate_order_number"() RETURNS character varying
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  bugun date;
  sira  integer;
BEGIN
  -- Gün sınırı işletmenin günü: Europe/Istanbul (bkz. başlıktaki gerekçe).
  bugun := (now() AT TIME ZONE 'Europe/Istanbul')::date;

  -- Tek ifadede oku-artır-döndür: iki eşzamanlı çağrı satır kilidinde sıraya girer,
  -- ikisi de FARKLI değer alır. Artış çağıranın işlemi içindedir → boşluksuz.
  INSERT INTO public.order_number_counters AS c (gun, son_no)
       VALUES (bugun, 1)
  ON CONFLICT (gun) DO UPDATE SET son_no = c.son_no + 1
    RETURNING c.son_no INTO sira;

  -- Taşma ADIYLA: 4 hane 9999 siparişe yeter. Aşılırsa SESSİZCE bozuk numara
  -- üretmek yerine gürültülü şekilde dur — biçim genişletme kararı insana aittir.
  IF sira > 9999 THEN
    RAISE EXCEPTION
      'REC-156: gunluk siparis numarasi tasti (% > 9999, gun %). Bicim genisletilmeli.',
      sira, bugun
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN 'VH-' || to_char(bugun, 'YYYYMMDD') || '-' || lpad(sira::text, 4, '0');
END;
$$;


ALTER FUNCTION "public"."generate_order_number"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."generate_order_number"() IS 'REC-156: VH-YYYYMMDD-NNNN; NNNN = o günün sıra sayacı (yarış-güvenli, boşluksuz). Eski saat-tabanlı sürüm: generate_order_number_saat_tabanli_20260906.';



CREATE OR REPLACE FUNCTION "public"."generate_order_number_saat_tabanli_20260906"() RETURNS character varying
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
    order_num VARCHAR(50);
BEGIN
    -- Format: VH-YYYYMMDD-NNNN
    order_num := 'VH-' || TO_CHAR(NOW(), 'YYYYMMDD') || '-' || 
                 LPAD((EXTRACT(EPOCH FROM NOW())::BIGINT % 10000)::TEXT, 4, '0');
    RETURN order_num;
END;
$$;


ALTER FUNCTION "public"."generate_order_number_saat_tabanli_20260906"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_admin_users"() RETURNS TABLE("id" "uuid", "email" character varying, "created_at" timestamp with time zone, "role" "text", "full_name" "text")
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
  -- Admin kontrolü
  IF NOT EXISTS (
    SELECT 1 FROM user_profiles 
    WHERE user_profiles.id = auth.uid() AND user_profiles.role IN ('admin','super_admin','super_admin')
  ) THEN
    RAISE EXCEPTION 'Access denied: Admin role required';
  END IF;
  
  -- Admin ise kullanıcıları döndür
  RETURN QUERY
  SELECT u.id, u.email, u.created_at, p.role, p.full_name
  FROM auth.users u
  LEFT JOIN user_profiles p ON u.id = p.id;
END;
$$;


ALTER FUNCTION "public"."get_admin_users"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_category_counts"() RETURNS TABLE("category_id" "uuid", "product_count" integer)
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  SELECT c.id AS category_id,
         COUNT(DISTINCT p.id) FILTER (WHERE p.status = 'active')::int AS product_count
  FROM public.categories c
  LEFT JOIN public.products p
    ON p.category_id = c.id
       OR p.subcategory_id = c.id
       OR p.category_id IN (SELECT ch.id FROM public.categories ch WHERE ch.parent_id = c.id)
       OR p.subcategory_id IN (SELECT ch.id FROM public.categories ch WHERE ch.parent_id = c.id)
  GROUP BY c.id;
$$;


ALTER FUNCTION "public"."get_category_counts"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_display_prices"("p_product_ids" "uuid"[]) RETURNS TABLE("product_id" "uuid", "display_price" numeric, "tax_included" boolean)
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'public', 'pg_catalog'
    AS $$
  select p.id,
         public.display_price(p.id),
         public.jwt_price_segment() = 'individual'
    from public.products p
   where p.id = any(coalesce(p_product_ids, array[]::uuid[]))
$$;


ALTER FUNCTION "public"."get_display_prices"("p_product_ids" "uuid"[]) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."get_display_prices"("p_product_ids" "uuid"[]) IS 'Ürün kimliklerine göre vitrin fiyatı + KDV semantiği (tipli toplu okuma). display_price(products) ile AYNI kaynağı kullanır — TS tarafında ikinci hesap yolu yoktur.';



CREATE OR REPLACE FUNCTION "public"."get_family_detail"("p_slug" "text", "p_lang" "text" DEFAULT 'tr'::"text") RETURNS "jsonb"
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'public'
    AS $$
  with lang as (
    select case when p_lang in ('tr', 'en') then p_lang else 'tr' end as v
  )
  select jsonb_build_object(
    'family', jsonb_build_object(
      'id', f.id,
      'name', f.name,
      'slug', f.slug,
      'series_code', f.series_code,
      'description', f.description,
      'brand_name', b.name,
      'category_id', f.category_id,
      'subcategory_id', f.subcategory_id,
      'meta_title', f.meta_title,
      'meta_description', f.meta_description
    ),
    -- W4b: gösterilen fiyatların KDV semantiği (bireysel/anon = KDV dahil)
    'price_tax_included', (public.jwt_price_segment() = 'individual'),
    'variants', (
      select coalesce(jsonb_agg(v.item order by v.sku), '[]'::jsonb)
        from (
          select p.sku,
                 jsonb_build_object(
                   'id', p.id,
                   'sku', p.sku,
                   'name', p.name,
                   'slug', p.slug,
                   'model_code', p.model_code,
                   -- W4b: ham p.price DEĞİL, motor fiyatı (INV-PRICE-1); ALT-73: tüm-satır yerine id
                   'price', public.display_price(p.id),
                   'stock_qty', p.stock_qty,
                   'technical_specs', p.technical_specs,
                   -- Genel açıklama: varyantın kendi dili yoksa aile açıklamasına düşer
                   'description', coalesce(
                     p.description_i18n ->> (select v from lang),
                     f.description ->> (select v from lang)
                   ),
                   'images', (
                     select coalesce(
                       jsonb_agg(jsonb_build_object(
                         'path', pi.path, 'alt', pi.alt, 'sort_order', pi.sort_order
                       ) order by pi.sort_order),
                       '[]'::jsonb
                     )
                     from product_images pi
                     where pi.product_id = p.id
                   )
                 ) as item
            from products p
           where p.family_id = f.id
             and p.status = 'active' and p.deleted_at is null
        ) v
    )
  )
    from product_families f
    join brands b on b.id = f.brand_id
   where f.slug = p_slug and f.deleted_at is null
   limit 1  -- UNIQUE (tenant_id, slug) — global tekil değil (B15)
$$;


ALTER FUNCTION "public"."get_family_detail"("p_slug" "text", "p_lang" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_product_families_enriched"("p_category_ids" "uuid"[] DEFAULT NULL::"uuid"[], "p_limit" integer DEFAULT 24, "p_offset" integer DEFAULT 0, "p_search_query" "text" DEFAULT NULL::"text", "p_brand" "text" DEFAULT NULL::"text") RETURNS TABLE("id" "uuid", "name" "text", "slug" "text", "series_code" "text", "description" "jsonb", "brand_name" "text", "category_id" "uuid", "subcategory_id" "uuid", "cover_image_path" "text", "variant_count" bigint, "min_price" numeric, "total_count" bigint)
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'public'
    AS $$
  with fam as (
    select f.id, f.name, f.slug, f.series_code, f.description,
           b.name as brand_name, f.category_id, f.subcategory_id, f.sort_order,
           count(p.id) as variant_count,
           -- W4b: ham p.price DEĞİL, motor cache'inden türetilmiş vitrin fiyatı (INV-PRICE-1); ALT-73: tüm-satır yerine id
           min(public.display_price(p.id)) as min_price
      from product_families f
      join brands b on b.id = f.brand_id
      -- inner join: aktif varyantı olmayan aile listeye hiç girmez
      join products p on p.family_id = f.id
       and p.status = 'active' and p.deleted_at is null
     where f.deleted_at is null
       and (p_category_ids is null
            or f.category_id = any(p_category_ids)
            or f.subcategory_id = any(p_category_ids))
       and (p_brand is null or b.name ilike p_brand)
       and (p_search_query is null
            or f.name ilike '%' || p_search_query || '%'
            or f.series_code ilike '%' || p_search_query || '%'
            or p.sku ilike '%' || p_search_query || '%'
            or p.name ilike '%' || p_search_query || '%'
            or p.model_code ilike '%' || p_search_query || '%')
     group by f.id, f.name, f.slug, f.series_code, f.description,
              b.name, f.category_id, f.subcategory_id, f.sort_order
  )
  select fam.id, fam.name, fam.slug, fam.series_code, fam.description,
         fam.brand_name, fam.category_id, fam.subcategory_id,
         cov.path as cover_image_path,
         fam.variant_count, fam.min_price,
         count(*) over () as total_count
    from fam
    left join lateral (
      -- deterministik kapak: sku sırasına göre ilk aktif varyantın ilk görseli
      select pi.path
        from product_images pi
        join products pv on pv.id = pi.product_id
       where pv.family_id = fam.id
         and pv.status = 'active' and pv.deleted_at is null
       order by pv.sku, pi.sort_order
       limit 1
    ) cov on true
   order by fam.sort_order, fam.name
   limit least(greatest(coalesce(p_limit, 24), 1), 96)
  offset greatest(coalesce(p_offset, 0), 0)
$$;


ALTER FUNCTION "public"."get_product_families_enriched"("p_category_ids" "uuid"[], "p_limit" integer, "p_offset" integer, "p_search_query" "text", "p_brand" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_search_suggestions"("p_q" "text", "p_limit" integer DEFAULT 6) RETURNS TABLE("type" "text", "label" "text", "url" "text", "metadata" "jsonb")
    LANGUAGE "plpgsql" STABLE
    SET "search_path" TO 'pg_catalog', 'public', 'extensions'
    AS $$
declare
  v_limit int;
  v_raw   text;
  v_norm  text;
  v_kok   text[];
begin
  v_limit := least(greatest(p_limit, 1), 20);
  v_raw   := coalesce(trim(p_q), '');
  if v_raw = '' then return; end if;
  v_norm  := public.arama_normalize(v_raw);
  v_kok   := public.arama_govde_kokleri(v_raw);

  return query
  (
    -- Ürünler (en çok 4) — TEK gövdeden, fts_search_products ile AYNI sıra (K3.1e).
    select 'product'::text,
           p.name::text,
           (case
              when f.slug is not null and p.sku is not null then '/products/' || f.slug || '?sku=' || p.sku
              when f.slug is not null then '/products/' || f.slug
              when p.slug is not null then '/products/' || p.slug
              else '/products/' || p.id::text
            end)::text,
           jsonb_build_object(
             'sku', p.sku,
             'brand', coalesce(p.brand, ''),
             'model_code', coalesce(p.model_code, ''),
             'family_slug', f.slug)
      from public.arama_eslesen_urunler(v_raw) e
      join public.products p on p.id = e.product_id
      join public.product_search_index psi on psi.product_id = p.id
      left join public.product_families f on f.id = p.family_id and f.deleted_at is null
     where p.status = 'active' and p.deleted_at is null
     order by e.basamak,
              public.arama_ad_isabeti(concat_ws(' ', p.name, p.name_i18n->>'tr', p.name_i18n->>'en'), v_raw) desc,
              ts_rank(psi.search_document, plainto_tsquery('turkish', v_raw)) desc,
              p.name
     limit least(v_limit, 4)
  )
  union all
  (
    -- Kategoriler (en çok 2) — aksan/TR körlüğü + EK TOLERANSI (URN-139): eski alt-dize eşleşmesi KORUNUR,
    -- sorgunun her kökü adın bir kökünün başıysa da eşleşir ("perdesi" ↔ "Perdeleri").
    select 'category'::text, c.name::text, ('/category/' || c.slug)::text,
           jsonb_build_object('level', c.level, 'slug', c.metadata->'slug')
      from public.categories c
     where c.is_active = true
       and (
         public.arama_normalize(c.name) like '%' || replace(v_norm,' ','%') || '%'
         or (
           cardinality(v_kok) > 0
           and not exists (
             select 1 from unnest(v_kok) q(k)
              where not exists (
                select 1 from unnest(public.arama_govde_kokleri(c.name)) n(k) where n.k like q.k || '%'
              )
           )
         )
       )
     order by (public.arama_govde_kokleri(c.name) = v_kok) desc, c.level, c.name
     limit 2
  )
  union all
  (
    select distinct on (p.brand)
           'brand'::text, p.brand::text, ('/products?brand=' || p.brand)::text, jsonb_build_object()
      from public.products p
     where p.status = 'active' and p.deleted_at is null and p.brand is not null
       and public.arama_normalize(p.brand) like '%' || replace(v_norm,' ','%') || '%'
     order by p.brand
     limit 2
  )
  limit v_limit;
end;
$$;


ALTER FUNCTION "public"."get_search_suggestions"("p_q" "text", "p_limit" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_user_role"("user_id" "uuid") RETURNS "text"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
    user_role TEXT;
BEGIN
    SELECT role INTO user_role 
    FROM public.user_profiles 
    WHERE id = user_id;
    
    RETURN COALESCE(user_role, 'user');
END;
$$;


ALTER FUNCTION "public"."get_user_role"("user_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."get_user_role"("user_id" "uuid") IS 'Kullanıcının rolünü getirir';



CREATE OR REPLACE FUNCTION "public"."handle_new_user_metadata"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  tenant_id_raw text;
  resolved_tenant_id uuid;
  role_val text;
  ayricalikli boolean;
begin
  ayricalikli := coalesce(auth.role(), '') = 'service_role' or public.is_admin_user();

  -- İstemcinin gönderdiği tenant_id yalnız ayrıcalıklı çağrıda dikkate alınır.
  if ayricalikli then
    tenant_id_raw := new.raw_user_meta_data ->> 'tenant_id';
    begin
      if tenant_id_raw is not null then
        select id into resolved_tenant_id
        from public.tenants
        where id = tenant_id_raw::uuid and is_active = true;
      end if;
    exception when others then
      resolved_tenant_id := null;
    end;
  end if;

  -- Bulunamadı ya da ayrıcalıksız: varsayılan tenant.
  if resolved_tenant_id is null then
    resolved_tenant_id := 'd3b07384-d113-495f-a558-8c38634e0000'::uuid;
  end if;

  role_val := coalesce(new.raw_user_meta_data ->> 'role', 'user');
  if not ayricalikli then
    role_val := 'user';
  end if;

  new.raw_app_meta_data := jsonb_set(
    coalesce(new.raw_app_meta_data, '{}'::jsonb),
    '{tenant_id}',
    to_jsonb(resolved_tenant_id::text)
  );
  new.raw_app_meta_data := jsonb_set(new.raw_app_meta_data, '{user_role}', to_jsonb(role_val));

  new.raw_user_meta_data := jsonb_set(
    coalesce(new.raw_user_meta_data, '{}'::jsonb),
    '{tenant_id}',
    to_jsonb(resolved_tenant_id::text)
  );
  new.raw_user_meta_data := jsonb_set(new.raw_user_meta_data, '{role}', to_jsonb(role_val));

  return new;
end;
$$;


ALTER FUNCTION "public"."handle_new_user_metadata"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."handle_new_user_profile"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_catalog'
    AS $$
DECLARE
  resolved_tenant_id uuid;
  full_name_val text;
  role_val text;
BEGIN
  -- Extract resolved tenant_id from new.raw_app_meta_data
  resolved_tenant_id := (new.raw_app_meta_data ->> 'tenant_id')::uuid;
  
  -- Extract other metadata values
  full_name_val := new.raw_user_meta_data ->> 'full_name';
  role_val := COALESCE(new.raw_user_meta_data ->> 'role', 'user');

  -- Prevent role self-elevation using COALESCE for null-safety
  IF NOT (COALESCE(auth.role(), '') = 'service_role' OR public.is_admin_user()) THEN
    role_val := 'user';
  END IF;

  -- Insert or update public.user_profiles mapping
  INSERT INTO public.user_profiles (id, tenant_id, full_name, role, created_at, updated_at)
  VALUES (
    new.id,
    resolved_tenant_id,
    full_name_val,
    role_val,
    now(),
    now()
  )
  ON CONFLICT (id) DO UPDATE
  SET
    tenant_id = EXCLUDED.tenant_id,
    full_name = EXCLUDED.full_name,
    role = EXCLUDED.role,
    updated_at = now();

  RETURN new;
END;
$$;


ALTER FUNCTION "public"."handle_new_user_profile"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."handle_supabase_webhook"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public', 'net', 'vault'
    AS $$
    DECLARE
      payload jsonb;
      webhook_url text := 'https://venthub.com.tr/api/webhook/supabase';
      webhook_secret text;
      req_id bigint;
      zaman_sn text;
      imza text;
    BEGIN
      SELECT decrypted_secret INTO webhook_secret
      FROM vault.decrypted_secrets
      WHERE name = 'supabase_webhook_secret'
      LIMIT 1;

      -- Sır yoksa webhook ATLANIR ama tetiğin asıl işi (veri yazımı) ENGELLENMEZ (T031-VH ile aynı).
      IF webhook_secret IS NULL OR webhook_secret = '' THEN
        RAISE WARNING '[handle_supabase_webhook] Vault sirri "supabase_webhook_secret" YOK — webhook atlandi, sayfa yenileme yapilmadi (tablo: %)', TG_TABLE_NAME;
        RETURN NEW;
      END IF;

      -- event_id: alıcının kalıcı tekrar koruması (ALT-76 PR 3). Gövdede olduğu için imzalıdır.
      payload := jsonb_build_object(
        'event_id', gen_random_uuid(),
        'type', TG_OP,
        'table', TG_TABLE_NAME,
        'schema', TG_TABLE_SCHEMA,
        'record', CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE to_jsonb(NEW) END,
        'old_record', CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE to_jsonb(OLD) END
      );

      zaman_sn := floor(extract(epoch FROM clock_timestamp()))::bigint::text;
      -- Mesaj: `<zaman>.<ham gövde>`; ham gövde pg_net'in ağa yazdığı metinle aynıdır (payload::text).
      imza := encode(
        extensions.hmac(zaman_sn || '.' || payload::text, webhook_secret, 'sha256'),
        'hex'
      );

      SELECT net.http_post(
        url := webhook_url,
        body := payload,
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-webhook-timestamp', zaman_sn,
          'x-webhook-signature', imza
        ),
        timeout_milliseconds := 5000
      ) INTO req_id;

      RETURN NEW;
    END;
    $$;


ALTER FUNCTION "public"."handle_supabase_webhook"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."hesap_taleplerim"() RETURNS TABLE("id" "uuid", "tur" "text", "durum" "text", "created_at" timestamp with time zone, "urun_sayisi" integer, "urun_adedi" integer, "toplam" integer)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public'
    AS $_$
  select st.id,
         st.tur,
         st.durum,
         st.created_at,
         jsonb_array_length(st.urunler),
         (select coalesce(sum(case when (e.v ->> 'adet') ~ '^[0-9]{1,6}$' then (e.v ->> 'adet')::integer else 0 end), 0)::integer
            from jsonb_array_elements(st.urunler) as e(v)),
         (count(*) over ())::integer
    from public.satis_talep st
   where st.kullanici_id = (select auth.uid())
     and st.tenant_id = public.jwt_tenant_id()
   order by st.created_at desc, st.id desc
   limit 100
$_$;


ALTER FUNCTION "public"."hesap_taleplerim"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."hesap_taleplerim"() IS 'Hesabım > Gönderdiğim talepler: çağıranın KENDİ talepleri (kullanici_id = auth.uid(), kiracı jwt_tenant_id()), en yeni önce, en çok 100 satır; toplam gerçek sayıdır. Parametresizdir: kimlik gövdeden gelmez. Kolonlar sabit ve dardır (e-posta, telefon, ad, ek_not, ihtiyaç metni, ürün ayrıntısı, red_nedeni, bildirim_durumu, saklama_bitis, kvkk_* YOK). anon ve PUBLIC kapalı, yalnız authenticated. ALT-392.';



CREATE OR REPLACE FUNCTION "public"."iade_istemci_kayit_bekcisi"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
begin
  if current_user in ('service_role', 'postgres', 'supabase_admin') or public.is_admin_claim() then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    raise exception 'REC355_BEKCI: iade kaydi istemciden guncellenemez' using errcode = '42501';
  end if;

  if new.status is distinct from 'requested'
     or new.refund_amount is not null
     or new.admin_notes is not null
     or new.approved_at is not null
     or new.processed_at is not null
     or new.completed_at is not null then
    raise exception 'REC355_BEKCI: iade talebinde yonetici alani yazilamaz' using errcode = '42501';
  end if;

  new.requested_at := now();
  new.created_at := now();
  new.updated_at := now();
  return new;
end;
$$;


ALTER FUNCTION "public"."iade_istemci_kayit_bekcisi"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."increment_coupon_usage"("p_code" "text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
BEGIN
  UPDATE public.coupons
  SET used_count = used_count + 1
  WHERE code = p_code
    AND (usage_limit IS NULL OR used_count < usage_limit);
END;
$$;


ALTER FUNCTION "public"."increment_coupon_usage"("p_code" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."increment_error_group_count"("p_group_id" "uuid") RETURNS "void"
    LANGUAGE "sql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  UPDATE public.error_groups
  SET count = count + 1,
      last_seen = now()
  WHERE id = p_group_id;
$$;


ALTER FUNCTION "public"."increment_error_group_count"("p_group_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."increment_error_group_count"("p_group_id" "uuid") IS 'Atomically increments error_groups.count and updates last_seen for the given group id.';



CREATE OR REPLACE FUNCTION "public"."is_admin"() RETURNS boolean
    LANGUAGE "sql"
    SET "search_path" TO 'public'
    AS $$
  select exists (
    select 1 from public.user_profiles
    where id = auth.uid() and role = 'admin'
  );
$$;


ALTER FUNCTION "public"."is_admin"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_admin_claim"() RETURNS boolean
    LANGUAGE "plpgsql" STABLE
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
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
$$;


ALTER FUNCTION "public"."is_admin_claim"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_admin_user"() RETURNS boolean
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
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
$$;


ALTER FUNCTION "public"."is_admin_user"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_staff_user"() RETURNS boolean
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.user_profiles 
    WHERE id = auth.uid() AND role IN ('admin', 'super_admin', 'moderator')
  );
END;
$$;


ALTER FUNCTION "public"."is_staff_user"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_user_admin"("user_id" "uuid") RETURNS boolean
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.user_profiles 
    WHERE id = user_id AND role IN ('admin','super_admin')
  );
END;
$$;


ALTER FUNCTION "public"."is_user_admin"("user_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."is_user_admin"("user_id" "uuid") IS 'Kullanıcının admin olup olmadığını kontrol eder';



CREATE OR REPLACE FUNCTION "public"."istemci_yazma_bekcisi"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
begin
  if current_user not in ('service_role', 'postgres', 'supabase_admin')
     and not public.is_admin_claim() then
    raise exception 'REC355_BEKCI: % tablosuna istemciden yazilamaz', tg_table_name
      using errcode = '42501';
  end if;
  return new;
end;
$$;


ALTER FUNCTION "public"."istemci_yazma_bekcisi"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."jwt_price_segment"() RETURNS "text"
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'public', 'pg_catalog'
    AS $$
  with claims as (
    select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb -> 'app_metadata' as md
  )
  select coalesce(
    (select case when md ->> 'price_segment' in ('dealer', 'corporate') then md ->> 'price_segment' end from claims),
    (select case when md ->> 'user_role' in ('dealer', 'corporate') then md ->> 'user_role' end from claims),
    'individual'
  )
$$;


ALTER FUNCTION "public"."jwt_price_segment"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."katalog_dogrulama_tetik"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_tag text := nullif(current_setting('katalog.cagiran', true), '');
  v_h text[];
  v_t uuid := nullif(to_jsonb(new) ->> 'tenant_id', '')::uuid;
begin
  -- Etiket kapısı (KAZA KORUMASI, kanıt değil): RPC kapsamındaki tablolarda etiketsiz ya da kapalı liste dışı yazım reddedilir; service_role dahil.
  -- K19 (ALT-301): dördüncü etiket `stok_hareket` listeye eklendi; yalnız Adım B'nin stok_hareket tetiği kurar. Kapsamı aşağıdaki blokla dardır.
  if public.katalog_tablo_kurali(tg_table_name::text) is not null then
    if v_tag is null or v_tag <> all (array['panel', 'katalog_betigi', 'unopim_paketi', 'stok_hareket']) then
      raise exception 'katalog: % tablosuna doğrudan yazım yasak; tek yol katalog_yukle (karar 413)', tg_table_name using errcode = '42501';
    end if;
  end if;
  -- M1 (ALT-434) savunma katmanı: panel kaynaklı katalog_model satırını paket etiketleri (katalog_betigi, unopim_paketi) ne ekleyebilir ne değiştirebilir.
  -- Asıl kapı katalog_isle'deki atlamadır; bu, atlamayı dolanan doğrudan yazımı düşürür.
  if tg_table_name = 'katalog_model' and v_tag in ('katalog_betigi', 'unopim_paketi')
     and ((to_jsonb(new) ->> 'kaynak') = 'panel' or (tg_op = 'UPDATE' and (to_jsonb(old) ->> 'kaynak') = 'panel')) then
    raise exception 'katalog: panel kaynaklı model satırını paket yazamaz (M1)' using errcode = '42501';
  end if;
  -- Alt satırlar da aynı sahibi izler: panel kaynaklı modelin görsel ve kademe satırlarını paket yazamaz (güvenlik okuması Ö2).
  if tg_table_name in ('katalog_model_gorsel', 'katalog_model_kademe') and v_tag in ('katalog_betigi', 'unopim_paketi')
     and exists (select 1 from public.katalog_model m
                  where m.tenant_id = v_t and m.id = nullif(to_jsonb(new) ->> 'model_id', '')::uuid and m.kaynak = 'panel') then
    raise exception 'katalog: panel kaynaklı modelin alt satırını paket yazamaz (M1)' using errcode = '42501';
  end if;
  -- K19 (ALT-301): `stok_hareket` etiketi YALNIZ katalog_model_stok.stok_adedi içindir. Her tabloda (kural kapsamı dışındakiler dahil) başka tablo ya da
  -- başka kolon 42501. UPDATE: stok_adedi ve updated_at (updated_at BEFORE tetiğiyle kendiliğinden değişir) dışındaki her kolon eskisiyle aynı kalmalı.
  -- INSERT: özet satırının anahtarı (model_id, tenant_id), stok_adedi ve varsayılan zaman damgaları dışındaki her kolon NULL olmalı (yeni kolonlar da
  -- varsayılan olarak kapalı: eklenen kolon NULL dışı gelirse reddedilir).
  if v_tag = 'stok_hareket' then
    if tg_table_name <> 'katalog_model_stok' then
      raise exception 'katalog: stok_hareket etiketi yalnız katalog_model_stok tablosunda geçerli (% için kullanıldı)', tg_table_name using errcode = '42501';
    end if;
    if tg_op = 'UPDATE' then
      if (to_jsonb(new) - 'stok_adedi' - 'updated_at') is distinct from (to_jsonb(old) - 'stok_adedi' - 'updated_at') then
        raise exception 'katalog: stok_hareket etiketiyle yalnız stok_adedi yazılabilir (katalog_model_stok)' using errcode = '42501';
      end if;
    elsif exists (select 1 from jsonb_each(to_jsonb(new) - 'model_id' - 'tenant_id' - 'stok_adedi' - 'created_at' - 'updated_at') e where e.value <> 'null'::jsonb) then
      raise exception 'katalog: stok_hareket etiketiyle yalnız stok_adedi yazılabilir (katalog_model_stok yeni satır)' using errcode = '42501';
    end if;
  end if;
  -- Kiracı başına TEK kilit: bütün katalog yazımları serileşir (ters yön kuralları yarışmaz, satır kilidi sırası kilitlenme doğurmaz).
  perform pg_advisory_xact_lock(hashtextextended('katalog:' || coalesce(v_t::text, ''), 0));
  v_h := public.katalog_satir_dogrula(tg_table_name::text, to_jsonb(new), case when tg_op = 'UPDATE' then to_jsonb(old) end);
  if cardinality(v_h) > 0 then
    raise exception 'katalog: % doğrulaması reddetti: %', tg_table_name, array_to_string(v_h, '; ') using errcode = '23514';
  end if;
  return new;
end
$$;


ALTER FUNCTION "public"."katalog_dogrulama_tetik"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."katalog_ic_kolon"("p_tablo" "text", "p_kolon" "text") RETURNS boolean
    LANGUAGE "sql" IMMUTABLE
    SET "search_path" TO ''
    AS $$
  select coalesce(
    p_kolon = 'kaynak'
    or p_kolon like '%\_kaynak'
    or (p_tablo, p_kolon) in (
         ('uygulama_kumesi', 'anahtar'), ('uygulama_kumesi', 'onay'), ('uygulama_kumesi', 'notu'),
         ('uygulama_alani', 'onay'),
         ('vitrin_ayari', 'sirket'), ('vitrin_ayari', 'yasal_deger'), ('vitrin_ayari', 'satis_kipi')),
    false)
$$;


ALTER FUNCTION "public"."katalog_ic_kolon"("p_tablo" "text", "p_kolon" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."katalog_isle"("p_tenant_id" "uuid", "p_tablo" "text", "p_satirlar" "jsonb", "p_sinif" "text", "p_yaz" boolean) RETURNS "jsonb"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $_$
declare
  v_kural jsonb := public.katalog_tablo_kurali(p_tablo);
  v_rel regclass := to_regclass('public.' || quote_ident(p_tablo));
  v_p text[]; v_y text[]; v_k text[]; v_w text[];
  v_sistem constant text[] := array['id', 'tenant_id', 'created_at', 'updated_at'];
  v_kolonlar text[]; v_notnull text[];
  v_pk text;
  v_varsayilan jsonb := '{}'::jsonb;
  v_check_sql text;
  v_uniq jsonb;
  v_toplam int; v_i int; v_j int;
  v_satir jsonb; v_h text[]; v_u text[]; v_islem text; v_fark jsonb; v_anahtar jsonb; v_eski jsonb; v_aday jsonb; v_norm jsonb; v_payload jsonb;
  v_arr jsonb; v_where text; v_kolon text; v_ihlal text[]; v_vals text[]; v_key text; v_ifadeler text[]; v_dup boolean;
  v_satirlar jsonb := '[]'::jsonb; v_yazilacak jsonb := '[]'::jsonb; v_gorulen jsonb := '{}'::jsonb;
  v_ekle int := 0; v_guncelle int := 0; v_degismez int := 0; v_hata int := 0; v_uyari int := 0;
  r record; u jsonb; w jsonb; v_cols text; v_db text[]; v_gelen text[];
  v_tavan int;
  v_atlandi int := 0; v_atlanan jsonb := '[]'::jsonb; v_w_orj text[]; v_w_gen text[]; v_ks jsonb; v_w_satir text[];
  v_sil uuid[] := '{}'::uuid[]; v_silinecek jsonb := '[]'::jsonb; v_silinen int := 0; v_haric text := '';
begin
  if v_kural is null or v_rel is null then
    raise exception 'katalog: % tablosu bu RPC kapsamında değil', p_tablo using errcode = '22023';
  end if;
  if p_satirlar is null or jsonb_typeof(p_satirlar) <> 'array' then
    raise exception 'katalog: p_satirlar bir JSON dizisi olmalı' using errcode = '22023';
  end if;
  v_toplam := jsonb_array_length(p_satirlar);
  -- Satır tavanı çağrı süresine göre: PostgREST bağlantısında statement_timeout 8 sn (gölge imajı: authenticator 8s, anon 3s, authenticated 8s).
  -- Gölgede ölçülen hız (satır başına): paket yazımı 5-8 ms, panel yayına alma 5-13 ms, değişmeyen satır 2 ms → tavanlar ~2x pay bırakır.
  -- Daha büyük yükleme çağıran tarafta parçalanır (her parça kendi işlemidir; parçalar arası bütünlük çağıranın işidir).
  v_tavan := case p_sinif when 'y' then 200 else 500 end;
  if v_toplam > v_tavan then
    raise exception 'katalog: en çok % satır (verilen %)', v_tavan, v_toplam using errcode = '54000';
  end if;
  -- Bayt tavanı: satır sayısı küçük kalıp tek satıra dev yük bindirmeyi (teknik içinde binlerce anahtar) kesin sınırlar.
  if octet_length(p_satirlar::text) > 4194304 then
    raise exception 'katalog: p_satirlar en çok 4 MB' using errcode = '54000';
  end if;
  v_p := array(select jsonb_array_elements_text(v_kural -> 'p'));
  v_y := array(select jsonb_array_elements_text(v_kural -> 'y'));
  v_k := array(select jsonb_array_elements_text(v_kural -> 'anahtar'));
  v_w := case p_sinif when 'p' then v_p else v_y end;
  v_w_orj := v_w;
  -- M1: panel + katalog_model'de yazılabilir küme SATIRA bağlıdır (eski satırın kaynağı). Satır bulunana dek kolon denetimi üst kümeyle (p ∪ y) yapılır,
  -- sonra satır bulununca katalog_tablo_kurali(p_tablo, p_eski) kümesine daraltılır (aşağıda).
  v_w_gen := case when p_tablo = 'katalog_model' and p_sinif = 'y' then array(select distinct x from unnest(v_p || v_y) x) else v_w end;
  if cardinality(v_w) = 0 then
    raise exception 'katalog: % tablosu bu kaynağın yazabildiği bir tablo değil', p_tablo using errcode = '42501';
  end if;

  -- Kiracı kilidi YAZIM bloğunda alınır (doğrulama bitip hata kalmadıktan sonra): geçersiz çağrılar kilidi hiç tutmaz (security-reviewer, 8 Aralık).
  -- Doğrulama kilitsiz okur; yarış ya tetikte (aynı kilit altında yeniden doğrulama) ya da veritabanı kısıtlarında kapanır.

  -- SSS: kategori başına SİL-YAZ. Partideki kategorilerin mevcut satırlarının tümü silinir, parti satırları eklenir. Mevcut satırlar
  -- veritabanı çakışması denetiminden ve anahtar eşlemesinden hariç tutulur (silinecekler); kimlikler her yüklemede yenilenir.
  if p_tablo = 'katalog_kategori_sss' then
    v_sil := array(select distinct (e ->> 'kategori_id')::uuid from jsonb_array_elements(p_satirlar) e
                    where jsonb_typeof(e) = 'object' and pg_input_is_valid(e ->> 'kategori_id', 'uuid'));
    v_haric := ' and t.kategori_id <> all ($4)';
    select coalesce(jsonb_agg(jsonb_build_object('kategori_id', k.kategori_id, 'mevcut', k.n) order by k.kategori_id), '[]'::jsonb), coalesce(sum(k.n), 0)::int
      into v_silinecek, v_silinen
      from (select s.kategori_id, count(*) n from public.katalog_kategori_sss s
             where s.tenant_id = p_tenant_id and s.kategori_id = any (v_sil) group by s.kategori_id) k;
  end if;

  select array_agg(a.attname::text order by a.attnum) into v_kolonlar
    from pg_attribute a where a.attrelid = v_rel and a.attnum > 0 and not a.attisdropped and a.attgenerated = '';
  select array_agg(a.attname::text order by a.attnum) into v_notnull
    from pg_attribute a where a.attrelid = v_rel and a.attnum > 0 and not a.attisdropped and a.attgenerated = '' and a.attnotnull;
  v_pk := case when 'id' = any (v_kolonlar) then 'id' else 'model_id' end;

  for r in
    select a.attname::text as ad, pg_get_expr(d.adbin, d.adrelid) as ifade
      from pg_attribute a join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
     where a.attrelid = v_rel and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
  loop
    execute 'select to_jsonb(' || r.ifade || ')' into w;
    v_varsayilan := v_varsayilan || jsonb_build_object(r.ad, w);
  end loop;

  select 'select array_remove(array[' || string_agg(
           format('case when %s is false then %L end', substring(pg_get_constraintdef(c.oid) from '^CHECK (.*?)( NOT VALID)?$'), c.conname), ', ')
           || ']::text[], null) from jsonb_populate_record(null::' || v_rel::text || ', $1)'
    into v_check_sql
    from pg_constraint c where c.conrelid = v_rel and c.contype = 'c';

  -- UNIQUE: kısıt ve ifade indeksleri (pg_index). 'id' içerenler (kiracı+kimlik) ve birincil anahtar atlanır.
  select coalesce(jsonb_agg(jsonb_build_object('ad', ic.relname, 'ifadeler', x.ifadeler, 'nnd', coalesce(i.indnullsnotdistinct, false))), '[]'::jsonb)
    into v_uniq
    from pg_index i
    join pg_class ic on ic.oid = i.indexrelid
    cross join lateral (select jsonb_agg(pg_get_indexdef(i.indexrelid, kk, true) order by kk) as ifadeler from generate_series(1, i.indnkeyatts) kk) x
   where i.indrelid = v_rel and i.indisunique and not i.indisprimary and i.indisvalid
     and i.indpred is null
     and not (x.ifadeler ? 'id');

  for v_i in 0 .. v_toplam - 1 loop
    v_satir := p_satirlar -> v_i;
    v_h := '{}'::text[]; v_u := '{}'::text[]; v_islem := null; v_fark := '{}'::jsonb; v_anahtar := '{}'::jsonb; v_eski := null; v_norm := null; v_payload := '{}'::jsonb;
    v_w := v_w_orj;
    begin
      if jsonb_typeof(v_satir) <> 'object' then
        v_h := array['satır bir JSON nesnesi olmalı'];
      else
        if v_satir ? 'tenant_id' then
          v_h := v_h || 'tenant_id satırda olamaz: kiracı yalnız p_tenant_id parametresinden gelir'::text;
        end if;
        for v_kolon in select jsonb_object_keys(v_satir) loop
          if v_kolon = 'tenant_id' then
            continue;
          elsif v_kolon = 'seriler' and p_tablo = 'katalog_ust_aile' then
            continue;  -- aileSayfa.seriler: yalnız denetim içindir, saklanmaz
          elsif v_kolon = any (v_sistem) then
            v_h := v_h || ('sistem kolonu yazılamaz: ' || v_kolon);
          elsif v_kolon = 'satis_kipi' and p_tablo = 'vitrin_ayari' then
            v_h := v_h || 'satis_kipi hiçbir kaynaktan yazılamaz (OPS hükmü; tek kaynak satis-kipi-gecis-standard)'::text;
          elsif not (v_kolon = any (v_kolonlar)) then
            v_h := v_h || ('bilinmeyen ya da yazılamayan kolon: ' || v_kolon);
          elsif v_kolon = any (v_w_gen) or v_kolon = any (v_k) then
            null;  -- yazıcı kümesinde ya da arama anahtarı
          else
            v_h := v_h || ('kolon bu kaynağın yazıcı kümesinde değil: ' || v_kolon
                           || case when v_kolon = any (v_p) then ' (paket kolonu)' when v_kolon = any (v_y) then ' (panel kolonu)' else ' (hiçbir kaynak yazamaz)' end);
          end if;
        end loop;
        foreach v_kolon in array v_k loop
          -- Boş bırakılabilir anahtar kolonu (ör. fiyat listesi segment, NULLS NOT DISTINCT) gönderilmezse NULL sayılır; NOT NULL olanlar açıkça gelmeli.
          if not (v_satir ? v_kolon) and v_kolon = any (v_notnull) then
            v_h := v_h || ('anahtar kolon eksik: ' || v_kolon);
          end if;
        end loop;

        if cardinality(v_h) = 0 then
          v_anahtar := coalesce((select jsonb_object_agg(kk, v_satir -> kk) from unnest(v_k) kk), '{}'::jsonb);
          v_where := case when cardinality(v_k) = 0 then 'true'
                          else (select string_agg(format('t.%1$I is not distinct from (jsonb_populate_record(null::%2$s, $2)).%1$I', kk, v_rel::text), ' and ') from unnest(v_k) kk) end;
          if p_tablo = 'katalog_kategori_sss' then
            v_arr := '[]'::jsonb;   -- sil-yaz: her parti satırı yeni satırdır
          else
            execute format('select coalesce(jsonb_agg(x), ''[]''::jsonb) from (select to_jsonb(t) as x from %s t where t.tenant_id = $1 and %s limit 2) s', v_rel::text, v_where)
              into v_arr using p_tenant_id, v_satir;
          end if;
          if jsonb_array_length(v_arr) > 1 then
            v_h := v_h || 'anahtar birden çok satırı eşliyor'::text;
          elsif jsonb_array_length(v_arr) = 1 then
            v_eski := v_arr -> 0;
          end if;
        end if;

        -- M1 (ALT-434): panel kaynaklı satır paketle ezilmez. Karar ESKİ satırın kaynağına göredir, gelen satırın değerine göre DEĞİL:
        -- paket her yüklemede kaynak='unopim' ve slug gönderir; gelen değere bakmak çakışan SKU'da paketin panel satırını sahiplenmesine yol açardı.
        -- NULL kaynak paket sahipli sayılır (canlıda 1306 satırın hepsi 'unopim'; NULL yok). Atlanan satır iş kurallarıyla doğrulanmaz, yazılmaz, partiyi bloklamaz.
        -- Kolon ve anahtar denetimleri (yukarıda) atlamadan ÖNCE koşar: bilinmeyen kolonlu panel SKU'su atlanmaz, satır hatası olur.
        if cardinality(v_h) = 0 and p_tablo = 'katalog_model' then
          if p_sinif = 'p' and v_eski is null and (v_satir ->> 'kaynak') = 'panel' then
            v_h := v_h || 'paket kaynak=panel yazamaz: panel kaynaklı satırı yalnız panel ekler'::text;
          elsif p_sinif = 'p' and v_eski is not null and (v_eski ->> 'kaynak') = 'panel' then
            v_islem := 'atlandi';
          elsif p_sinif = 'y' then
            v_ks := public.katalog_tablo_kurali(p_tablo, v_eski);
            v_w_satir := array(select jsonb_array_elements_text(v_ks -> 'y'));
            v_w := v_w_satir;
            foreach v_kolon in array array(select jsonb_object_keys(v_satir)) loop
              if v_kolon <> 'tenant_id' and not (v_kolon = any (v_w_satir)) and not (v_kolon = any (v_k)) then
                v_h := v_h || ('kolon bu satırın kaynağında panel tarafından yazılamaz: ' || v_kolon);
              end if;
            end loop;
            if v_eski is null and (v_satir ->> 'kaynak') is distinct from 'panel' then
              v_h := v_h || 'panel yeni satırda kaynak=panel yazmalı'::text;
            end if;
          end if;
        end if;

        -- Alt satırlar sahibini izler (güvenlik okuması Ö2): paket, panel kaynaklı modelin görsel ve kademe satırını yazmaz (yeni ya da var olan; atlanır).
        if cardinality(v_h) = 0 and p_sinif = 'p' and p_tablo in ('katalog_model_gorsel', 'katalog_model_kademe')
           and pg_input_is_valid(v_satir ->> 'model_id', 'uuid')
           and exists (select 1 from public.katalog_model m
                        where m.tenant_id = p_tenant_id and m.id = (v_satir ->> 'model_id')::uuid and m.kaynak = 'panel') then
          v_islem := 'atlandi';
        end if;

        if cardinality(v_h) = 0 and v_islem is distinct from 'atlandi' then
          v_payload := coalesce((select jsonb_object_agg(e.key, e.value) from jsonb_each(v_satir) e where e.key = any (v_kolonlar) and e.key <> 'tenant_id'), '{}'::jsonb);
          if v_eski is null then
            -- Yeni satır: bütün kolonlar yazıcı kümesinde olmalı (arama anahtarı yalnız küme boşsa kabul: panel P tablosunda satır yaratamaz).
            foreach v_kolon in array array(select jsonb_object_keys(v_payload)) loop
              if not (v_kolon = any (v_w)) and not (v_kolon = any (v_k) and cardinality(v_p) = 0) then
                v_h := v_h || ('yeni satır yaratılamaz: kolon bu kaynağın kümesinde değil: ' || v_kolon);
              end if;
            end loop;
            v_aday := v_varsayilan || v_payload || jsonb_build_object('tenant_id', p_tenant_id);
            if 'id' = any (v_kolonlar) then
              v_aday := v_aday || jsonb_build_object('id', gen_random_uuid());
            end if;
          else
            v_aday := v_eski || v_payload;
          end if;
          execute format('select to_jsonb(jsonb_populate_record(null::%s, $1))', v_rel::text) into v_norm using v_aday;

          for v_kolon in select jsonb_object_keys(v_payload) loop
            if v_eski is null then
              v_fark := v_fark || jsonb_build_object(v_kolon, jsonb_build_object('yeni', v_norm -> v_kolon));
            elsif (v_eski -> v_kolon) is distinct from (v_norm -> v_kolon) then
              v_fark := v_fark || jsonb_build_object(v_kolon, jsonb_build_object('eski', v_eski -> v_kolon, 'yeni', v_norm -> v_kolon));
            end if;
          end loop;
          v_islem := case when v_eski is null then 'ekle' when v_fark = '{}'::jsonb then 'degismez' else 'guncelle' end;

          if v_islem <> 'degismez' and cardinality(v_h) = 0 then
            -- NOT NULL
            foreach v_kolon in array v_notnull loop
              if (v_norm -> v_kolon) is null or jsonb_typeof(v_norm -> v_kolon) = 'null' then
                v_h := v_h || ('zorunlu kolon boş: ' || v_kolon);
              end if;
            end loop;
            -- CHECK
            if v_check_sql is not null then
              execute v_check_sql into v_ihlal using v_norm;
              v_h := v_h || coalesce(array(select 'kısıt ihlali: ' || x from unnest(v_ihlal) x), '{}'::text[]);
            end if;
            -- UNIQUE (parti içi ve veritabanı) ve iş anahtarı tekrarı
            v_key := 'anahtar|' || (select coalesce(jsonb_agg(v_norm -> kk), '[]'::jsonb)::text from unnest(v_k) kk);
            if cardinality(v_k) > 0 then
              if v_gorulen ? v_key then
                v_h := v_h || ('parti içi tekrar: aynı anahtar satır ' || (v_gorulen ->> v_key) || ' ile aynı');
              else
                v_gorulen := v_gorulen || jsonb_build_object(v_key, v_i + 1);
              end if;
            end if;
            for u in select e from jsonb_array_elements(v_uniq) e loop
              v_ifadeler := array(select jsonb_array_elements_text(u -> 'ifadeler'));
              execute format('select array[%s]::text[] from jsonb_populate_record(null::%s, $1)',
                             (select string_agg(format('(%s)::text', x), ', ') from unnest(v_ifadeler) x), v_rel::text)
                into v_vals using v_norm;
              if (u ->> 'nnd')::boolean or not exists (select 1 from unnest(v_vals) z where z is null) then
                v_key := (u ->> 'ad') || '|' || v_vals::text;
                if v_gorulen ? v_key then
                  v_h := v_h || ('parti içi çakışma: ' || (u ->> 'ad') || ' (satır ' || (v_gorulen ->> v_key) || ' ile aynı)');
                else
                  v_gorulen := v_gorulen || jsonb_build_object(v_key, v_i + 1);
                end if;
                v_where := (select string_agg(format('(%s)::text is not distinct from $2[%s]', x, ord), ' and ') from unnest(v_ifadeler) with ordinality ux(x, ord));
                execute format('select exists (select 1 from %s t where t.tenant_id = $1 and %s and t.%I is distinct from (jsonb_populate_record(null::%s, $3)).%I%s)',
                               v_rel::text, v_where, v_pk, v_rel::text, v_pk, v_haric)
                  into v_dup using p_tenant_id, v_vals, v_norm, v_sil;
                if v_dup then
                  v_h := v_h || ('veritabanı çakışması: ' || (u ->> 'ad'));
                end if;
              end if;
            end loop;
            -- İş kuralları (FK dahil)
            v_h := v_h || public.katalog_satir_dogrula(p_tablo, v_norm, v_eski);
          end if;

          -- Uyarı sınıfı (ret değil): aileSayfa.seriler ile seri kayıtlarındaki ust_aile_id uyuşmuyorsa
          if p_tablo = 'katalog_ust_aile' and v_satir ? 'seriler' and v_eski is not null then
            if jsonb_typeof(v_satir -> 'seriler') = 'array' then
              v_gelen := array(select jsonb_array_elements_text(v_satir -> 'seriler') order by 1);
              v_db := array(select a.kod from public.katalog_aile a
                             where a.tenant_id = p_tenant_id and a.ust_aile_id = (v_eski ->> 'id')::uuid and a.durum <> 'arsiv' order by 1);
              if v_gelen is distinct from v_db then
                v_u := v_u || ('aileSayfa.seriler ile seri kayıtlarındaki ust_aile_id uyuşmuyor (uyarı; ret değil): yalnız listede: '
                               || coalesce(array_to_string(array(select x from unnest(v_gelen) x where x <> all (v_db)), ', '), '')
                               || ' | yalnız kayıtta: ' || coalesce(array_to_string(array(select x from unnest(v_db) x where x <> all (v_gelen)), ', '), ''));
              end if;
            else
              v_h := v_h || 'seriler bir dizi olmalı'::text;
            end if;
          end if;
        end if;
      end if;
    exception when others then
      v_h := v_h || ('satır işlenemedi: ' || sqlerrm);
    end;

    if cardinality(v_h) > 0 then
      v_hata := v_hata + 1;
    elsif v_islem = 'atlandi' then
      v_atlandi := v_atlandi + 1;
      v_atlanan := v_atlanan || jsonb_build_array(jsonb_build_object('sira', v_i + 1, 'anahtar', v_anahtar, 'neden', 'elle eklenmiş, atlandı'));
    elsif v_islem = 'ekle' then v_ekle := v_ekle + 1;
    elsif v_islem = 'guncelle' then v_guncelle := v_guncelle + 1;
    else v_degismez := v_degismez + 1;
    end if;
    if cardinality(v_u) > 0 then v_uyari := v_uyari + 1; end if;
    v_satirlar := v_satirlar || jsonb_build_array(jsonb_build_object(
      'sira', v_i + 1, 'islem', case when cardinality(v_h) > 0 then 'hata' else coalesce(v_islem, 'hata') end, 'niyet', v_islem,
      'anahtar', v_anahtar, 'hatalar', to_jsonb(v_h), 'uyarilar', to_jsonb(v_u), 'fark', v_fark));
    if p_yaz and cardinality(v_h) = 0 and v_islem in ('ekle', 'guncelle') then
      v_yazilacak := v_yazilacak || jsonb_build_array(jsonb_build_object(
        'islem', v_islem, 'payload', v_payload, 'fark', v_fark, 'pk', v_eski ->> v_pk));
    end if;
  end loop;

  -- YAZIM: yalnız istendiyse ve sıfır hata varsa. EXCEPTION bloğu yoktur: herhangi bir hata çağrıyı bütünüyle düşürür.
  if p_yaz and v_hata = 0 then
    -- Kiracı başına TEK kilit (doğrulama tetiğiyle aynı anahtar; aynı oturumda yeniden alınabilir).
    perform pg_advisory_xact_lock(hashtextextended('katalog:' || p_tenant_id::text, 0));
    if p_tablo = 'katalog_kategori_sss' and cardinality(v_sil) > 0 then
      perform set_config('katalog.silme', p_tablo, true);
      delete from public.katalog_kategori_sss s where s.tenant_id = p_tenant_id and s.kategori_id = any (v_sil);
      perform set_config('katalog.silme', '', true);
    end if;
    for v_j in 0 .. jsonb_array_length(v_yazilacak) - 1 loop
      w := v_yazilacak -> v_j;
      if w ->> 'islem' = 'ekle' then
        v_cols := (select string_agg(quote_ident(kk), ', ') from (select jsonb_object_keys(w -> 'payload') kk union select 'tenant_id') s);
        execute format('insert into %s (%s) select %s from jsonb_populate_record(null::%s, $1)', v_rel::text, v_cols, v_cols, v_rel::text)
          using (w -> 'payload') || jsonb_build_object('tenant_id', p_tenant_id);
      else
        v_cols := (select string_agg(quote_ident(kk), ', ') from jsonb_object_keys(w -> 'fark') kk);
        execute format('update %s t set (%s) = (select %s from jsonb_populate_record(null::%s, $1)) where t.tenant_id = $2 and t.%I = $3::uuid',
                       v_rel::text, v_cols, v_cols, v_rel::text, v_pk)
          using w -> 'payload', p_tenant_id, w ->> 'pk';
      end if;
    end loop;
  end if;

  return jsonb_build_object(
    'tablo', p_tablo, 'tenant_id', p_tenant_id, 'sinif', p_sinif, 'kuru_kosu', not p_yaz,
    'ok', v_hata = 0, 'yazildi', p_yaz and v_hata = 0,
    'ozet', jsonb_build_object('toplam', v_toplam, 'ekle', v_ekle, 'guncelle', v_guncelle, 'degismez', v_degismez, 'hata', v_hata, 'uyari', v_uyari, 'sil', v_silinen, 'atlandi', v_atlandi),
    'atlanan', v_atlanan,
    'silinecek_kategoriler', v_silinecek,
    'satirlar', v_satirlar);
end
$_$;


ALTER FUNCTION "public"."katalog_isle"("p_tenant_id" "uuid", "p_tablo" "text", "p_satirlar" "jsonb", "p_sinif" "text", "p_yaz" boolean) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."katalog_onizle"("p_tenant_id" "uuid", "p_tablo" "text", "p_satirlar" "jsonb") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_sinif text;
begin
  -- Yazıcı sınıfı çağıran role göre: service_role paket, oturumlu yönetici panel. Yetki kapısı yukle ile aynıdır.
  v_sinif := public.katalog_yetki_coz(p_tenant_id, case when coalesce(auth.role(), '') = 'service_role' then 'katalog_betigi' else 'panel' end);
  return public.katalog_isle(p_tenant_id, p_tablo, p_satirlar, v_sinif, false);
end
$$;


ALTER FUNCTION "public"."katalog_onizle"("p_tenant_id" "uuid", "p_tablo" "text", "p_satirlar" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."katalog_panel_model_liste"("p_tenant" "uuid", "p_ara" "text" DEFAULT NULL::"text", "p_durum" "text" DEFAULT NULL::"text", "p_kaynak" "text" DEFAULT NULL::"text", "p_aile_id" "uuid" DEFAULT NULL::"uuid", "p_fotosuz" boolean DEFAULT NULL::boolean, "p_teklif_modu" boolean DEFAULT NULL::boolean, "p_sirala" "text" DEFAULT 'ad'::"text", "p_yon" "text" DEFAULT 'asc'::"text", "p_sayfa" integer DEFAULT 1, "p_boyut" integer DEFAULT 50) RETURNS "jsonb"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $_$
declare
  v_ara text := nullif(btrim(coalesce(p_ara, '')), '');
  v_desen text;
  v_sutun text;
  v_yon text;
  v_ofset integer;
  v_sonuc jsonb;
begin
  perform public.katalog_yetki_coz(p_tenant, 'panel');

  if p_durum is not null and p_durum <> all (array['taslak', 'yayinda', 'arsiv']) then
    raise exception 'katalog_panel_model_liste: p_durum geçersiz' using errcode = '22023';
  end if;
  if p_kaynak is not null and p_kaynak <> all (array['unopim', 'panel']) then
    raise exception 'katalog_panel_model_liste: p_kaynak geçersiz' using errcode = '22023';
  end if;
  if p_sayfa is null or p_sayfa < 1 or p_sayfa > 100000 or p_boyut is null or p_boyut < 1 or p_boyut > 200 then
    raise exception 'katalog_panel_model_liste: sayfa/boyut geçersiz (sayfa 1-100000, boyut 1-200)' using errcode = '22023';
  end if;
  if v_ara is not null and length(v_ara) > 100 then
    raise exception 'katalog_panel_model_liste: arama en çok 100 karakter' using errcode = '22023';
  end if;

  v_sutun := case coalesce(p_sirala, 'ad')
    when 'ad' then 'm.ad_tr'
    when 'sku' then 'm.sku'
    when 'model_kodu' then 'm.model_kodu'
    when 'durum' then 'm.durum'
    when 'guncelleme' then 'm.updated_at'
    when 'stok' then 'm.stok_adedi'
    else null
  end;
  v_yon := case lower(coalesce(p_yon, 'asc')) when 'asc' then 'asc' when 'desc' then 'desc' else null end;
  if v_sutun is null or v_yon is null then
    raise exception 'katalog_panel_model_liste: sıralama geçersiz' using errcode = '22023';
  end if;

  -- LIKE özel karakterleri kaçırılır; kullanıcı girdisi sorgu metnine ASLA yazılmaz (parametre).
  v_desen := case when v_ara is null then null
    else '%' || replace(replace(replace(v_ara, '\', '\\'), '%', '\%'), '_', '\_') || '%' end;
  v_ofset := (p_sayfa - 1) * p_boyut;

  execute format($q$
    with suz as (
      select m.id, m.sku, m.model_kodu, m.ad_tr, m.ad_en, m.aile_id, m.durum, m.teklif_modu, m.kdv_orani, m.kaynak, m.updated_at,
             a.ad_tr as aile_ad_tr, k.ad as marka_ad, s.stok_adedi,
             (select count(*) from public.katalog_model_gorsel g where g.tenant_id = m.tenant_id and g.model_id = m.id and g.durum <> 'arsiv') as gorsel_sayisi
        from public.katalog_model m
        left join public.katalog_aile a on a.tenant_id = m.tenant_id and a.id = m.aile_id
        left join public.katalog_marka k on k.tenant_id = a.tenant_id and k.id = a.marka_id
        left join public.katalog_model_stok s on s.tenant_id = m.tenant_id and s.model_id = m.id
       where m.tenant_id = $1
         and ($2::text is null or m.ad_tr ilike $2 escape '\' or m.ad_en ilike $2 escape '\' or m.sku ilike $2 escape '\' or m.model_kodu ilike $2 escape '\')
         and ($3::text is null or m.durum = $3)
         and ($4::text is null or m.kaynak = $4)
         and ($5::uuid is null or m.aile_id = $5)
         and ($6::boolean is null or $6 = not exists (select 1 from public.katalog_model_gorsel g2 where g2.tenant_id = m.tenant_id and g2.model_id = m.id and g2.durum <> 'arsiv'))
         and ($7::boolean is null or m.teklif_modu = $7)
    ), sayfa as (
      select m.*, row_number() over (order by %s %s nulls last, m.id) as rn
        from suz as m
       order by rn
       limit $8 offset $9
    )
    select jsonb_build_object(
      'toplam', (select count(*) from suz),
      'sayfa', $10::integer,
      'boyut', $8::integer,
      'satirlar', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', sp.id, 'sku', sp.sku, 'model_kodu', sp.model_kodu, 'ad_tr', sp.ad_tr, 'ad_en', sp.ad_en,
          'aile_id', sp.aile_id, 'aile_ad_tr', sp.aile_ad_tr, 'marka_ad', sp.marka_ad,
          'durum', sp.durum, 'teklif_modu', sp.teklif_modu, 'kdv_orani', sp.kdv_orani, 'kaynak', sp.kaynak,
          'guncelleme', sp.updated_at, 'gorsel_sayisi', sp.gorsel_sayisi, 'stok_adedi', sp.stok_adedi,
          'fiyat', (select jsonb_build_object('min', min(coalesce(f.brut, round(f.net * (1 + f.kdv_orani / 100), 2))),
                                              'max', max(coalesce(f.brut, round(f.net * (1 + f.kdv_orani / 100), 2))),
                                              'para_birimi', case when count(distinct f.para_birimi) = 1 then min(f.para_birimi) end)
                      from public.katalog_model_fiyat f where f.tenant_id = $1 and f.model_id = sp.id and f.durum <> 'arsiv')
        ) order by sp.rn)
        from sayfa sp
      ), '[]'::jsonb)
    )
  $q$, v_sutun, v_yon)
  into v_sonuc
  using p_tenant, v_desen, p_durum, p_kaynak, p_aile_id, p_fotosuz, p_teklif_modu, p_boyut, v_ofset, p_sayfa;

  return v_sonuc;
end
$_$;


ALTER FUNCTION "public"."katalog_panel_model_liste"("p_tenant" "uuid", "p_ara" "text", "p_durum" "text", "p_kaynak" "text", "p_aile_id" "uuid", "p_fotosuz" boolean, "p_teklif_modu" boolean, "p_sirala" "text", "p_yon" "text", "p_sayfa" integer, "p_boyut" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."katalog_panel_model_oku"("p_tenant" "uuid", "p_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_satir jsonb;
begin
  perform public.katalog_yetki_coz(p_tenant, 'panel');
  select to_jsonb(m) into v_satir
    from public.katalog_model m
   where m.tenant_id = p_tenant and m.id = p_id;
  return v_satir; -- bulunamazsa NULL; kaynak ve *_kaynak kolonları dahil (tablo yetkisiyle açık değil)
end
$$;


ALTER FUNCTION "public"."katalog_panel_model_oku"("p_tenant" "uuid", "p_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."katalog_satir_dogrula"("p_tablo" "text", "p_satir" "jsonb", "p_eski" "jsonb" DEFAULT NULL::"jsonb") RETURNS "text"[]
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $_$
declare
  v_h text[] := '{}'::text[];
  v_t uuid := nullif(p_satir ->> 'tenant_id', '')::uuid;
  v_id uuid := nullif(p_satir ->> 'id', '')::uuid;
  v_rel regclass := to_regclass('public.' || quote_ident(p_tablo));
  v_yayin boolean := coalesce(p_satir ->> 'durum' = 'yayinda', false);
  v_eski_yayin boolean := coalesce(p_eski ->> 'durum' = 'yayinda', false);
  v_gecis boolean;
  k record;
  v_n int;
  v_dd text;
  v_where text;
  v_degisti boolean;
  v_kol text;
  v_en text;
  v_liste text[];
  v_pt jsonb;
  v_x numeric;
  v_prev numeric;
  v_ust uuid;
  v_kd int;
  v_ukd int;
begin
  if v_rel is null or v_t is null then
    return array['doğrulama: tablo ya da tenant_id yok'];
  end if;
  v_gecis := v_yayin and not v_eski_yayin;

  -- (A) FK kenarları pg_constraint'ten: ebeveyn VAR mı (kiracı bağlı) ve yayına geçişte ebeveyn YAYINDA mı. MATCH SIMPLE: FK kolonlarından biri
  -- boşsa denetlenmez (ust_aile_id, kume_id gibi isteğe bağlılar).
  for k in
    select c.conname,
           c.confrelid = c.conrelid as kendine,
           c.confrelid::regclass::text as ebeveyn,
           (select array_agg(a.attname::text order by u.ord) from unnest(c.conkey) with ordinality u(n, ord)
              join pg_attribute a on a.attrelid = c.conrelid and a.attnum = u.n) as cks,
           (select array_agg(a.attname::text order by u.ord) from unnest(c.confkey) with ordinality u(n, ord)
              join pg_attribute a on a.attrelid = c.confrelid and a.attnum = u.n) as pks
      from pg_constraint c
     where c.contype = 'f' and c.conrelid = v_rel and c.confrelid <> 'public.tenants'::regclass
     order by c.conname
  loop
    -- Kendine referans (kategori.ust_id): politikada kendine başvuru özyineleme verir, bu yüzden görünürlük kuralı YAZMA tarafındadır: satır yayından
    -- çekilirken yayında çocuğu varsa reddedilir. Satırın kendi FK kolonları boş olsa da (kademe-1 kategori) çocukları olabilir: MATCH SIMPLE atlamasından ÖNCE.
    if k.kendine and v_eski_yayin and not v_yayin and p_eski is not null then
      v_where := (select string_agg(format('c.%I = (jsonb_populate_record(null::%s, $1)).%I', ck, v_rel::text, pk), ' and ')
                    from unnest(k.pks, k.cks) u(pk, ck));
      execute format('select count(*) from %s c where %s and c.durum = ''yayinda''', v_rel::text, v_where) into v_n using p_eski;
      if v_n > 0 then
        v_h := v_h || 'yayında çocuk satırı olan satır yayından çekilemez (önce çocuklar)'::text;
      end if;
    end if;
    -- MATCH SIMPLE: herhangi bir FK kolonu boşsa atla
    if exists (select 1 from unnest(k.cks) ck where p_satir -> ck is null or jsonb_typeof(p_satir -> ck) = 'null') then
      continue;
    end if;
    v_where := (select string_agg(format('p.%I = (jsonb_populate_record(null::%s, $1)).%I', pk, v_rel::text, ck), ' and ')
                  from unnest(k.pks, k.cks) u(pk, ck));
    execute format('select count(*), max(p.durum) from %s p where %s', k.ebeveyn, v_where) into v_n, v_dd using p_satir;
    if v_n = 0 then
      v_h := v_h || ('ebeveyn kaydı yok: ' || array_to_string(array(select ck from unnest(k.cks) ck where ck <> 'tenant_id'), ', '));
      continue;
    end if;
    if p_tablo <> 'katalog_model_fiyat' and v_yayin then
      v_degisti := p_eski is not null and exists (
        select 1 from unnest(k.cks) ck where (p_eski ->> ck) is distinct from (p_satir ->> ck));
      if (v_gecis or v_degisti) and v_dd is distinct from 'yayinda' then
        v_h := v_h || ('yayındaki satırın ebeveyni yayında değil: ' || array_to_string(array(select ck from unnest(k.cks) ck where ck <> 'tenant_id'), ', '));
      end if;
    end if;
  end loop;

  -- (B) Yayında EN etiket ve ad zorunlu (karar 413; taslakta boş kalabilir).
  v_en := case p_tablo
            when 'katalog_kategori' then 'ad_en' when 'katalog_aile' then 'ad_en' when 'katalog_model' then 'ad_en'
            when 'uygulama_alani' then 'ad_en' when 'uygulama_bolumu' then 'ad_en' when 'uygulama_mahal' then 'ad_en'
            when 'katalog_ozellik_grup' then 'etiket_en' when 'katalog_ozellik' then 'etiket_en' when 'katalog_ozellik_deger' then 'etiket_en'
            else null end;
  if v_yayin and v_en is not null and btrim(coalesce(p_satir ->> v_en, '')) = '' then
    v_h := v_h || ('yayında ' || v_en || ' zorunlu');
  end if;

  -- (C) Adres dondurma (cetvel §4): yayındaki satırın slug'ı değiştirilemez (boştan dolduruma izin).
  if v_eski_yayin and p_eski is not null then
    foreach v_kol in array case p_tablo
        when 'icerik_yazi' then array['slug_tr', 'slug_en'] when 'katalog_marka' then array['slug']
        when 'katalog_kategori' then array['slug_tr', 'slug_en'] when 'katalog_ust_aile' then array['slug_tr', 'slug_en']
        when 'katalog_aile' then array['slug_tr', 'slug_en'] when 'katalog_model' then array['slug_tr', 'slug_en']
        else '{}'::text[] end
    loop
      if (p_eski ->> v_kol) is not null and (p_satir ->> v_kol) is distinct from (p_eski ->> v_kol) then
        v_h := v_h || ('yayındaki satırın adresi (slug) değiştirilemez: ' || v_kol);
      end if;
    end loop;
  end if;

  -- (D) Tabloya özgü kurallar
  if p_tablo = 'katalog_kategori' then
    v_ust := nullif(p_satir ->> 'ust_id', '')::uuid;
    if v_ust is not null then
      select c.kademe into v_ukd from public.katalog_kategori c where c.tenant_id = v_t and c.id = v_ust;
      if v_ukd is not null and (p_satir ->> 'kademe')::int <> v_ukd + 1 then
        v_h := v_h || 'kademe, üst kategorinin kademesi + 1 olmalı'::text;
      end if;
      if exists (select 1 from public.katalog_aile a where a.tenant_id = v_t and a.kategori_id = v_ust)
         or exists (select 1 from public.katalog_kategori_aile_baglanti b where b.tenant_id = v_t and b.kategori_id = v_ust) then
        v_h := v_h || 'üst kategoride seri var: yaprak kategorinin altına kategori eklenemez'::text;
      end if;
    end if;
    if p_eski is not null and v_id is not null
       and ((p_eski ->> 'kademe') is distinct from (p_satir ->> 'kademe') or (p_eski ->> 'ust_id') is distinct from (p_satir ->> 'ust_id'))
       and (exists (select 1 from public.katalog_kategori c where c.tenant_id = v_t and c.ust_id = v_id)
            or exists (select 1 from public.katalog_kategori_baglanti b where b.tenant_id = v_t and (b.ebeveyn_id = v_id or b.kategori_id = v_id))) then
      v_h := v_h || 'altında ya da bağlantısında kategori olan kategorinin kademesi ve üstü değiştirilemez'::text;
    end if;

  elsif p_tablo = 'katalog_kategori_baglanti' then
    select c.kademe, c.ust_id into v_kd, v_ust from public.katalog_kategori c
     where c.tenant_id = v_t and c.id = nullif(p_satir ->> 'kategori_id', '')::uuid;
    select c.kademe into v_ukd from public.katalog_kategori c
     where c.tenant_id = v_t and c.id = nullif(p_satir ->> 'ebeveyn_id', '')::uuid;
    if v_kd is not null and v_ukd is not null and v_kd <> v_ukd + 1 then
      v_h := v_h || 'bağlantı: kategorinin kademesi ebeveynin kademesi + 1 olmalı'::text;
    end if;
    if v_ust is not null and v_ust = nullif(p_satir ->> 'ebeveyn_id', '')::uuid then
      v_h := v_h || 'bağlantı: ebeveyn zaten birincil ebeveyn (ust_id)'::text;
    end if;
    if exists (select 1 from public.katalog_aile a where a.tenant_id = v_t and a.kategori_id = nullif(p_satir ->> 'ebeveyn_id', '')::uuid) then
      v_h := v_h || 'bağlantı: ebeveyn kategoride seri var'::text;
    end if;

  elsif p_tablo = 'katalog_aile' then
    if exists (select 1 from public.katalog_kategori c where c.tenant_id = v_t and c.ust_id = nullif(p_satir ->> 'kategori_id', '')::uuid)
       or exists (select 1 from public.katalog_kategori_baglanti b where b.tenant_id = v_t and b.ebeveyn_id = nullif(p_satir ->> 'kategori_id', '')::uuid) then
      v_h := v_h || 'kategori yaprak değil: seri yalnız yaprak kategoriye bağlanır'::text;
    end if;


  elsif p_tablo = 'katalog_kategori_aile_baglanti' then
    if exists (select 1 from public.katalog_kategori c where c.tenant_id = v_t and c.ust_id = nullif(p_satir ->> 'kategori_id', '')::uuid)
       or exists (select 1 from public.katalog_kategori_baglanti b where b.tenant_id = v_t and b.ebeveyn_id = nullif(p_satir ->> 'kategori_id', '')::uuid) then
      v_h := v_h || 'kategori yaprak değil: seri yalnız yaprak kategoriye bağlanır'::text;
    end if;
    if exists (select 1 from public.katalog_aile a where a.tenant_id = v_t and a.id = nullif(p_satir ->> 'aile_id', '')::uuid
                  and a.kategori_id = nullif(p_satir ->> 'kategori_id', '')::uuid) then
      v_h := v_h || 'seri zaten bu kategoride (birincil kategori)'::text;
    end if;

  elsif p_tablo = 'katalog_model' then
    -- M1 (ALT-434): kaynak sahipliği değişmez. Panel satırı paketle, paket (ya da NULL kaynaklı) satır panelle sahiplenilemez.
    if p_eski is not null
       and coalesce((p_eski ->> 'kaynak') = 'panel', false) is distinct from coalesce((p_satir ->> 'kaynak') = 'panel', false) then
      v_h := v_h || 'kaynak değiştirilemez: panel kaynaklı satır paketle, paket kaynaklı satır panelle sahiplenilemez'::text;
    end if;
    select array_agg(x order by x) into v_liste
      from jsonb_object_keys(coalesce(p_satir -> 'teknik', '{}'::jsonb)) x
     where not exists (select 1 from public.katalog_ozellik o where o.tenant_id = v_t and o.anahtar = x);
    if v_liste is not null then
      v_h := v_h || ('katalog_ozellik sözlüğünde olmayan teknik anahtar: ' || array_to_string(v_liste[1:5], ', '));
    end if;
    if v_gecis and not exists (select 1 from public.katalog_model_gorsel g where g.tenant_id = v_t and g.model_id = v_id and g.durum <> 'arsiv') then
      v_h := v_h || 'yayına geçen modelin görseli yok (katalog_model_gorsel)'::text;
    end if;
    -- Satıştaki model (yayında ve teklif modu kapalı): geçerli standart fiyat şart. Geçiş anında denetlenir; fiyatın sonradan sona ermesi okuma tarafıdır.
    if v_yayin and coalesce((p_satir ->> 'teklif_modu')::boolean, true) = false
       and (v_gecis or (p_eski ->> 'teklif_modu') is distinct from (p_satir ->> 'teklif_modu'))
       and not exists (
         select 1 from public.katalog_model_fiyat f
           join public.katalog_fiyat_listesi l on l.tenant_id = f.tenant_id and l.id = f.liste_id
          where f.tenant_id = v_t and f.model_id = v_id and l.kod = 'standart' and l.aktif and l.durum <> 'arsiv'
            and f.durum <> 'arsiv' and f.net > 0 and f.gecerli_bas <= now() and (f.gecerli_bit is null or f.gecerli_bit > now())) then
      v_h := v_h || 'satıştaki modelin geçerli standart fiyatı yok'::text;
    end if;

  elsif p_tablo = 'katalog_model_gorsel' then
    -- Medya host kısıtı M1'de CHECK olarak durur (katalog_model_gorsel_yol_medya_ck); motor onu pg_constraint'ten türetir, burada yinelenmez.
    -- Yayındaki modelin son görseli arşive çekilemez.
    if p_eski is not null and (p_eski ->> 'durum') <> 'arsiv' and (p_satir ->> 'durum') = 'arsiv'
       and exists (select 1 from public.katalog_model m where m.tenant_id = v_t and m.id = nullif(p_satir ->> 'model_id', '')::uuid and m.durum = 'yayinda')
       and not exists (select 1 from public.katalog_model_gorsel g
                        where g.tenant_id = v_t and g.model_id = nullif(p_satir ->> 'model_id', '')::uuid and g.id <> v_id and g.durum <> 'arsiv') then
      v_h := v_h || 'yayındaki modelin son görseli arşive çekilemez'::text;
    end if;

  elsif p_tablo = 'katalog_aile_uygulama' then
    if p_eski is not null and (p_eski ->> 'durum') <> 'arsiv' and (p_satir ->> 'durum') = 'arsiv'
       and exists (select 1 from public.katalog_aile a where a.tenant_id = v_t and a.id = nullif(p_satir ->> 'aile_id', '')::uuid and a.durum = 'yayinda')
       and not exists (select 1 from public.katalog_aile_uygulama u
                        where u.tenant_id = v_t and u.aile_id = nullif(p_satir ->> 'aile_id', '')::uuid and u.id <> v_id and u.durum <> 'arsiv') then
      v_h := v_h || 'yayındaki serinin son uygulama etiketi arşive çekilemez'::text;
    end if;

  elsif p_tablo = 'katalog_model_kademe' then
    foreach v_kol in array array['egri_pq', 'egri_pw'] loop
      if jsonb_typeof(p_satir -> v_kol) = 'array' then
        v_prev := null;
        for v_pt in select e from jsonb_array_elements(p_satir -> v_kol) e loop
          -- (plpgsql IF ... THEN gövdesinde CASE'in kendi THEN'i ayrıştırmayı bozar; koşul parantez içinde)
          if not (case when jsonb_typeof(v_pt) = 'array'
                       then jsonb_array_length(v_pt) = 2 and jsonb_typeof(v_pt -> 0) = 'number' and jsonb_typeof(v_pt -> 1) = 'number'
                       else false end) then
            v_h := v_h || (v_kol || ': her nokta [x, y] sayı çifti olmalı');
            exit;
          end if;
          v_x := (v_pt ->> 0)::numeric;
          if v_prev is not null and v_x <= v_prev then
            v_h := v_h || (v_kol || ': x değerleri artan olmalı');
            exit;
          end if;
          v_prev := v_x;
        end loop;
      end if;
    end loop;

  elsif p_tablo in ('uygulama_alani', 'uygulama_mahal') then
    -- A12 (adres-semasi-standard): (dil, yol) benzersizliği uygulama-alanlari/ önekinde mekân (mahal) ve bina (alan) birlikte.
    foreach v_kol in array array['adres_tr', 'adres_en'] loop
      if btrim(coalesce(p_satir ->> v_kol, '')) <> '' then
        execute format(
          'select (select count(*) from public.uygulama_alani a where a.tenant_id = $1 and a.%1$I = $2 and not ($3 = ''uygulama_alani'' and a.id is not distinct from $4))'
          ' + (select count(*) from public.uygulama_mahal m where m.tenant_id = $1 and m.%1$I = $2 and not ($3 = ''uygulama_mahal'' and m.id is not distinct from $4))', v_kol)
          into v_n using v_t, p_satir ->> v_kol, p_tablo, v_id;
        if v_n > 0 then
          v_h := v_h || ('adres çakışması (A12, dil ve yol benzersiz): ' || v_kol);
        end if;
      end if;
    end loop;
  end if;

  return v_h;
end
$_$;


ALTER FUNCTION "public"."katalog_satir_dogrula"("p_tablo" "text", "p_satir" "jsonb", "p_eski" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."katalog_silme_engeli"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
  -- TEK istisna: katalog_kategori_sss, paket kaynaklarının kategori başına SİL-YAZ yüklemesi (Katalog kararı; soru-cevapların doğal anahtarı yoktur).
  -- İzin iki işlem-yerel ayara bağlıdır; ikisini de yalnız katalog_isle yazar. Ham SQL oturumu ikisini de taklit edebilir (kaza koruması, kanıt değil).
  if tg_table_name = 'katalog_kategori_sss'
     and current_setting('katalog.silme', true) = 'katalog_kategori_sss'
     and current_setting('katalog.cagiran', true) = any (array['katalog_betigi', 'unopim_paketi']) then
    return old;
  end if;
  raise exception 'katalog: % tablosunda fiziksel silme yok (taslak §0); satırı arşive çekin', tg_table_name using errcode = '42501';
  return null;
end
$$;


ALTER FUNCTION "public"."katalog_silme_engeli"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."katalog_tablo_kurali"("p_tablo" "text") RETURNS "jsonb"
    LANGUAGE "sql" IMMUTABLE
    SET "search_path" TO ''
    AS $$
  -- KTL-148 (durum paket yazıcısı): paket kaynağı (katalog_betigi, unopim_paketi) içerik tablolarında `durum` yazabilir; Y (panel) hakkı DEĞİŞMEZ.
  select jsonb_build_object(
           'anahtar', to_jsonb(coalesce(string_to_array(nullif(k.anahtar, ''), ','), '{}'::text[])),
           'p', to_jsonb(coalesce(string_to_array(nullif(k.p, ''), ','), '{}'::text[])),
           'y', to_jsonb(coalesce(string_to_array(nullif(k.y, ''), ','), '{}'::text[])),
           'kimse', to_jsonb(coalesce(string_to_array(nullif(k.kimse, ''), ','), '{}'::text[])))
    from (values
      ('katalog_kategori', 'kod',
        'ust_id,kademe,kod,baslik,slug_tr,slug_en,ad_tr,ad_en,kisa_ad_tr,kisa_ad_en,ikon,gorsel_yol,aciklama_tr,aciklama_en,kart_kolonlari,kaynak,durum,sira',
        'sira,durum', ''),
      ('katalog_kategori_baglanti', 'kategori_id,ebeveyn_id', 'kategori_id,ebeveyn_id,sira,kaynak,durum', 'durum', ''),
      ('katalog_kategori_aile_baglanti', 'kategori_id,aile_id', 'kategori_id,aile_id,sira,kaynak,durum', 'durum', ''),
      -- SSS: panel YAZAMAZ (Katalog kararı); sıra ve durum paketle gelir. Yükleme biçimi kategori başına SİL-YAZ (katalog_isle).
      ('katalog_kategori_sss', 'kategori_id,sira', 'kategori_id,sira,soru_tr,soru_en,cevap_tr,cevap_en,durum,kaynak', '', ''),
      ('katalog_marka', 'kod', 'kod,ad,slug,logo_yol,foto_yollari,mensei_tr,mensei_en,kurulus_yili,merkez,grup,web_url,kaynak,durum,sira', 'yetkili_distributor,sira,durum', ''),
      ('katalog_ust_aile', 'kod', 'marka_id,kod,ad,slug_tr,slug_en,icerik,kaynak,durum', 'sira,durum', ''),
      ('katalog_aile', 'kod',
        'marka_id,kategori_id,ust_aile_id,kod,seri_kodu,ad_tr,ad_en,kisa_ad_tr,kisa_ad_en,slug_tr,slug_en,aciklama_tr,aciklama_en,kapak_gorsel_yol,seri_kaydi,olcu_cizimi,kaynak,durum,sira,tur_sira',
        'sira,durum', ''),
      ('katalog_model', 'sku',
        'aile_id,sku,model_kodu,ad_tr,ad_en,kisa_aciklama_tr,kisa_aciklama_en,slug_tr,slug_en,teknik,ekstra,kontrol,hiz_profili,hiz_profili_kaynak,isi_egrisi,isi_egrisi_kaynak,kaynak,durum,sira',
        'teklif_modu,kdv_orani,durum', ''),
      ('katalog_model_gorsel', 'model_id,yol', 'model_id,yol,foto_turu,sira,alt_tr,alt_en,kaynak,durum', 'durum', ''),
      ('katalog_model_kademe', 'model_id,kademe_no',
        'model_id,kademe_no,etiket_tr,etiket_en,guc_w,akim_a,devir_dk,debi_m3h,basinc_pa,ses_lp_dba,egri_pq,egri_pw,ses_lw,ses_lp,basinc_turu,kalite,ses_lp_mesafe_m,ses_lp_olcut,kaynak,durum',
        'durum', ''),
      ('katalog_ozellik_grup', 'kod', 'kod,etiket_tr,etiket_en,sira,kaynak,durum', 'durum', ''),
      ('katalog_ozellik', 'anahtar', 'anahtar,etiket_tr,etiket_en,grup,birim,sira,bicim,kaynak,durum', 'durum', ''),
      ('katalog_ozellik_deger', 'ozellik_id,kod', 'ozellik_id,kod,etiket_tr,etiket_en,sira,kaynak,durum', 'durum', ''),
      ('uygulama_kumesi', 'kod', 'kod,anahtar,onay,notu,kaynak,durum', 'durum', ''),
      ('uygulama_alani', 'kod', 'kume_id,kod,sira,ad_tr,ad_en,adres_tr,adres_en,onay,kaynak,durum', 'durum', ''),
      ('uygulama_bolumu', 'alan_id,kod', 'alan_id,kod,sira,ad_tr,ad_en,kural_etiket,kural_tur,ana_sayfa,kaynak,durum', 'durum', ''),
      ('uygulama_bolum_kalemi', 'bolum_id,aile_id', 'bolum_id,aile_id,sira,haric,kosul_tr,kosul_en,kosul_kaynak,kaynak,durum', 'durum', ''),
      ('katalog_aile_uygulama', 'aile_id,alan_id', 'aile_id,alan_id,kaynak,durum', 'durum', ''),
      ('uygulama_mahal', 'kod',
        'kod,tip,ad_tr,ad_en,mekanlar,baslik_tr,baslik_en,alt_tr,alt_en,adres_tr,adres_en,hikaye_gorsel,hikaye_ust_tr,hikaye_ust_en,hikaye_baslik_tr,hikaye_baslik_en,hikaye_metin_tr,hikaye_metin_en,hikaye_tam,kaynak,durum',
        'durum', ''),
      ('uygulama_mahal_parca', 'mahal_id,bolum_id', 'mahal_id,bolum_id,sira,kaynak,durum', 'durum', ''),
      ('icerik_yazi', 'kod',
        'kod,tur,raf,slug_tr,slug_en,baslik_tr,baslik_en,ozet_tr,ozet_en,kart_ozeti_tr,kart_ozeti_en,govde,sss,vurgu,kaynaklar,yayin_tarihi,guncelleme_tarihi,tarih_gizli,okuma_dk,kaynak,durum',
        'durum', ''),
      ('icerik_yazi_aile', 'yazi_id,aile_id', 'yazi_id,aile_id,sira,kaynak,durum', 'durum', ''),
      ('vitrin_ayari', '', '', 'garanti_yil,stok_gosterimi,sirket,yasal_deger,durum,sosyal', 'kaynak,satis_kipi'),
      -- K19 (ALT-301): stok_adedi TÜRETİLMİŞ özettir; panel ve paket yazamaz (kimse). Yazan tek yol Adım B'nin stok_hareket tetiğidir (etiket `stok_hareket`).
      ('katalog_model_stok', 'model_id', '', 'dusuk_stok_esigi,depo_yeri,barkod', 'stok_adedi'),
      ('katalog_fiyat_listesi', 'kod,segment,para_birimi', '', 'kod,segment,para_birimi,gecerli_bas,gecerli_bit,aktif,durum', 'kaynak')
    ) as k(tablo, anahtar, p, y, kimse)
   where k.tablo = p_tablo
$$;


ALTER FUNCTION "public"."katalog_tablo_kurali"("p_tablo" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."katalog_tablo_kurali"("p_tablo" "text", "p_eski" "jsonb") RETURNS "jsonb"
    LANGUAGE "sql" IMMUTABLE
    SET "search_path" TO ''
    AS $$
  -- M1 (ALT-434): satıra bağlı yazıcı kümesi. Yalnız katalog_model'de değişir:
  --   p_eski NULL (yeni satır)        → panel hem p hem y kolonlarını yazar (kaynak='panel' çağıranda zorunlu kılınır);
  --   p_eski.kaynak = 'panel'         → panel p'nin kaynak HARİÇ tamamını ve y'yi yazar (elle eklenen ürün düzenlenir);
  --   diğer (unopim, NULL, ...)       → yalnız y (bugünkü kural).
  select case
           when p_tablo = 'katalog_model' and (p_eski is null or (p_eski ->> 'kaynak') = 'panel') then
             jsonb_set(k.kural, '{y}', to_jsonb(array(
               select distinct x from jsonb_array_elements_text((k.kural -> 'p') || (k.kural -> 'y')) x
                where p_eski is null or x <> 'kaynak')))
           else k.kural
         end
    from (select public.katalog_tablo_kurali(p_tablo) as kural) k
$$;


ALTER FUNCTION "public"."katalog_tablo_kurali"("p_tablo" "text", "p_eski" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."katalog_tablolar"() RETURNS "text"[]
    LANGUAGE "sql" IMMUTABLE
    SET "search_path" TO ''
    AS $$
  select array[
    'katalog_kategori', 'katalog_kategori_baglanti', 'katalog_kategori_aile_baglanti', 'katalog_kategori_sss', 'katalog_marka',
    'katalog_ust_aile', 'katalog_aile', 'katalog_model', 'katalog_model_gorsel', 'katalog_model_kademe',
    'katalog_ozellik_grup', 'katalog_ozellik', 'katalog_ozellik_deger',
    'uygulama_kumesi', 'uygulama_alani', 'uygulama_bolumu', 'uygulama_bolum_kalemi', 'katalog_aile_uygulama', 'uygulama_mahal', 'uygulama_mahal_parca',
    'icerik_yazi', 'icerik_yazi_aile', 'icerik_yasal', 'vitrin_ayari',
    'katalog_model_stok', 'katalog_fiyat_listesi', 'katalog_model_fiyat'
  ]
$$;


ALTER FUNCTION "public"."katalog_tablolar"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."katalog_tazeleme_bosalt"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
declare
  -- Ayarlar. Kaynaklı tek veri: KTL-152 slug yazımı 43 sn sürdü (13 işlem, ~3,5 sn aralık) → 60 sn sessizlik bir toplu yazımı tek dalga yapar;
  -- 10 dk azami bekleme sürekli yazımda açlığı önler. Diğerleri tasarım değeridir (ölçülmedi), gerekçeleri yorumda.
  c_sessizlik   constant interval := interval '60 seconds';
  c_azami       constant interval := interval '10 minutes';
  c_zehir       constant interval := interval '24 hours';        -- zehirli tavan YAŞA bağlı
  c_yanit_bekle constant interval := interval '2 minutes';       -- pg_net zaman aşımı 20 sn + işçi gecikmesi payı; sonra yanıtsız sayılır
  c_geri_temel  constant interval := interval '30 seconds';      -- geçici hata beklemesi: 30 sn · 2^deneme, en çok 30 dk
  c_geri_tavan  constant interval := interval '30 minutes';
  c_parca_bayt  constant integer  := 204800;                     -- 200 KB; ucun gövde sınırı 256 KB (apps/site/lib/tazeleme/govde.ts)
  c_zarf_payi   constant integer  := 1024;                       -- zarf (event_id, anahtarlar) + ayraçlar için pay
  c_parca_olay  constant integer  := 100;                        -- uç tekil etiket bütçesi uygulamaz: gönderen küçük tutar (ucun sınırı 500)
  c_tur_parca   constant integer  := 10;                         -- tur başına en çok parça: ucun eşzamanlı yükü sınırlı kalır
  c_timeout_ms  constant integer  := 20000;

  v_simdi       timestamptz := clock_timestamp();
  v_sir         text;
  v_url         text;

  -- yanıt sınıflama
  v_satir       record;
  v_ilk         boolean := true;
  v_son_istek   bigint;
  v_yanit_var   boolean := false;
  v_kod         integer;
  v_zaman_asimi boolean;
  v_hata        text;
  v_icerik      text;
  v_govde       jsonb;
  v_harita      jsonb;
  v_elem        jsonb;
  v_karar       text;
  v_neden       text;
  v_n           integer;
  v_onay        integer := 0;
  v_gecici      integer := 0;
  v_kalici      integer := 0;
  v_zehirli     integer := 0;
  v_bekle       integer := 0;
  v_sifir       integer := 0;

  -- gönderim
  v_bekleyen    bigint;
  v_en_eski     timestamptz;
  v_en_yeni     timestamptz;
  v_kapi        boolean := false;
  v_ev          jsonb;
  v_bayt        integer;
  v_ids         bigint[] := '{}';
  v_evler       jsonb[]  := '{}';
  v_baytlar     integer[] := '{}';
  v_toplam_say  integer;
  v_bas         integer;
  v_son         integer;
  v_toplam      integer;
  v_olaylar     jsonb;
  v_zarf        jsonb;
  v_zaman_sn    text;
  v_imza        text;
  v_istek_id    bigint;
  v_parca_say   integer := 0;
  v_olay_say    integer := 0;
begin
  -- 0) Ortam: pg_net yoksa (CI postgres:16, çıplak kümeler) yapılacak iş yok; uyarı ver, satırlara dokunma.
  if to_regclass('net._http_response') is null
     or not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'net' and p.proname = 'http_post') then
    raise warning '[katalog_tazeleme_bosalt] pg_net yok: kuyruk islenmedi';
    return jsonb_build_object('durum', 'pg_net-yok');
  end if;

  -- 1) Önceki turların yanıtları: uçuştaki satırlar sınıflanır. (Vault yoksa da çalışır: yalnız yanıt okur.)
  for v_satir in
    select k.id, k.istek_id, k.gonderim_zamani, k.gonderilen_surum, k.ilk_zaman
      from public.katalog_tazeleme_kuyrugu k
     where k.durum = 'gonderildi'
     order by k.istek_id, k.id
       for update skip locked
  loop
    if v_ilk or v_satir.istek_id is distinct from v_son_istek then
      v_ilk := false;
      v_son_istek := v_satir.istek_id;
      v_harita := null;
      v_kod := null; v_zaman_asimi := null; v_hata := null; v_icerik := null;
      select r.status_code, coalesce(r.timed_out, false), r.error_msg, r.content
        into v_kod, v_zaman_asimi, v_hata, v_icerik
        from net._http_response r
       where r.id = v_satir.istek_id;
      v_yanit_var := found;
      if v_yanit_var and v_kod between 200 and 299 and v_icerik is not null and pg_input_is_valid(v_icerik, 'jsonb') then
        v_govde := v_icerik::jsonb;
        if jsonb_typeof(v_govde) = 'object' and jsonb_typeof(v_govde -> 'sonuclar') = 'array' then
          select jsonb_object_agg(e ->> 'ref', e)
            into v_harita
            from jsonb_array_elements(v_govde -> 'sonuclar') as e
           where jsonb_typeof(e) = 'object' and (e ->> 'ref') is not null;
        end if;
      end if;
    end if;

    v_karar := null;
    v_neden := null;
    if not v_yanit_var then
      if v_simdi - v_satir.gonderim_zamani >= c_yanit_bekle then
        v_karar := 'gecici'; v_neden := 'yanit-yok';
      else
        v_karar := 'bekle';
      end if;
    elsif v_zaman_asimi or v_hata is not null or v_kod is null then
      v_karar := 'gecici'; v_neden := 'zaman-asimi';
    elsif v_kod < 200 or v_kod > 299 then
      v_karar := 'gecici'; v_neden := 'http-' || v_kod::text;
    elsif v_harita is null then
      v_karar := 'gecici'; v_neden := 'yanit-bozuk';
    else
      v_elem := v_harita -> (v_satir.id::text);
      if v_elem is null then
        v_karar := 'gecici'; v_neden := 'yanitta-yok';
      else
        case v_elem ->> 'sonuc'
          when 'tazelendi' then
            -- etiket_sayisi 0: hiçbir etiket tazelenmedi (revalidated:false eşdeğeri); başarı SAYILMAZ.
            if jsonb_typeof(v_elem -> 'etiket_sayisi') = 'number' and (v_elem -> 'etiket_sayisi')::numeric > 0 then
              v_karar := 'ack';
            else
              v_karar := 'gecici'; v_neden := 'etiket-yok';
            end if;
          when 'ilgisiz' then
            v_karar := 'ack';
          when 'eslesme-yok' then
            v_karar := 'gecici'; v_neden := 'eslesme-yok';
          when 'kayit-yok' then
            v_karar := 'kalici'; v_neden := 'kayit-yok';
          when 'kiraci-yok' then
            v_karar := 'kalici'; v_neden := 'kiraci-yok';
          else
            v_karar := 'gecici'; v_neden := 'bilinmeyen-sonuc';
        end case;
      end if;
    end if;

    if v_karar = 'ack' then
      -- Onay: yalnız GÖNDERİLEN sürüm hâlâ güncelse sil. Uçuşta yeni yazma geldiyse satır 'bekliyor' + surum+1 olmuştur; silinmez.
      delete from public.katalog_tazeleme_kuyrugu k
       where k.id = v_satir.id and k.durum = 'gonderildi' and k.surum = v_satir.gonderilen_surum;
      get diagnostics v_n = row_count;
      v_onay := v_onay + v_n;
    elsif v_karar = 'gecici' then
      if v_simdi - v_satir.ilk_zaman >= c_zehir then
        update public.katalog_tazeleme_kuyrugu k
           set durum = 'kalici_hata', deneme = k.deneme + 1, sonraki_deneme_zamani = null, son_hata = 'zehirli-yas:' || v_neden
         where k.id = v_satir.id and k.durum = 'gonderildi' and k.surum = v_satir.gonderilen_surum;
        get diagnostics v_n = row_count;
        v_zehirli := v_zehirli + v_n;
      else
        update public.katalog_tazeleme_kuyrugu k
           set durum = 'gecici_hata', deneme = k.deneme + 1,
               sonraki_deneme_zamani = v_simdi + least(c_geri_temel * power(2, least(k.deneme, 6)), c_geri_tavan),
               son_hata = v_neden
         where k.id = v_satir.id and k.durum = 'gonderildi' and k.surum = v_satir.gonderilen_surum;
        get diagnostics v_n = row_count;
        v_gecici := v_gecici + v_n;
      end if;
    elsif v_karar = 'kalici' then
      update public.katalog_tazeleme_kuyrugu k
         set durum = 'kalici_hata', deneme = k.deneme + 1, sonraki_deneme_zamani = null, son_hata = v_neden
       where k.id = v_satir.id and k.durum = 'gonderildi' and k.surum = v_satir.gonderilen_surum;
      get diagnostics v_n = row_count;
      v_kalici := v_kalici + v_n;
    else
      v_bekle := v_bekle + 1;
    end if;
  end loop;

  -- 2) Net sıfır satırlar (hiç gönderilmeden eklenip silinmiş): gönderilecek bir şey yok.
  delete from public.katalog_tazeleme_kuyrugu k
   where k.id in (
     select q.id from public.katalog_tazeleme_kuyrugu q
      where q.eski_kayit is null and q.yeni_kayit is null and q.durum in ('bekliyor', 'gecici_hata')
        for update skip locked
   );
  get diagnostics v_sifir = row_count;

  -- 3) Vault: sır ya da adres yoksa satırlar ZEHİRLENMEZ ve deneme sayılmaz (yalnız uyarı).
  if to_regclass('vault.decrypted_secrets') is null then
    raise warning '[katalog_tazeleme_bosalt] vault yok: gonderim yapilmadi';
    return jsonb_build_object('durum', 'vault-yok', 'onaylanan', v_onay, 'gecici', v_gecici, 'kalici', v_kalici, 'zehirli', v_zehirli,
                              'bekleyen_yanit', v_bekle, 'net_sifir', v_sifir);
  end if;
  select ds.decrypted_secret into v_sir from vault.decrypted_secrets ds where ds.name = 'supabase_webhook_secret' limit 1;
  select ds.decrypted_secret into v_url from vault.decrypted_secrets ds where ds.name = 'yeni_site_webhook_url' limit 1;
  if v_sir is null or v_sir = '' or v_url is null or v_url !~ '^https://' then
    raise warning '[katalog_tazeleme_bosalt] Vault sirri supabase_webhook_secret ya da adresi yeni_site_webhook_url YOK/gecersiz: gonderim yapilmadi, satirlar bekliyor';
    return jsonb_build_object('durum', 'sir-ya-da-url-yok', 'onaylanan', v_onay, 'gecici', v_gecici, 'kalici', v_kalici, 'zehirli', v_zehirli,
                              'bekleyen_yanit', v_bekle, 'net_sifir', v_sifir);
  end if;

  -- 4) Kapı: kuyruk geneli 60 sn sessiz kaldı mı ya da en eski bekleyen 10 dk'yı aştı mı? (Yalnız 'bekliyor' satırları kapıya tabidir;
  --    'gecici_hata' satırlar kendi bekleme süresiyle gelir.)
  select count(*), min(k.ilk_zaman), max(k.son_zaman)
    into v_bekleyen, v_en_eski, v_en_yeni
    from public.katalog_tazeleme_kuyrugu k
   where k.durum = 'bekliyor';
  v_kapi := v_bekleyen > 0 and (v_simdi - v_en_yeni >= c_sessizlik or v_simdi - v_en_eski >= c_azami);

  -- 5) Gönderilecek satırlar (kilitli, atlayarak) ve olay görüntüleri.
  for v_satir in
    select k.id, k.surum, k.tablo, k.eski_kayit, k.yeni_kayit
      from public.katalog_tazeleme_kuyrugu k
     where ((v_kapi and k.durum = 'bekliyor') or (k.durum = 'gecici_hata' and k.sonraki_deneme_zamani <= v_simdi))
       and not (k.eski_kayit is null and k.yeni_kayit is null)
     order by k.id
     limit (c_tur_parca * c_parca_olay)
       for update skip locked
  loop
    v_ev := jsonb_build_object(
      'ref', v_satir.id::text,
      'surum', v_satir.surum,
      'type', case when v_satir.eski_kayit is null then 'INSERT' when v_satir.yeni_kayit is null then 'DELETE' else 'UPDATE' end,
      'table', v_satir.tablo,
      'schema', 'public',
      'record', v_satir.yeni_kayit,
      'old_record', v_satir.eski_kayit
    );
    v_bayt := octet_length(v_ev::text);
    if v_bayt + 2 + c_zarf_payi > c_parca_bayt and v_satir.eski_kayit is not null and v_satir.yeni_kayit is not null then
      -- UPDATE iki tam görüntü taşır. Sığmıyorsa eski görüntü düşürülür: uç old_record'suz UPDATE'te yalnız yeni adresi tazeler ve
      -- bunu yanıtta görünür tutar (eskiDegerYok). Kesin kayıp yerine güvenli düşüş (denetim O-3).
      v_ev := jsonb_set(v_ev, '{old_record}', 'null'::jsonb);
      v_bayt := octet_length(v_ev::text);
    end if;
    if v_bayt + 2 + c_zarf_payi > c_parca_bayt then
      -- Tek başına bir parçaya sığmayan olay hiçbir denemede gönderilemez: KALICI ve görünür.
      update public.katalog_tazeleme_kuyrugu k
         set durum = 'kalici_hata', deneme = k.deneme + 1, sonraki_deneme_zamani = null, son_hata = 'olay-cok-buyuk'
       where k.id = v_satir.id;
      v_kalici := v_kalici + 1;
      continue;
    end if;
    v_ids := array_append(v_ids, v_satir.id);
    v_evler := array_append(v_evler, v_ev);
    v_baytlar := array_append(v_baytlar, v_bayt);
  end loop;

  -- 6) Parçalara böl (≤ c_parca_bayt VE ≤ c_parca_olay) ve her parçayı AYRI imza, event_id ve zaman damgasıyla gönder.
  v_toplam_say := coalesce(cardinality(v_ids), 0);
  v_bas := 1;
  while v_bas <= v_toplam_say and v_parca_say < c_tur_parca loop
    v_son := v_bas;
    v_toplam := v_baytlar[v_bas] + 2;
    while v_son < v_toplam_say
          and (v_son - v_bas + 1) < c_parca_olay
          and v_toplam + v_baytlar[v_son + 1] + 2 + c_zarf_payi <= c_parca_bayt loop
      v_son := v_son + 1;
      v_toplam := v_toplam + v_baytlar[v_son] + 2;
    end loop;

    select jsonb_agg(t.e order by t.ord) into v_olaylar from unnest(v_evler[v_bas:v_son]) with ordinality as t(e, ord);
    v_zarf := jsonb_build_object('event_id', gen_random_uuid(), 'type', 'BATCH', 'events', v_olaylar);
    v_zaman_sn := floor(extract(epoch from clock_timestamp()))::bigint::text;
    -- Mesaj `<zaman>.<ham gövde>`; ham gövde pg_net'in ağa yazdığı metinle aynıdır (payload::text; handle_supabase_webhook ile aynı kalıp).
    v_imza := encode(extensions.hmac(v_zaman_sn || '.' || v_zarf::text, v_sir, 'sha256'), 'hex');

    v_istek_id := net.http_post(
      url := v_url,
      body := v_zarf,
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-webhook-timestamp', v_zaman_sn,
        'x-webhook-signature', v_imza
      ),
      timeout_milliseconds := c_timeout_ms
    );

    update public.katalog_tazeleme_kuyrugu k
       set durum = 'gonderildi', istek_id = v_istek_id, gonderim_zamani = clock_timestamp(), gonderilen_surum = k.surum, son_hata = null
     where k.id in (select u.i from unnest(v_ids[v_bas:v_son]) as u(i));

    v_parca_say := v_parca_say + 1;
    v_olay_say := v_olay_say + (v_son - v_bas + 1);
    v_bas := v_son + 1;
  end loop;

  return jsonb_build_object('durum', 'tamam', 'kapi', v_kapi, 'onaylanan', v_onay, 'gecici', v_gecici, 'kalici', v_kalici, 'zehirli', v_zehirli,
                            'bekleyen_yanit', v_bekle, 'net_sifir', v_sifir, 'gonderilen_parca', v_parca_say, 'gonderilen_olay', v_olay_say);
end;
$$;


ALTER FUNCTION "public"."katalog_tazeleme_bosalt"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."katalog_tazeleme_bosalt"() IS 'ALT-313: pg_cron her dakika çağırır. Önce uçuştaki istek yanıtlarını sınıflar (surum onaylı silme), sonra sessizlik kapısı açıksa bekleyen satırları ≤200 KB ve ≤100 olaylı parçalarla Vault sırrıyla imzalı BATCH olarak yeni siteye yollar.';



CREATE OR REPLACE FUNCTION "public"."katalog_tazeleme_durum"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
declare
  v_sir   boolean := false;
  v_url   boolean := false;
  v_cron  boolean := false;
  v_net   boolean;
  v_say   jsonb;
  v_hata  jsonb;
  v_yas   bigint;
begin
  v_net := to_regclass('net._http_response') is not null;
  if to_regclass('vault.secrets') is not null then
    select exists (select 1 from vault.secrets s where s.name = 'supabase_webhook_secret'),
           exists (select 1 from vault.secrets s where s.name = 'yeni_site_webhook_url')
      into v_sir, v_url;
  end if;
  if to_regclass('cron.job') is not null then
    select exists (select 1 from cron.job j where j.jobname = 'katalog-tazeleme-bosalt') into v_cron;
  end if;

  select jsonb_build_object(
           'satir_sayisi', count(*),
           'bekliyor', count(*) filter (where k.durum = 'bekliyor'),
           'gonderildi', count(*) filter (where k.durum = 'gonderildi'),
           'gecici_hata', count(*) filter (where k.durum = 'gecici_hata'),
           'kalici_hata', count(*) filter (where k.durum = 'kalici_hata')
         ),
         floor(coalesce(extract(epoch from clock_timestamp() - min(k.ilk_zaman) filter (where k.durum <> 'kalici_hata')), 0))::bigint
    into v_say, v_yas
    from public.katalog_tazeleme_kuyrugu k;

  select coalesce(jsonb_object_agg(h.son_hata, h.n), '{}'::jsonb)
    into v_hata
    from (select k.son_hata, count(*) as n from public.katalog_tazeleme_kuyrugu k where k.son_hata is not null group by k.son_hata) h;

  return jsonb_build_object(
    'zaman', clock_timestamp(),
    'sayilar', v_say,
    'en_eski_aktif_yas_sn', v_yas,
    'hata_dagilimi', v_hata,
    'pg_net_var', v_net,
    'vault_sir_var', v_sir,
    'vault_url_var', v_url,
    'cron_isi_var', v_cron
  );
end;
$$;


ALTER FUNCTION "public"."katalog_tazeleme_durum"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."katalog_tazeleme_durum"() IS 'ALT-313: salt okuma. Kuyruk durum sayıları, en eski aktif satır yaşı (sn), hata dağılımı ve ortam (pg_net, Vault adları, cron işi) varlığı. Nöbetçi/alarm girdisi.';



CREATE OR REPLACE FUNCTION "public"."katalog_tazeleme_kuyrukla"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
declare
  v_eski jsonb;
  v_yeni jsonb;
  v_ref  jsonb;
begin
  if tg_op = 'INSERT' then
    v_eski := null;
    v_yeni := to_jsonb(new);
  elsif tg_op = 'DELETE' then
    v_eski := to_jsonb(old);
    v_yeni := null;
  else
    v_eski := to_jsonb(old);
    v_yeni := to_jsonb(new);
  end if;
  v_ref := coalesce(v_yeni, v_eski);

  insert into public.katalog_tazeleme_kuyrugu as k (tenant_id, tablo, kayit_id, eski_kayit, yeni_kayit)
  values (
    -- ALT-357: `site_settings` kiracısızdır; yalnız o tablo için vitrinin tek kiracısı. Başka tabloda tenant_id yoksa NULL → NOT NULL ihlali (fail-closed, eskisi gibi).
    coalesce(
      (v_ref ->> 'tenant_id')::uuid,
      case when tg_table_name = 'site_settings' then 'd3b07384-d113-495f-a558-8c38634e0000'::uuid end
    ),
    tg_table_name::text, (v_ref ->> 'id')::uuid, v_eski, v_yeni)
  on conflict (tenant_id, tablo, kayit_id) do update
    set surum                 = k.surum + 1,
        durum                 = 'bekliyor',
        deneme                = 0,
        son_zaman             = clock_timestamp(),
        sonraki_deneme_zamani = null,
        son_hata              = null,
        -- Bekleyen satırda ilk zaman kalır (10 dk azami kapısı birikmeyi sınırlar). Gönderilmiş ya da hatalı satıra gelen yazım YENİ olaydır:
        -- eski zamanı taşırsa 24 saat zehir tavanı tek bir geçici hatada onu düşürür ve kuyruk geneli kapıyı erken açar (denetim O-1).
        ilk_zaman             = case when k.durum = 'bekliyor' then k.ilk_zaman else clock_timestamp() end,
        yeni_kayit            = excluded.yeni_kayit,
        -- ilk eski görüntü kalır. Tek istisna: gönderilmiş (uçuştaki ya da denenmiş) bir INSERT'ün DELETE'i; o görüntü işlenmiş olabilir,
        -- DELETE olayı onu eski olarak taşımalı (yoksa net sıfır sayılıp atlanır ve silinen satırın sayfası bayat kalırdı).
        eski_kayit            = case
                                  when excluded.yeni_kayit is null and k.eski_kayit is null and k.gonderim_zamani is not null
                                    then k.yeni_kayit
                                  else k.eski_kayit
                                end;
  return null;
end;
$$;


ALTER FUNCTION "public"."katalog_tazeleme_kuyrukla"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."katalog_tazeleme_kuyrukla"() IS 'ALT-313: katalog tablolarının AFTER ROW tetiği; değişimi katalog_tazeleme_kuyrugu''na upsert eder (surum+1). EXCEPTION YOK: hata katalog yazımını geri alır (fail-closed).';



CREATE OR REPLACE FUNCTION "public"."katalog_tazeleme_yeniden_silahlandir"() RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
declare
  v_n integer;
begin
  -- Kalıcı hatalı (zehirli ya da kayit-yok/kiraci-yok) satırlar yeniden bekler; yaş sayacı sıfırlanır ki 24 saatlik tavan hemen yeniden vurmasın.
  update public.katalog_tazeleme_kuyrugu k
     set durum = 'bekliyor', deneme = 0, sonraki_deneme_zamani = null, son_hata = null,
         ilk_zaman = clock_timestamp(), son_zaman = clock_timestamp()
   where k.durum = 'kalici_hata';
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;


ALTER FUNCTION "public"."katalog_tazeleme_yeniden_silahlandir"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."katalog_tazeleme_yeniden_silahlandir"() IS 'ALT-313: kalici_hata satırlarını yeniden bekliyor yapar (OPS komutu: select public.katalog_tazeleme_yeniden_silahlandir();). Dönüş: silahlanan satır sayısı.';



CREATE OR REPLACE FUNCTION "public"."katalog_urun_ekle"("p_tenant_id" "uuid", "p_satir" "jsonb") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_kural jsonb;
  v_izinli text[];
  v_anahtar text;
  v_satir jsonb;
  v_rapor jsonb;
  v_id uuid;
  v_upd timestamptz;
begin
  -- 1) Yetki ve kiracı kapısı HER ŞEYDEN ÖNCE (fail-closed).
  perform public.katalog_yetki_coz(p_tenant_id, 'panel');

  if p_satir is null or jsonb_typeof(p_satir) is distinct from 'object' or p_satir = '{}'::jsonb then
    raise exception 'katalog_urun_ekle: p_satir boş ya da nesne değil' using errcode = '22004';
  end if;
  if octet_length(p_satir::text) > 262144 then
    raise exception 'katalog_urun_ekle: p_satir çok büyük (256 KB tavan)' using errcode = '54000';
  end if;
  if nullif(btrim(coalesce(p_satir ->> 'sku', '')), '') is null then
    raise exception 'katalog_urun_ekle: sku zorunlu' using errcode = '22004';
  end if;

  -- 2) Beyaz liste: yeni satırda panel p ∪ y yazar, kaynak HARİÇ (sabit).
  v_kural := public.katalog_tablo_kurali('katalog_model', null);
  v_izinli := array(select x from jsonb_array_elements_text(v_kural -> 'y') x where x <> 'kaynak');
  for v_anahtar in select jsonb_object_keys(p_satir) loop
    if v_anahtar <> all (v_izinli) then
      raise exception 'katalog_urun_ekle: yazılamayan alan: %', v_anahtar using errcode = '22023';
    end if;
  end loop;

  -- 3) Kiracı kilidi (katalog_isle ve tetikle aynı anahtar), sonra SKU çakışması: katalog_isle var olan SKU'yu güncelleme sayardı.
  perform pg_advisory_xact_lock(hashtextextended('katalog:' || p_tenant_id::text, 0));
  if exists (select 1 from public.katalog_model m where m.tenant_id = p_tenant_id and m.sku = p_satir ->> 'sku') then
    raise exception 'katalog_urun_ekle: sku zaten var: %', p_satir ->> 'sku' using errcode = '23505';
  end if;

  v_satir := p_satir || jsonb_build_object('kaynak', 'panel');
  v_rapor := public.katalog_yukle(p_tenant_id, 'katalog_model', jsonb_build_array(v_satir), 'panel', false);

  select m.id, m.updated_at into v_id, v_upd
    from public.katalog_model m where m.tenant_id = p_tenant_id and m.sku = p_satir ->> 'sku';
  return jsonb_build_object('id', v_id, 'sku', p_satir ->> 'sku', 'updated_at', v_upd::text, 'islem', 'ekle');
end
$$;


ALTER FUNCTION "public"."katalog_urun_ekle"("p_tenant_id" "uuid", "p_satir" "jsonb") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."katalog_urun_ekle"("p_tenant_id" "uuid", "p_satir" "jsonb") IS 'ALT-435 M2: panel ürün ekleme. kaynak sabit panel; sku zorunlu, var olan sku 23505; kaynak/tenant_id/id/created_at/updated_at gönderilemez.';



CREATE OR REPLACE FUNCTION "public"."katalog_urun_guncelle"("p_tenant_id" "uuid", "p_id" "uuid", "p_alanlar" "jsonb", "p_beklenen_guncelleme" "text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $_$
declare
  v_eski public.katalog_model%rowtype;
  v_kural jsonb;
  v_yazilabilir text[];
  v_tum text[];
  v_anahtar text;
  v_beklenen timestamptz;
  v_alanlar jsonb;
  v_teknik jsonb;
  v_rapor jsonb;
  v_islem text;
  v_upd timestamptz;
begin
  -- 1) Yetki ve kiracı kapısı HER ŞEYDEN ÖNCE (fail-closed).
  perform public.katalog_yetki_coz(p_tenant_id, 'panel');

  if p_id is null then
    raise exception 'katalog_urun_guncelle: p_id boş' using errcode = '22004';
  end if;
  if p_alanlar is null or jsonb_typeof(p_alanlar) is distinct from 'object' or p_alanlar = '{}'::jsonb then
    raise exception 'katalog_urun_guncelle: p_alanlar boş ya da nesne değil' using errcode = '22004';
  end if;
  if octet_length(p_alanlar::text) > 262144 then
    raise exception 'katalog_urun_guncelle: p_alanlar çok büyük (256 KB tavan)' using errcode = '54000';
  end if;
  if nullif(btrim(coalesce(p_beklenen_guncelleme, '')), '') is null then
    raise exception 'katalog_urun_guncelle: p_beklenen_guncelleme boş' using errcode = '22004';
  end if;
  -- Yalnız ofsetli ISO biçimi (RPC'nin döndürdüğü ham metin): 'now'/'today'/'infinity' ve ofsetsiz metin (oturum saat dilimine bağlı) reddedilir.
  if p_beklenen_guncelleme !~ '^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}(:?\d{2})?)$' or not pg_input_is_valid(p_beklenen_guncelleme, 'timestamptz') then
    raise exception 'katalog_urun_guncelle: p_beklenen_guncelleme ofsetli ISO zaman damgası olmalı' using errcode = '22023';
  end if;
  v_beklenen := p_beklenen_guncelleme::timestamptz;

  -- 2) Kiracı kilidi: karşılaştırma ve yazım aynı kilit altında (katalog_isle ve tetik aynı anahtarı yeniden alır).
  perform pg_advisory_xact_lock(hashtextextended('katalog:' || p_tenant_id::text, 0));

  select * into v_eski from public.katalog_model m where m.tenant_id = p_tenant_id and m.id = p_id;
  if not found then
    raise exception 'katalog_urun_guncelle: ürün yok' using errcode = 'P0002';
  end if;
  if v_eski.updated_at is distinct from v_beklenen then
    raise exception 'katalog_urun_guncelle: eski sürüm (VH409)' using errcode = 'VH409';
  end if;

  -- 3) Alan listesi: sistem alanları ve bilinmeyen anahtar 22023; satıra göre yazılamayan alan 42501 (kaynak kuralı).
  v_kural := public.katalog_tablo_kurali('katalog_model', to_jsonb(v_eski));
  v_yazilabilir := array(select x from jsonb_array_elements_text(v_kural -> 'y') x);
  v_tum := array(select x from jsonb_array_elements_text(public.katalog_tablo_kurali('katalog_model', null) -> 'y') x);
  for v_anahtar in select jsonb_object_keys(p_alanlar) loop
    if v_anahtar in ('kaynak', 'tenant_id', 'id', 'created_at', 'updated_at') then
      raise exception 'katalog_urun_guncelle: yazılamayan alan: %', v_anahtar using errcode = '22023';
    elsif v_anahtar = 'sku' then
      if p_alanlar ->> 'sku' is distinct from v_eski.sku then
        raise exception 'katalog_urun_guncelle: sku değiştirilemez' using errcode = '22023';
      end if;
    elsif v_anahtar <> all (v_tum) then
      raise exception 'katalog_urun_guncelle: bilinmeyen alan: %', v_anahtar using errcode = '22023';
    elsif v_anahtar <> all (v_yazilabilir) then
      raise exception 'katalog_urun_guncelle: bu ürün için alan yazılamaz (kaynak %): %', coalesce(v_eski.kaynak, 'NULL'), v_anahtar using errcode = '42501';
    end if;
  end loop;

  -- 4) teknik: anahtar bazında birleştir (açık null siler). Diğer jsonb kolonlar bütün değişir.
  v_alanlar := p_alanlar;
  if v_alanlar ? 'teknik' then
    if jsonb_typeof(v_alanlar -> 'teknik') is distinct from 'object' then
      raise exception 'katalog_urun_guncelle: teknik bir nesne olmalı' using errcode = '22023';
    end if;
    v_teknik := (coalesce(v_eski.teknik, '{}'::jsonb)
                   - array(select e.key from jsonb_each(v_alanlar -> 'teknik') e where jsonb_typeof(e.value) = 'null'))
                 || coalesce((select jsonb_object_agg(e.key, e.value) from jsonb_each(v_alanlar -> 'teknik') e where jsonb_typeof(e.value) <> 'null'), '{}'::jsonb);
    v_alanlar := jsonb_set(v_alanlar, '{teknik}', v_teknik);
  end if;

  -- 5) Tek yol: katalog_yukle(...,'panel'). sku anahtarı satırdan gelir; gönderilmeyen alan değişmez.
  v_alanlar := v_alanlar || jsonb_build_object('sku', v_eski.sku);
  v_rapor := public.katalog_yukle(p_tenant_id, 'katalog_model', jsonb_build_array(v_alanlar), 'panel', false);
  v_islem := v_rapor -> 'satirlar' -> 0 ->> 'islem';

  select m.updated_at into v_upd from public.katalog_model m where m.tenant_id = p_tenant_id and m.id = p_id;
  return jsonb_build_object('id', p_id, 'sku', v_eski.sku, 'updated_at', v_upd::text, 'islem', coalesce(v_islem, 'degismez'));
end
$_$;


ALTER FUNCTION "public"."katalog_urun_guncelle"("p_tenant_id" "uuid", "p_id" "uuid", "p_alanlar" "jsonb", "p_beklenen_guncelleme" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."katalog_urun_guncelle"("p_tenant_id" "uuid", "p_id" "uuid", "p_alanlar" "jsonb", "p_beklenen_guncelleme" "text") IS 'ALT-435 M2: panel ürün güncelleme. Gönderilmeyen alan değişmez; teknik anahtar bazında birleşir (açık null siler); ekstra, hiz_profili, hiz_profili_kaynak, isi_egrisi, isi_egrisi_kaynak BÜTÜN değişir: bu alanlar ya hiç gönderilmez ya da okunan tam değerle gönderilir, eksik gövde eski elemanları sessizce siler. İyimser kilit: p_beklenen_guncelleme = okunan updated_at ham metni (VH409).';



CREATE OR REPLACE FUNCTION "public"."katalog_yetki_coz"("p_tenant_id" "uuid", "p_kaynak" "text") RETURNS "text"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  v_rol text := coalesce(auth.role(), '');
  v_ham text;
  v_claims jsonb := '{}'::jsonb;
  v_ct text;
begin
  if p_tenant_id is null then
    raise exception 'katalog: p_tenant_id boş' using errcode = '22004';
  end if;
  if p_kaynak is null or p_kaynak <> all (array['panel', 'katalog_betigi', 'unopim_paketi']) then
    raise exception 'katalog: p_kaynak kapalı listede değil (panel, katalog_betigi, unopim_paketi)' using errcode = '22023';
  end if;

  if p_kaynak = 'panel' then
    -- Panel: oturumlu (authenticated) gerçek yönetici. service_role 'panel' diye çağıramaz: is_admin_user() service_role için TRUE döner.
    if v_rol is distinct from 'authenticated' or auth.uid() is null then
      raise exception 'katalog: panel çağrısı oturumlu yönetici ister' using errcode = '42501';
    end if;
    if not coalesce(public.is_admin_user(), false) then
      raise exception 'katalog: yönetici değil' using errcode = '42501';
    end if;
    -- Kiracı claim'i ZORUNLU: jwt_tenant_id() claim yokken varsayılan kiracıya düşer, yazma kapısında bu kabul edilemez (kural 12).
    v_ham := nullif(current_setting('request.jwt.claims', true), '');
    if v_ham is not null and pg_input_is_valid(v_ham, 'jsonb') then
      v_claims := v_ham::jsonb;
    end if;
    v_ct := v_claims -> 'app_metadata' ->> 'tenant_id';
    if v_ct is null or not pg_input_is_valid(v_ct, 'uuid') or v_ct::uuid is distinct from p_tenant_id then
      raise exception 'katalog: yetkisiz (kiracı)' using errcode = '42501';
    end if;
    -- Veritabanı gerçeği: token'daki rol bayat olabilir (indirgenmiş yönetici). user_profiles rol ve kiracıyı doğrular.
    if not exists (
      select 1 from public.user_profiles up
       where up.id = auth.uid() and up.role in ('admin', 'super_admin') and up.tenant_id = p_tenant_id
    ) then
      raise exception 'katalog: yetkisiz (profil)' using errcode = '42501';
    end if;
  else
    if v_rol is distinct from 'service_role' then
      raise exception 'katalog: % yalnız service_role ile çağrılır', p_kaynak using errcode = '42501';
    end if;
  end if;

  if not exists (select 1 from public.tenants t where t.id = p_tenant_id) then
    raise exception 'katalog: kiracı yok' using errcode = '23503';
  end if;
  return case when p_kaynak = 'panel' then 'y' else 'p' end;
end
$$;


ALTER FUNCTION "public"."katalog_yetki_coz"("p_tenant_id" "uuid", "p_kaynak" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."katalog_yukle"("p_tenant_id" "uuid", "p_tablo" "text", "p_satirlar" "jsonb", "p_kaynak" "text", "p_kuru_kosu" boolean DEFAULT true) RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_sinif text;
  v_yaz boolean;
  v_rapor jsonb;
begin
  v_sinif := public.katalog_yetki_coz(p_tenant_id, p_kaynak);
  v_yaz := not coalesce(p_kuru_kosu, true);   -- NULL = kuru koşu (fail-closed)
  perform set_config('katalog.cagiran', p_kaynak, true);
  v_rapor := public.katalog_isle(p_tenant_id, p_tablo, p_satirlar, v_sinif, v_yaz);
  perform set_config('katalog.cagiran', '', true);
  if v_yaz and not (v_rapor ->> 'ok')::boolean then
    raise exception 'katalog_yukle: % satır reddedildi, hiçbir satır yazılmadı', v_rapor -> 'ozet' ->> 'hata'
      using errcode = '23514',
            detail = (select coalesce(jsonb_agg(x), '[]'::jsonb) from (select x from jsonb_array_elements(v_rapor -> 'satirlar') x
                       where jsonb_array_length(x -> 'hatalar') > 0 limit 50) s)::text;
  end if;
  return v_rapor;
end
$$;


ALTER FUNCTION "public"."katalog_yukle"("p_tenant_id" "uuid", "p_tablo" "text", "p_satirlar" "jsonb", "p_kaynak" "text", "p_kuru_kosu" boolean) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."maliyet_yenile"("p_satirlar" "jsonb") RETURNS integer
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
declare
  v_tavan     constant int := 5000;
  v_gelen     int;
  v_beklenen  int;
  v_say       int;
begin
  if not public.is_admin_claim() then
    raise exception 'maliyet_yenile: yalniz yonetici (JWT claim)' using errcode = '42501';
  end if;

  if p_satirlar is null or jsonb_typeof(p_satirlar) <> 'array' then
    raise exception 'maliyet_yenile: p_satirlar bir JSON dizisi olmali' using errcode = '22023';
  end if;

  v_gelen := jsonb_array_length(p_satirlar);
  if v_gelen > v_tavan then
    raise exception 'maliyet_yenile: parti siniri asildi (% > %); yarim yenileme yapilmaz', v_gelen, v_tavan
      using errcode = '54000';
  end if;

  -- Girdi doğrulaması yazımdan ÖNCE: tek bozuk eleman TÜM partiyi reddeder. NaN/Infinity açıkça elenir
  -- (`NaN >= 0` PostgreSQL'de DOĞRUDUR; kıyas tek başına yetmez — B2).
  if exists (
    select 1
      from jsonb_to_recordset(p_satirlar)
             as s(id uuid, cost_in_base numeric, purchase_rate_to_base numeric, purchase_price numeric, purchase_currency text)
     where s.id is null
        or s.cost_in_base is null or s.cost_in_base < 0
        or s.cost_in_base = 'NaN'::numeric or s.cost_in_base = 'Infinity'::numeric
        or s.purchase_rate_to_base is null or s.purchase_rate_to_base <= 0
        or s.purchase_rate_to_base = 'NaN'::numeric or s.purchase_rate_to_base = 'Infinity'::numeric
        or s.purchase_price is null or s.purchase_currency is null
  ) then
    raise exception 'maliyet_yenile: eksik/gecersiz eleman (id, cost_in_base>=0, purchase_rate_to_base>0, purchase_price, purchase_currency zorunlu; NaN/Infinity yasak)'
      using errcode = '22023';
  end if;

  -- Aynı id iki kez: hangisinin kazanacağı belirsiz olurdu (B6) → tüm parti reddedilir.
  if (select count(distinct s.id)
        from jsonb_to_recordset(p_satirlar) as s(id uuid)) <> v_gelen then
    raise exception 'maliyet_yenile: ayni urun id birden fazla kez gonderildi (tum parti reddedildi)'
      using errcode = '22023';
  end if;

  -- Bu tenant'ta görünmeyen id: tüm parti reddedilir (RLS sessizce atlamasın → yarım yenileme olmaz).
  if exists (
    select 1
      from jsonb_to_recordset(p_satirlar) as s(id uuid)
     where not exists (
       select 1 from public.products p where p.id = s.id and p.tenant_id = public.jwt_tenant_id()
     )
  ) then
    raise exception 'maliyet_yenile: tenant disi ya da olmayan urun id (tum parti reddedildi)'
      using errcode = '22023';
  end if;

  -- Eşzamanlılık (B8): hedef satırlar ÖNCE kilitlenir (id sırasıyla, kilit sırası kaynaklı kilitlenme olmasın). Eski gövde
  -- `p.purchase_price = s.purchase_price` kıyasını hedef satırda yapıyordu (READ COMMITTED'de eşzamanlı güncellemeden sonra
  -- yeniden değerlendirilir); kıyas artık product_costs üzerinde olduğundan bayat okuma olmasın diye kilit şart.
  -- FOR UPDATE yalnız id/tenant_id SELECT ve UPDATE yetkisi ister (ikisi de verili).
  perform 1
    from public.products p
   where p.id in (select s.id from jsonb_to_recordset(p_satirlar) as s(id uuid))
     and p.tenant_id = public.jwt_tenant_id()
   order by p.id
     for update;

  -- Beklenen: şu an gerçekten DEĞİŞECEK satır sayısı (gelen değer sütun duyarlığına yuvarlanmış hâliyle).
  -- ALT-123: mevcut değerler products'tan DEĞİL product_costs'tan okunur (kolon yetkisi kilidi).
  select count(*) into v_beklenen
    from jsonb_to_recordset(p_satirlar)
           as s(id uuid, cost_in_base numeric, purchase_rate_to_base numeric, purchase_price numeric, purchase_currency text)
    join public.product_costs pc on pc.product_id = s.id and pc.tenant_id = public.jwt_tenant_id()
   where pc.cost_in_base is distinct from round(s.cost_in_base, 4)
      or pc.purchase_rate_to_base is distinct from round(s.purchase_rate_to_base, 6);

  update public.products p
     set cost_in_base = round(s.cost_in_base, 4),
         purchase_rate_to_base = round(s.purchase_rate_to_base, 6)
    from jsonb_to_recordset(p_satirlar)
           as s(id uuid, cost_in_base numeric, purchase_rate_to_base numeric, purchase_price numeric, purchase_currency text),
         public.product_costs pc
   where p.id = s.id
     and p.tenant_id = public.jwt_tenant_id()
     and pc.product_id = p.id
     and pc.tenant_id = p.tenant_id
     and pc.purchase_price = s.purchase_price
     and pc.purchase_currency::text = s.purchase_currency
     and (pc.cost_in_base is distinct from round(s.cost_in_base, 4)
          or pc.purchase_rate_to_base is distinct from round(s.purchase_rate_to_base, 6));
  get diagnostics v_say = row_count;

  -- Beklenenden az satır yazıldıysa YARIM yenileme olurdu: (a) INVOKER olduğu için `products` UPDATE politikası
  -- da uygulanır ve JWT'de admin olup profil rolü düşmüş biri sessizce 0 satıra inerdi (B1), (b) okuma ile yazma
  -- arasında bir ürünün alış fiyatı değişti (B8). İkisinde de TÜM parti geri alınır; istemci "yeniden deneyin" der.
  if v_say <> v_beklenen then
    raise exception 'maliyet_yenile: % satirdan % tanesi yazilabildi (yetki degisti ya da okumadan sonra urun fiyati degisti); tum parti geri alindi',
      v_beklenen, v_say using errcode = '40001';
  end if;

  return v_say;
end;
$$;


ALTER FUNCTION "public"."maliyet_yenile"("p_satirlar" "jsonb") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."maliyet_yenile"("p_satirlar" "jsonb") IS 'REC-412 Faz 0.5b: maliyet yenilemesi (cost_in_base + purchase_rate_to_base) TEK UPDATE ifadesiyle. Yonetici kapili (is_admin_claim, JWT app_metadata), SECURITY INVOKER, tenant filtreli, en fazla 5000 satir; tek bozuk eleman tum partiyi reddeder. Gunluk: denetim_izi_maliyet_ozet (parti basina tek ozet satiri).';



CREATE OR REPLACE FUNCTION "public"."misafir_kargo_kurus_ayir"("p_brut_kurus" bigint, "p_kdv_orani" numeric) RETURNS "jsonb"
    LANGUAGE "plpgsql" IMMUTABLE
    SET "search_path" TO ''
    AS $$
declare
  v_aday   bigint;
  v_net    bigint;
  v_kdv    bigint;
  v_sapma  integer;
  v_tam    boolean := false;
begin
  if p_brut_kurus is null or p_brut_kurus < 0 then
    raise exception 'misafir_kargo_kurus_ayir: brut kurus >= 0 olmali (verilen: %)', p_brut_kurus using errcode = '22023';
  end if;
  if p_kdv_orani is null or p_kdv_orani < 0 or p_kdv_orani > 100 then
    raise exception 'misafir_kargo_kurus_ayir: kdv orani 0..100 olmali (verilen: %)', p_kdv_orani using errcode = '22023';
  end if;
  v_aday := round(p_brut_kurus / (1 + p_kdv_orani / 100))::bigint;
  v_net := v_aday;
  v_kdv := p_brut_kurus - v_net;
  -- ±2 kuruş araması: önce 0, sonra -1, +1, -2, +2. Aranan: net + round(net * oran / 100) = brüt (KDV, netten yuvarlanarak da tutsun).
  foreach v_sapma in array array[0, -1, 1, -2, 2] loop
    if v_aday + v_sapma between 0 and p_brut_kurus
       and (v_aday + v_sapma) + round((v_aday + v_sapma) * p_kdv_orani / 100)::bigint = p_brut_kurus then
      v_net := v_aday + v_sapma;
      v_kdv := p_brut_kurus - v_net;
      v_tam := true;
      exit;
    end if;
  end loop;
  -- Tam eşleşme yoksa (bazı brütler hiçbir netin yuvarlanmış KDV'siyle üretilemez) net = yuvarlanmış aday, KDV = kalan: net + KDV YİNE tam brüttür.
  return jsonb_build_object('net_kurus', v_net, 'kdv_kurus', v_kdv, 'tam_eslesme', v_tam);
end;
$$;


ALTER FUNCTION "public"."misafir_kargo_kurus_ayir"("p_brut_kurus" bigint, "p_kdv_orani" numeric) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."misafir_kargo_kurus_ayir"("p_brut_kurus" bigint, "p_kdv_orani" numeric) IS 'Kargo ücreti KDV DAHİLDİR: brüt kuruş -> {net_kurus, kdv_kurus, tam_eslesme}. net = round(brüt/(1+oran/100)), ±2 kuruş aranır ki net + round(net*oran/100) = brüt olsun; bulunamazsa KDV = brüt − net. net + kdv HER ZAMAN brüttür. STS-86.';



CREATE OR REPLACE FUNCTION "public"."misafir_kurus"("p_tutar" numeric) RETURNS bigint
    LANGUAGE "sql" IMMUTABLE
    SET "search_path" TO ''
    AS $$
  select round(p_tutar * 100)::bigint;
$$;


ALTER FUNCTION "public"."misafir_kurus"("p_tutar" numeric) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."misafir_kurus"("p_tutar" numeric) IS 'Tek kuruş yuvarlama kuralı: round(tutar * 100) (numeric, yarım yukarı), bigint. net ve brüt AYRI yuvarlanır. STS-86.';



CREATE OR REPLACE FUNCTION "public"."misafir_sepet_temizle"("p_parti" integer DEFAULT 1000, "p_azami_parti" integer DEFAULT 20) RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_n      integer;
  v_silinen integer := 0;
  v_parti  integer := 0;
  v_kalan  integer;
begin
  if p_parti is null or p_parti not between 1 and 5000 then
    raise exception 'misafir_sepet_temizle: p_parti 1..5000 olmali (verilen: %)', p_parti using errcode = '22023';
  end if;
  if p_azami_parti is null or p_azami_parti not between 1 and 100 then
    raise exception 'misafir_sepet_temizle: p_azami_parti 1..100 olmali (verilen: %)', p_azami_parti using errcode = '22023';
  end if;
  loop
    exit when v_parti >= p_azami_parti;
    -- O4: hazir ve iptal kayıtlar süresi 24 saatten önce dolmuşsa silinir (iptal sepet bir siparişe bağlanmaz, birikmesin); kullanildi kayıtlar SİLİNMEZ (siparişin kaynağıdır)
    delete from public.misafir_sepet
     where id = any (array(
       select s.id from public.misafir_sepet s
        where s.durum in ('hazir', 'iptal') and s.son_kullanma < now() - interval '24 hours'
          and not exists (select 1 from public.venthub_orders o where o.misafir_sepet_id = s.id)   -- B8: siparişe bağlı sepet silinmez (FK RESTRICT 23503 günlük işi düşürürdü)
        order by s.son_kullanma
        limit p_parti
          for update skip locked
     ));
    get diagnostics v_n = row_count;
    exit when v_n = 0;
    v_silinen := v_silinen + v_n;
    v_parti := v_parti + 1;
  end loop;
  select count(*) into v_kalan from public.misafir_sepet s where s.durum in ('hazir', 'iptal') and s.son_kullanma < now() - interval '24 hours'
     and not exists (select 1 from public.venthub_orders o where o.misafir_sepet_id = s.id);
  return jsonb_build_object('silinen', v_silinen, 'kalan', v_kalan, 'parti_sayisi', v_parti);
end;
$$;


ALTER FUNCTION "public"."misafir_sepet_temizle"("p_parti" integer, "p_azami_parti" integer) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."misafir_sepet_temizle"("p_parti" integer, "p_azami_parti" integer) IS 'hazir ve iptal durumundaki, süresi 24 saatten önce dolmuş misafir_sepet kayıtlarını parti parti siler (kullanildi silinmez). Döner {silinen, kalan, parti_sayisi}. Yalnız service_role ve pg_cron. STS-86.';



CREATE OR REPLACE FUNCTION "public"."misafir_siparis_anonimlestir"("p_tenant_id" "uuid", "p_siparis_id" "uuid" DEFAULT NULL::"uuid", "p_eposta" "text" DEFAULT NULL::"text", "p_silme_talebi" boolean DEFAULT false, "p_saklama_yil" integer DEFAULT 10, "p_dry_run" boolean DEFAULT true, "p_yapan" "text" DEFAULT NULL::"text", "p_talep_id" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_eposta   text := nullif(lower(btrim(coalesce(p_eposta, ''))), '');
  v_yapan    text := nullif(btrim(coalesce(p_yapan, '')), '');
  v_talep    text := nullif(btrim(coalesce(p_talep_id, '')), '');
  v_kesim    timestamptz;
  v_eslesen  integer;
  v_dolan    integer;
  v_yapilan  bigint := 0;
begin
  if p_tenant_id is null then
    raise exception 'misafir_siparis_anonimlestir: p_tenant_id zorunlu' using errcode = '22023';
  end if;
  -- O1: yazma YALNIZ p_dry_run = false iken; NULL belirsizdir ve reddedilir (eski kalıp `is not true` NULL'da YAZARDI)
  if p_dry_run is null then
    raise exception 'misafir_siparis_anonimlestir: p_dry_run NULL olamaz (true ya da false verin)' using errcode = '22023';
  end if;
  if (p_siparis_id is null) = (v_eposta is null) then
    raise exception 'misafir_siparis_anonimlestir: p_siparis_id ya da p_eposta (tam biri) verilmeli' using errcode = '22023';
  end if;
  if p_saklama_yil is null or p_saklama_yil < 3 or p_saklama_yil > 10 then
    raise exception 'misafir_siparis_anonimlestir: p_saklama_yil 3..10 olmali (3 yil ispat alt siniri; verilen: %)', p_saklama_yil using errcode = '22023';
  end if;
  if p_saklama_yil <> 10 and p_silme_talebi is not true then
    raise exception 'misafir_siparis_anonimlestir: sure 10 yildan kisaltilamaz (silme talebi yok)' using errcode = '22023';
  end if;
  -- D6: süre kısaltan silme talebi İZLENEBİLİR olmalı: kimin (p_yapan) ve hangi talep (p_talep_id) adına; ikisi de zorunlu, denetim satırına yazılır.
  -- p_yapan yönetici kimliğidir (kişisel veri/e-posta DEĞİL; kullanıcı kimliği ya da kullanıcı adı).
  if p_saklama_yil < 10 and (v_yapan is null or v_talep is null) then
    raise exception 'misafir_siparis_anonimlestir: sure kisaltan silme talebinde p_yapan ve p_talep_id zorunlu' using errcode = '22023';
  end if;
  v_kesim := now() - make_interval(years => p_saklama_yil);

  select count(*), count(*) filter (where o.created_at < v_kesim)
    into v_eslesen, v_dolan
    from public.venthub_orders o
   where o.tenant_id = p_tenant_id and o.misafir and o.user_id is null and o.anonimlestirildi_at is null
     and ((p_siparis_id is not null and o.id = p_siparis_id) or (v_eposta is not null and lower(btrim(o.customer_email)) = v_eposta));

  if p_dry_run is false then
    -- Tek ifade: sipariş UPDATE'i + (O4) eşlik eden kayıtlar aynı kimliklerle kimliksizleşir
    with a as (
      update public.venthub_orders o
         set customer_name          = '[ANONİMLEŞTİRİLDİ]',
             customer_email         = null,
             customer_phone         = null,
             shipping_address       = jsonb_build_object('anonim', true),
             billing_address        = jsonb_build_object('anonim', true),
             invoice_info           = jsonb_build_object('anonim', true),
             invoice_profile        = null,
             on_bilgi_kopyasi       = null,
             yasal_onay_kaydi       = null,
             checkout_form_url      = null,
             onceki_odeme_tokenlari = '{}',
             payment_token          = null,
             payment_debug          = public.payment_debug_izin_listesi(o.payment_debug),
             legal_consents         = null,
             anonimlestirildi_at    = now(),
             updated_at             = now()
       where o.tenant_id = p_tenant_id and o.misafir and o.user_id is null and o.anonimlestirildi_at is null
         and o.created_at < v_kesim
         and ((p_siparis_id is not null and o.id = p_siparis_id) or (v_eposta is not null and lower(btrim(o.customer_email)) = v_eposta))
      returning o.id
    ), s as (
      update public.misafir_sepet m set istemci_ozeti = null from a where m.siparis_id = a.id and m.tenant_id = p_tenant_id returning 1
    ), e as (
      update public.order_email_events oe
         set email_to = 'anonim+' || oe.order_id::text || '@kvkk.local', error = null
        from a where oe.order_id = a.id returning 1
    ), h as (
      update public.shipping_email_events se
         set email_to = 'anonim+' || se.order_id::text || '@kvkk.local'
        from a where se.order_id = a.id and se.tenant_id = p_tenant_id returning 1
    ), rn as (
      update public.refund_attempts ra
         set psp_result = public.payment_debug_izin_listesi(jsonb_build_object('raw', ra.psp_result)) -> 'raw',
             reason = case when ra.reason is null then null else 'anonimlestirildi' end
        from a where ra.order_id = a.id and ra.tenant_id = p_tenant_id returning 1
    ), nt as (
      update public.order_notes n set note = 'anonimlestirildi'
        from a where n.order_id = a.id and n.tenant_id = p_tenant_id returning 1
    )
    select count(*) into v_yapilan from a;
    if v_yapilan > 0 then
      insert into public.admin_audit_log (actor, table_name, row_pk, action, after, comment, tenant_id)
      values (null, 'venthub_orders', coalesce(p_siparis_id::text, 'eposta-eslesmesi'), 'anonymize',
              jsonb_build_object('anonimlestirilen', v_yapilan, 'saklanan', v_eslesen - v_dolan, 'saklama_yil', p_saklama_yil, 'silme_talebi', p_silme_talebi is true,
                                 'yapan', v_yapan, 'talep_id', v_talep),
              'STS-86 misafir sipariş anonimleştirme (kişisel veri günlüğe yazılmaz)', p_tenant_id);
    end if;
  end if;

  return jsonb_build_object(
    'dry_run', p_dry_run is not false,
    'eslesen', v_eslesen,
    'saklama_suresi_dolan', v_dolan,
    'saklanan', v_eslesen - v_dolan,
    'anonimlestirilen', v_yapilan,
    'saklama_yil', p_saklama_yil
  );
end;
$$;


ALTER FUNCTION "public"."misafir_siparis_anonimlestir"("p_tenant_id" "uuid", "p_siparis_id" "uuid", "p_eposta" "text", "p_silme_talebi" boolean, "p_saklama_yil" integer, "p_dry_run" boolean, "p_yapan" "text", "p_talep_id" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."misafir_siparis_anonimlestir"("p_tenant_id" "uuid", "p_siparis_id" "uuid", "p_eposta" "text", "p_silme_talebi" boolean, "p_saklama_yil" integer, "p_dry_run" boolean, "p_yapan" "text", "p_talep_id" "text") IS 'Misafir (user_id NULL) siparişlerin kişisel verisini anonimleştirir; yalnız saklama süresi (varsayılan 10 yıl ticari kayıt, alt sınır 3 yıl ispat) dolmuş kayıtlarda; silme talebinde süre 3..10 arasında düşürülebilir (karar MEVZUAT). Kiracı süzgeçli, varsayılan kuru kip, yalnız service_role. STS-86.';



CREATE OR REPLACE FUNCTION "public"."misafir_siparis_olustur"("p_sepet_id" "uuid", "p_tenant_id" "uuid", "p_belirtec_ozeti" "text", "p_user_id" "uuid", "p_musteri_adi" "text", "p_eposta" "text", "p_telefon" "text", "p_teslimat_adresi" "jsonb", "p_fatura_adresi" "jsonb", "p_fatura_bilgisi" "jsonb", "p_fatura_tipi" "text", "p_yasal_onay_kaydi" "jsonb" DEFAULT NULL::"jsonb", "p_on_bilgi_kopyasi" "text" DEFAULT NULL::"text", "p_conversation_id" "text" DEFAULT NULL::"text", "p_dil" "text" DEFAULT 'tr'::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_sepet        public.misafir_sepet%rowtype;
  v_taze         jsonb;
  v_adet         integer;
  v_say          bigint;
  v_benzersiz    bigint;
  v_gecerli      boolean;
  v_ara_net      bigint;
  v_kdv          bigint;
  v_brut_toplam  bigint;
  v_siparis_id   uuid;
  v_siparis_no   text;
  v_kargo_brut   bigint;
  v_dil          text := case when p_dil in ('tr', 'en') then p_dil else 'tr' end;
  v_eposta       text := nullif(btrim(coalesce(p_eposta, '')), '');
  v_yasal        jsonb;
  v_kisit        text;
  v_sku          text;
begin
  -- (0) girdi (çağıran kapısı ACL'dir: yalnız service_role EXECUTE alır)
  if p_sepet_id is null or p_tenant_id is null then
    raise exception 'SEPET_BULUNAMADI' using errcode = 'PT404';
  end if;

  -- (1) sepet satırı kilitlenir; koşullar doğrulanır (durum, süre, kiracı). Kiracı uyuşmazlığı "yok" gibi görünür (varlık sızıntısı yok).
  -- D5: kilit KİRACI süzgeçli (başka kiracının satırı kilitlenmez/okunmaz). D3: belirteç özeti (HMAC hex) sepetle eşleşmeli; eşleşmeyen ya da NULL
  -- özet "sepet yok" gibi görünür (varlık sızıntısı yok); sepet bu durumda kilitlendiği için hazir kalır.
  select * into v_sepet from public.misafir_sepet where id = p_sepet_id and tenant_id = p_tenant_id for update;
  if not found or v_sepet.belirtec_ozeti is distinct from p_belirtec_ozeti then
    raise exception 'SEPET_BULUNAMADI' using errcode = 'PT404';
  end if;
  if v_sepet.durum = 'kullanildi' then
    raise exception 'SEPET_KULLANILDI' using errcode = 'PT409';
  end if;
  if v_sepet.durum = 'iptal' then
    raise exception 'SEPET_IPTAL' using errcode = 'PT409';
  end if;
  if v_sepet.son_kullanma <= now() then
    raise exception 'SEPET_SURESI_DOLDU' using errcode = 'PT409';
  end if;
  if v_sepet.para_birimi <> 'TRY' then
    raise exception 'KALEM_BOZUK' using errcode = 'PT422', detail = 'para birimi TRY degil';
  end if;

  -- müşteri / adres: oturumlu ise user_id, aksi halde misafir (e-posta zorunlu)
  if p_user_id is null and v_eposta is null then
    raise exception 'MUSTERI_EPOSTA_YOK' using errcode = 'PT422';
  end if;
  if p_teslimat_adresi is null or jsonb_typeof(p_teslimat_adresi) <> 'object' then
    raise exception 'ADRES_YOK' using errcode = 'PT422';
  end if;

  -- kalem biçimi
  begin
    select count(*), count(distinct x.katalog_model_id),
           bool_and(x.katalog_model_id is not null and x.sku is not null and x.ad is not null and coalesce(x.adet, 0) >= 1)
      into v_say, v_benzersiz, v_gecerli
      from jsonb_to_recordset(v_sepet.kalemler) as x (katalog_model_id uuid, sku text, model_kodu text, ad text, adet integer,
                                                      birim_brut_kurus bigint, birim_net_kurus bigint, kdv_orani numeric, fiyat_listesi_id uuid);
  exception when invalid_text_representation or numeric_value_out_of_range or invalid_parameter_value or datatype_mismatch then
    raise exception 'KALEM_BOZUK' using errcode = 'PT422';
  end;
  if v_say not between 1 and 50 or v_benzersiz <> v_say or v_gecerli is not true then
    raise exception 'KALEM_BOZUK' using errcode = 'PT422';
  end if;

  -- net ve brüt BİRLİKTE dolu olmalı (aksi FIYAT_YOK); toplamlar sepet satırıyla tutmalı
  if exists (
    select 1 from jsonb_to_recordset(v_sepet.kalemler) as x (birim_brut_kurus bigint, birim_net_kurus bigint, kdv_orani numeric)
     where x.birim_brut_kurus is null or x.birim_net_kurus is null or x.kdv_orani is null
        or x.birim_net_kurus <= 0 or x.birim_brut_kurus <= 0 or x.birim_brut_kurus < x.birim_net_kurus   -- D2: kuruşa yuvarlanınca 0 olan fiyat satılamaz
  ) then
    raise exception 'FIYAT_YOK' using errcode = 'PT422';
  end if;
  select sum(x.birim_net_kurus * x.adet), sum((x.birim_brut_kurus - x.birim_net_kurus) * x.adet), sum(x.birim_brut_kurus * x.adet)
    into v_ara_net, v_kdv, v_brut_toplam
    from jsonb_to_recordset(v_sepet.kalemler) as x (adet integer, birim_brut_kurus bigint, birim_net_kurus bigint);
  if v_ara_net <> v_sepet.ara_toplam_net_kurus
     or v_kdv + v_sepet.kargo_kdv_kurus <> v_sepet.kdv_kurus
     or v_sepet.genel_toplam_kurus <> v_brut_toplam + v_sepet.kargo_kurus + v_sepet.kargo_kdv_kurus then
    raise exception 'SEPET_TUTAR_TUTARSIZ' using errcode = 'PT422';
  end if;
  v_kargo_brut := v_sepet.kargo_kurus + v_sepet.kargo_kdv_kurus;

  -- (2) fiyat yeniden okunur (sepetin KENDİ kiracısıyla; claim'e bağlı değil). Önce NULL/eksik satır, sonra IS DISTINCT FROM.
  select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) into v_taze
    from public.vitrin_fiyat_kiraci(
           v_sepet.tenant_id,
           (select array_agg(x.katalog_model_id) from jsonb_to_recordset(v_sepet.kalemler) as x (katalog_model_id uuid))
         ) t;

  select k.sku into v_sku
    from jsonb_to_recordset(v_sepet.kalemler) as k (katalog_model_id uuid, sku text)
    left join jsonb_to_recordset(v_taze) as t (model_id uuid, net numeric, brut numeric, para_birimi text, kdv_orani numeric, liste_id uuid)
      on t.model_id = k.katalog_model_id
   where t.model_id is null or t.net is null or t.brut is null or t.para_birimi <> 'TRY'
   limit 1;
  if found then
    raise exception 'URUN_SATILAMAZ' using errcode = 'PT422', detail = 'sku=' || v_sku;
  end if;

  -- D2: taze fiyat kuruşa yuvarlanınca 0 ise (örn. net 0.004) satılamaz: FIYAT_YOK (FIYAT_DEGISTI'den ÖNCE)
  select k.sku into v_sku
    from jsonb_to_recordset(v_sepet.kalemler) as k (katalog_model_id uuid, sku text)
    join jsonb_to_recordset(v_taze) as t (model_id uuid, net numeric, brut numeric)
      on t.model_id = k.katalog_model_id
   where public.misafir_kurus(t.net) <= 0 or public.misafir_kurus(t.brut) <= 0
   limit 1;
  if found then
    raise exception 'FIYAT_YOK' using errcode = 'PT422', detail = 'sku=' || v_sku;
  end if;

  select k.sku into v_sku
    from jsonb_to_recordset(v_sepet.kalemler) as k (katalog_model_id uuid, sku text, birim_brut_kurus bigint, birim_net_kurus bigint, kdv_orani numeric)
    join jsonb_to_recordset(v_taze) as t (model_id uuid, net numeric, brut numeric, para_birimi text, kdv_orani numeric, liste_id uuid)
      on t.model_id = k.katalog_model_id
   where public.misafir_kurus(t.net) is distinct from k.birim_net_kurus
      or public.misafir_kurus(t.brut) is distinct from k.birim_brut_kurus
      or t.kdv_orani is distinct from k.kdv_orani
   limit 1;
  if found then
    raise exception 'FIYAT_DEGISTI' using errcode = 'PT409', detail = 'sku=' || v_sku;
  end if;

  -- stok yeniden ölçülür (düşülmez, kilitlenmez; satırı olmayan model = STOK_YETERSIZ)
  select k.sku into v_sku
    from jsonb_to_recordset(v_sepet.kalemler) as k (katalog_model_id uuid, sku text, adet integer)
    left join public.katalog_model_stok s on s.model_id = k.katalog_model_id and s.tenant_id = v_sepet.tenant_id
   where s.model_id is null or s.stok_adedi < k.adet
   limit 1;
  if found then
    raise exception 'STOK_YETERSIZ' using errcode = 'PT409', detail = 'sku=' || v_sku;
  end if;

  -- yasal onay kaydı: sunucu saati DB'den, istemci ts'si atılır; boşsa NULL (zorunluluk kapısı Edge'dedir, P2)
  if p_yasal_onay_kaydi is not null then
    if jsonb_typeof(p_yasal_onay_kaydi) <> 'object' then
      raise exception 'KALEM_BOZUK' using errcode = 'PT422', detail = 'yasal_onay_kaydi nesne olmali';
    end if;
    -- D1: istemci nesnesi TAŞINMAZ; izinli anahtarlardan (onBilgi, mesafeli) yeni nesne kurulur: anahtar başına yalnız accepted (boolean, değilse false)
    -- ve metinSurumu (metin, en çok 64 karakter). İç içe ts/ip/özet/bilinmeyen alanlar ve üst düzey ts düşer; sunucu_zamani DB saatidir.
    v_yasal := jsonb_build_object('sunucu_zamani', now())
      || coalesce((
           select jsonb_object_agg(k.anahtar, jsonb_strip_nulls(jsonb_build_object(
                    'accepted', case when jsonb_typeof(p_yasal_onay_kaydi -> k.anahtar -> 'accepted') = 'boolean' then p_yasal_onay_kaydi -> k.anahtar -> 'accepted' else 'false'::jsonb end,
                    'metinSurumu', case when jsonb_typeof(p_yasal_onay_kaydi -> k.anahtar -> 'metinSurumu') = 'string'
                                        then to_jsonb(left(p_yasal_onay_kaydi -> k.anahtar ->> 'metinSurumu', 64)) else null end)))
             from unnest(array['onBilgi', 'mesafeli']) as k (anahtar)
            where jsonb_typeof(p_yasal_onay_kaydi -> k.anahtar) = 'object'
         ), '{}'::jsonb);
  end if;

  -- (3) sipariş + kalemler
  begin
    insert into public.venthub_orders (
      order_number, user_id, status, total_amount, shipping_method, shipping_address, billing_address, invoice_profile,
      conversation_id, customer_name, customer_email, customer_phone, subtotal_snapshot, invoice_type, invoice_info,
      locale, tenant_id, currency, misafir, misafir_sepet_id, kargo_tutari, on_bilgi_kopyasi, yasal_onay_kaydi
    ) values (
      public.generate_order_number(), p_user_id, 'pending', v_sepet.genel_toplam_kurus / 100.0, v_sepet.teslim_yontemi,
      p_teslimat_adresi, coalesce(p_fatura_adresi, p_teslimat_adresi), null,
      p_conversation_id, nullif(btrim(coalesce(p_musteri_adi, '')), ''), v_eposta, nullif(btrim(coalesce(p_telefon, '')), ''),
      v_brut_toplam / 100.0, p_fatura_tipi, p_fatura_bilgisi,
      v_dil, v_sepet.tenant_id, 'TRY', p_user_id is null, v_sepet.id,
      case when v_kargo_brut > 0 then v_kargo_brut / 100.0 else null end, p_on_bilgi_kopyasi, v_yasal
    ) returning id, order_number into v_siparis_id, v_siparis_no;
  exception when unique_violation then
    get stacked diagnostics v_kisit = constraint_name;
    if v_kisit = 'venthub_orders_misafir_sepet_id_uq' then
      raise exception 'SEPET_KULLANILDI' using errcode = 'PT409';
    end if;
    raise;
  end;

  insert into public.venthub_order_items (
    order_id, tenant_id, product_id, katalog_model_id, product_name, product_sku, product_brand, unit_price, quantity, total_price,
    product_snapshot, price_at_time, product_image_url, unit_price_snapshot, price_list_id_snapshot, product_name_snapshot,
    product_sku_snapshot, tax_rate_snapshot, display_currency, display_rate, rate_effective_date
  )
  select v_siparis_id, v_sepet.tenant_id, null, k.katalog_model_id, k.ad, m.sku, mk.ad,
         k.birim_brut_kurus / 100.0, k.adet, (k.birim_brut_kurus * k.adet) / 100.0,
         jsonb_build_object(
           'sku', m.sku, 'model_kodu', m.model_kodu,
           'ad_tr', m.ad_tr, 'ad_en', m.ad_en,
           'aile', jsonb_build_object('kod', a.kod, 'ad_tr', a.ad_tr, 'ad_en', a.ad_en),
           'marka', jsonb_build_object('kod', mk.kod, 'ad', mk.ad),
           'gorsel_yol', g.yol, 'teknik', m.teknik,
           'liste_id', t.liste_id, 'net_kurus', k.birim_net_kurus, 'brut_kurus', k.birim_brut_kurus,
           'kdv_orani', t.kdv_orani, 'para_birimi', t.para_birimi
         ),
         k.birim_brut_kurus / 100.0, null, k.birim_brut_kurus / 100.0, t.liste_id, k.ad, m.sku, t.kdv_orani, 'TRY', 1, current_date
    from rows from (jsonb_to_recordset(v_sepet.kalemler) as (katalog_model_id uuid, sku text, model_kodu text, ad text, adet integer,
                                                             birim_brut_kurus bigint, birim_net_kurus bigint, kdv_orani numeric,
                                                             fiyat_listesi_id uuid)) with ordinality as k
    join jsonb_to_recordset(v_taze) as t (model_id uuid, net numeric, brut numeric, para_birimi text, kdv_orani numeric, liste_id uuid)
      on t.model_id = k.katalog_model_id
    join public.katalog_model m on m.id = k.katalog_model_id and m.tenant_id = v_sepet.tenant_id
    join public.katalog_aile a on a.id = m.aile_id and a.tenant_id = m.tenant_id
    join public.katalog_marka mk on mk.id = a.marka_id and mk.tenant_id = a.tenant_id
    left join lateral (
      select gg.yol from public.katalog_model_gorsel gg
       where gg.model_id = m.id and gg.tenant_id = m.tenant_id and gg.durum = 'yayinda'   -- D8: taslak görsel anlık görüntüye girmez
       order by gg.sira, gg.id limit 1
    ) g on true
   order by k.ordinality;
  get diagnostics v_adet = row_count;
  if v_adet <> (select jsonb_array_length(v_sepet.kalemler)) then
    raise exception 'KALEM_BOZUK' using errcode = 'PT422', detail = 'kalem yazimi eksik';
  end if;

  -- (4) sepet tüketilir
  update public.misafir_sepet
     set durum = 'kullanildi', siparis_id = v_siparis_id, kullanildi_at = now()
   where id = v_sepet.id;

  return jsonb_build_object(
    'siparis_id', v_siparis_id,
    'siparis_no', v_siparis_no,
    'genel_toplam_kurus', v_sepet.genel_toplam_kurus,
    'kalem_sayisi', v_adet,
    'misafir', p_user_id is null
  );
end;
$$;


ALTER FUNCTION "public"."misafir_siparis_olustur"("p_sepet_id" "uuid", "p_tenant_id" "uuid", "p_belirtec_ozeti" "text", "p_user_id" "uuid", "p_musteri_adi" "text", "p_eposta" "text", "p_telefon" "text", "p_teslimat_adresi" "jsonb", "p_fatura_adresi" "jsonb", "p_fatura_bilgisi" "jsonb", "p_fatura_tipi" "text", "p_yasal_onay_kaydi" "jsonb", "p_on_bilgi_kopyasi" "text", "p_conversation_id" "text", "p_dil" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."misafir_siparis_olustur"("p_sepet_id" "uuid", "p_tenant_id" "uuid", "p_belirtec_ozeti" "text", "p_user_id" "uuid", "p_musteri_adi" "text", "p_eposta" "text", "p_telefon" "text", "p_teslimat_adresi" "jsonb", "p_fatura_adresi" "jsonb", "p_fatura_bilgisi" "jsonb", "p_fatura_tipi" "text", "p_yasal_onay_kaydi" "jsonb", "p_on_bilgi_kopyasi" "text", "p_conversation_id" "text", "p_dil" "text") IS 'Dondurulmuş sepeti siparişe çevirir (STS-86). Sıra: sepeti FOR UPDATE kilitle ve doğrula -> fiyat/stok yeniden ölç -> sipariş+kalem yaz -> sepeti kullanildi yap. HER ret RAISE (işlem geri alınır, sahipsiz sipariş yok). p_yasal_onay_kaydi/p_on_bilgi_kopyasi boşsa NULL (zorunluluk Edge''de). Yalnız service_role.';



CREATE OR REPLACE FUNCTION "public"."normalize_product_threshold_overrides"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
begin
  -- Yeni default ile aynı değere sahip tüm override'ları temizle
  update public.products
     set low_stock_threshold = null,
         low_stock_override = false
   where low_stock_override is true
     and low_stock_threshold is not null
     and low_stock_threshold = new.default_low_stock_threshold;
  return new;
end;
$$;


ALTER FUNCTION "public"."normalize_product_threshold_overrides"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."notify_order_paid"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'extensions', 'vault'
    AS $$
declare
  webhook_url text;
  webhook_secret text;
  req_id bigint;
  v_govde jsonb;
  v_olay text;
  v_zaman text;
  v_imza text;
begin
  -- Vault'tan okunur (SECURITY DEFINER erişimi var). Düz metin sır KOYULMAZ: fonksiyon
  -- gövdesi `pg_proc`'ta okunabilir olduğu için sır oraya yazılamaz (#584 dersi).
  select decrypted_secret into webhook_secret
  from vault.decrypted_secrets
  where name = 'order_paid_webhook_secret'
  limit 1;

  select decrypted_secret into webhook_url
  from vault.decrypted_secrets
  where name = 'order_paid_webhook_url'
  limit 1;

  if webhook_secret is null or webhook_secret = '' or webhook_url is null or webhook_url = '' then
    raise warning '[notify_order_paid] Vault kaydi eksik (order_paid_webhook_secret/url) — bildirim ATLANDI, siparis %s odeme kaydi korundu', new.id;
    return new;
  end if;

  -- Gövde TEK değişkende: imzalanan metin ile gönderilen bayt aynı olmak zorunda.
  v_govde := jsonb_build_object('order_id', new.id, 'tenant_id', new.tenant_id);
  v_olay := gen_random_uuid()::text;
  v_zaman := (extract(epoch from now()) * 1000)::bigint::text;
  -- Mesaj: `<zaman>.<olay>.<gövde>`; Edge webhookImzaMetni ile aynı. Çıktı base64.
  v_imza := encode(
    extensions.hmac(v_zaman || '.' || v_olay || '.' || v_govde::text, webhook_secret, 'sha256'),
    'base64'
  );

  select net.http_post(
    url := webhook_url,
    body := v_govde,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-signature', v_imza,
      'x-timestamp', v_zaman,
      'x-event-id', v_olay
    ),
    timeout_milliseconds := 5000
  ) into req_id;

  return new;
end;
$$;


ALTER FUNCTION "public"."notify_order_paid"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."notify_quote_published"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public', 'pg_temp'
    AS $$
begin
  perform public._quote_published_enqueue(new.id, false);
  return new;
end;
$$;


ALTER FUNCTION "public"."notify_quote_published"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."notify_quote_request_created"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'extensions', 'vault'
    AS $$
declare
  webhook_url text;
  webhook_secret text;
  req_id bigint;
  v_govde jsonb;
  v_olay text;
  v_zaman text;
  v_imza text;
begin
  -- Vault'tan okunur (SECURITY DEFINER erişimi var). Düz metin sır KOYULMAZ:
  -- fonksiyon gövdesi pg_proc'ta okunabilir olduğu için sır oraya yazılamaz (#584 dersi).
  select decrypted_secret into webhook_secret
  from vault.decrypted_secrets
  where name = 'quote_webhook_secret'
  limit 1;

  select decrypted_secret into webhook_url
  from vault.decrypted_secrets
  where name = 'quote_webhook_url'
  limit 1;

  if webhook_secret is null or webhook_secret = '' or webhook_url is null or webhook_url = '' then
    raise warning '[notify_quote_request_created] Vault kaydi eksik (quote_webhook_secret/url) — bildirim ATLANDI, teklif kaydi %s korundu', new.id;
    return new;
  end if;

  v_govde := jsonb_build_object('quote_id', new.id, 'record', to_jsonb(new));
  v_olay := gen_random_uuid()::text;
  v_zaman := (extract(epoch from now()) * 1000)::bigint::text;
  v_imza := encode(
    extensions.hmac(v_zaman || '.' || v_olay || '.' || v_govde::text, webhook_secret, 'sha256'),
    'base64'
  );

  select net.http_post(
    url := webhook_url,
    body := v_govde,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-signature', v_imza,
      'x-timestamp', v_zaman,
      'x-event-id', v_olay
    ),
    timeout_milliseconds := 5000
  ) into req_id;

  return new;
end;
$$;


ALTER FUNCTION "public"."notify_quote_request_created"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."panel_yonetici_kiracisi"() RETURNS "uuid"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select up.tenant_id
    from public.user_profiles up
   where up.id = (select auth.uid())
     and up.role in ('admin', 'super_admin')
$$;


ALTER FUNCTION "public"."panel_yonetici_kiracisi"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."payment_debug_izin_listesi"("p_debug" "jsonb") RETURNS "jsonb"
    LANGUAGE "sql" IMMUTABLE
    SET "search_path" TO ''
    AS $$
  select case
    when p_debug is null or jsonb_typeof(p_debug) <> 'object' then null
    else
      -- B3: tekil izinli alanlarda YALNIZ skaler kabul (nesne/dizi değer düşer)
      coalesce((select jsonb_object_agg(e.key, e.value) from jsonb_each(p_debug) e
                 where e.key in ('paymentStatus', 'mdStatus', 'errorCode', 'paymentId', 'stock_processed', 'stock_processed_at', 'refunded_total')
                   and jsonb_typeof(e.value) not in ('object', 'array')),
               '{}'::jsonb)
      -- B3: iade defterleri (refunds, partial_refunds) DİZİ olmalı; öğe başına YALNIZ amount, at, payment_transaction_id (skaler); öğedeki ip/buyer/e-posta düşer
      || coalesce((select jsonb_object_agg(d.key, coalesce((
                     select jsonb_agg((select coalesce(jsonb_object_agg(k.key, k.value), '{}'::jsonb) from jsonb_each(it.value) k
                                        where k.key in ('amount', 'at', 'payment_transaction_id') and jsonb_typeof(k.value) not in ('object', 'array'))
                                      order by it.ord)
                       from jsonb_array_elements(d.value) with ordinality as it (value, ord)
                      where jsonb_typeof(it.value) = 'object'), '[]'::jsonb))
                    from jsonb_each(p_debug) d
                   where d.key in ('refunds', 'partial_refunds') and jsonb_typeof(d.value) = 'array'), '{}'::jsonb)
      || case when jsonb_typeof(p_debug -> 'raw') = 'object' then
           jsonb_build_object('raw',
             coalesce((select jsonb_object_agg(r.key, r.value) from jsonb_each(p_debug -> 'raw') r
                        where r.key in ('paymentId', 'price', 'paidPrice', 'currency', 'installment') and jsonb_typeof(r.value) not in ('object', 'array')), '{}'::jsonb)
             || case when jsonb_typeof(p_debug -> 'raw' -> 'itemTransactions') = 'array' then
                  jsonb_build_object('itemTransactions',
                    coalesce((select jsonb_agg(
                                (select coalesce(jsonb_object_agg(k.key, k.value), '{}'::jsonb) from jsonb_each(it.value) k
                                  where k.key in ('itemId', 'paymentTransactionId', 'transactionStatus', 'price', 'paidPrice', 'merchantCommissionRate', 'merchantCommissionRateAmount',
                                                  'iyziCommissionRateAmount', 'iyziCommissionFee', 'blockageRate', 'blockageRateAmountMerchant', 'merchantPayoutAmount')
                                    and jsonb_typeof(k.value) not in ('object', 'array'))
                                order by it.ord)
                                from jsonb_array_elements(p_debug -> 'raw' -> 'itemTransactions') with ordinality as it (value, ord)
                               where jsonb_typeof(it.value) = 'object'), '[]'::jsonb))
                else '{}'::jsonb end)
         else '{}'::jsonb end
  end;
$$;


ALTER FUNCTION "public"."payment_debug_izin_listesi"("p_debug" "jsonb") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."payment_debug_izin_listesi"("p_debug" "jsonb") IS 'KVKK: payment_debug jsonb''unu İZİN LİSTESİNE indirir (iade için paymentId, itemTransactions muhasebe alanları, iade defteri kalır; kart/kişi/ham yanıt silinir). Saf; yalnız anonimleştirme işlevleri çağırır. STS-86.';



CREATE OR REPLACE FUNCTION "public"."process_goods_receipt"("p_po_id" "uuid", "p_document_no" "text", "p_lines" "jsonb", "p_note" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog, public'
    AS $$
declare
  v_po record;
  v_line record;
  v_poi record;
  v_receipt_id uuid;
  v_cost numeric;
  v_processed int := 0;
  v_units int := 0;
  v_total_ordered int;
  v_total_received int;
  v_new_status text;
begin
  -- Yetki kapisi: adjust_stock / process_order_stock_restore ile BIREBIR AYNI desen.
  -- user_profiles.role mesru kaynak: trg_enforce_role_change kullanicinin kendi rolunu
  -- degistirmesini engelliyor (olculdu 2026-08-15, T052 migration'indaki gerekce).
  if not (coalesce(auth.role(), '') = 'service_role' or exists (
    select 1 from public.user_profiles up
    where up.id = auth.uid()
      and up.role in ('super_admin', 'admin', 'warehouse', 'moderator')
  )) then
    raise exception 'not authorized';
  end if;

  if p_document_no is null or btrim(p_document_no) = '' then
    return jsonb_build_object('success', false, 'error', 'document_no required', 'processed_count', 0);
  end if;

  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    return jsonb_build_object('success', false, 'error', 'lines must be a non-empty array', 'processed_count', 0);
  end if;

  -- PO'yu kilitle: es zamanli iki kabul ayni kalan-miktari iki kez kullanamasin
  -- (restore RPC'sindeki FOR UPDATE dersi — kilitsiz hesap-idempotensi yarisa aciktir).
  select * into v_po from public.purchase_orders where id = p_po_id for update;
  if not found then
    return jsonb_build_object('success', false, 'error', 'PO not found', 'processed_count', 0);
  end if;

  -- Tenant kapisi (kural 12): tarayici JWT'siyle gelen cagri baska tenant'in PO'suna
  -- dokunamaz. service_role sunucu tarafidir, kapsam disidir.
  if coalesce(auth.role(), '') <> 'service_role'
     and v_po.tenant_id is distinct from public.jwt_tenant_id() then
    raise exception 'not authorized';
  end if;

  -- Durum kapisi: kabul yalniz ordered / partially_received uzerinde (cetvel §3).
  if v_po.status not in ('ordered', 'partially_received') then
    return jsonb_build_object(
      'success', false,
      'error', 'PO not receivable in status ' || v_po.status,
      'processed_count', 0
    );
  end if;

  -- ---- DOGRULAMA TURU (hicbir yazma yok) ----
  -- Ayni urun p_lines'ta iki kez gecemez: tek tek dogrulama toplami goremezdi;
  -- tavan asimini DB CHECK yakalardi ama zarif zarf yerine exception olurdu.
  if exists (
    select 1 from jsonb_array_elements(p_lines) elem
    group by elem->>'product_id' having count(*) > 1
  ) then
    return jsonb_build_object('success', false, 'error', 'duplicate product in lines', 'processed_count', 0);
  end if;

  for v_line in
    select
      (elem->>'product_id')::uuid as product_id,
      (elem->>'qty')::int         as qty,
      (elem->>'unit_cost')::numeric as unit_cost
    from jsonb_array_elements(p_lines) elem
  loop
    if v_line.product_id is null or v_line.qty is null or v_line.qty <= 0 then
      return jsonb_build_object('success', false, 'error', 'invalid line (product_id/qty)', 'processed_count', 0);
    end if;
    if v_line.unit_cost is not null and v_line.unit_cost < 0 then
      return jsonb_build_object('success', false, 'error', 'invalid line (negative unit_cost)', 'processed_count', 0);
    end if;

    select * into v_poi
    from public.purchase_order_items
    where po_id = p_po_id and product_id = v_line.product_id
    for update;
    if not found then
      return jsonb_build_object('success', false, 'error', 'product not on PO: ' || v_line.product_id, 'processed_count', 0);
    end if;

    -- Asiri kabul yasak (cetvel §4) — DB CHECK'i ikinci kilit, burasi anlasilir mesaj.
    if v_poi.qty_received + v_line.qty > v_poi.qty_ordered then
      return jsonb_build_object(
        'success', false,
        'error', 'over-receipt for product ' || v_line.product_id
                 || ' (received ' || v_poi.qty_received || ' + ' || v_line.qty
                 || ' > ordered ' || v_poi.qty_ordered || ')',
        'processed_count', 0
      );
    end if;
  end loop;

  -- ---- YAZMA TURU ----
  -- Idempotens birinci kilidi: ayni irsaliye no ikinci kez gelirse UNIQUE reddeder.
  begin
    insert into public.goods_receipts (tenant_id, po_id, document_no, received_by, note)
    values (v_po.tenant_id, p_po_id, btrim(p_document_no), auth.uid(), p_note)
    returning id into v_receipt_id;
  exception when unique_violation then
    return jsonb_build_object(
      'success', false,
      'error', 'document_no already processed for this PO (idempotent reject)',
      'processed_count', 0
    );
  end;

  for v_line in
    select
      (elem->>'product_id')::uuid as product_id,
      (elem->>'qty')::int         as qty,
      (elem->>'unit_cost')::numeric as unit_cost
    from jsonb_array_elements(p_lines) elem
  loop
    select * into v_poi
    from public.purchase_order_items
    where po_id = p_po_id and product_id = v_line.product_id;

    -- Fatura farki girildiyse onu, girilmediyse PO satiri snapshot'ini kullan (cetvel §5.1).
    v_cost := coalesce(v_line.unit_cost, v_poi.unit_cost);

    update public.products
      set stock_qty = coalesce(stock_qty, 0) + v_line.qty,
          last_purchase_cost = v_cost,
          last_purchase_currency = v_poi.currency,
          last_purchased_at = now()
      where id = v_line.product_id;

    -- KANIT SATIRI (cetvel §4): stok girisi ancak bu satirla var olur.
    insert into public.inventory_movements
      (product_id, delta, reason, unit_cost, unit_cost_currency, goods_receipt_id)
    values
      (v_line.product_id, v_line.qty, 'purchase_receipt', v_cost, v_poi.currency, v_receipt_id);

    update public.purchase_order_items
      set qty_received = qty_received + v_line.qty
      where id = v_poi.id;

    v_processed := v_processed + 1;
    v_units := v_units + v_line.qty;
  end loop;

  -- Statu TURETME (cetvel §3.2): elle secim yok, miktarlar soyler.
  select sum(qty_ordered), sum(qty_received)
    into v_total_ordered, v_total_received
  from public.purchase_order_items
  where po_id = p_po_id;

  v_new_status := case when v_total_received >= v_total_ordered then 'received' else 'partially_received' end;

  update public.purchase_orders
    set status = v_new_status, updated_at = now()
    where id = p_po_id;

  return jsonb_build_object(
    'success', true,
    'receipt_id', v_receipt_id,
    'processed_count', v_processed,
    'received_units', v_units,
    'po_status', v_new_status
  );
end;
$$;


ALTER FUNCTION "public"."process_goods_receipt"("p_po_id" "uuid", "p_document_no" "text", "p_lines" "jsonb", "p_note" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."process_order_stock_reduction"("p_order_id" "text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog, public'
    AS $$
declare
  v_order_uuid uuid;
  v_order_exists boolean := false;
  v_processed_count int := 0;
  v_failed_products text[] := '{}';
  v_katalog_kalemleri text[] := '{}';
  v_item record;
  v_current_stock int;
begin
  begin
    v_order_uuid := p_order_id::uuid;
  exception when invalid_text_representation then
    return jsonb_build_object('success', false, 'error', 'Invalid order ID format', 'processed_count', 0);
  end;

  -- Satir kilidi: ayni siparis icin ikinci webhook bu islem bitene kadar bekler.
  select exists(
    select 1 from public.venthub_orders
    where id = v_order_uuid
      and status in ('confirmed', 'processing')
      and payment_status = 'paid'
    for update
  ) into v_order_exists;

  if not v_order_exists then
    return jsonb_build_object(
      'success', false,
      'error', 'Order not found or not in a paid/processed state',
      'processed_count', 0
    );
  end if;

  -- Y1 (STS-86): product_id NULL (katalog) kalem bu fonksiyonun stok kaynağı (products) DEĞİLDİR. Eskiden `join products` onu SESSİZCE düşürüyordu
  -- ve sonuç success=true çıkıyordu (callback "stok düştü" damgası vururdu). Artık kalem failed_products'a yazılır, success=false döner.
  -- Katalog stokunu gerçekten düşürmek ERP-2 (stok_hareket) işidir. Eski sipariş (hiç NULL kalem yok) sonucu BİREBİR aynıdır.
  select coalesce(array_agg(oi.product_name || ' (CATALOG_ITEM: stock not deducted)' order by oi.created_at, oi.id), '{}')
    into v_katalog_kalemleri
    from public.venthub_order_items oi
   where oi.order_id = v_order_uuid
     and oi.product_id is null;

  -- Idempotenslik: bu siparis icin zaten `order_sale` hareketi varsa tekrar dusme.
  if exists(
    select 1 from public.inventory_movements
    where (order_id = v_order_uuid or batch_id = v_order_uuid)
      and reason = 'order_sale'
  ) then
    if cardinality(v_katalog_kalemleri) > 0 then
      return jsonb_build_object(
        'success', false,
        'message', 'Stock already reduced for the product items; catalog items are not deducted',
        'processed_count', 0,
        'failed_products', v_katalog_kalemleri,
        'order_id', p_order_id
      );
    end if;
    return jsonb_build_object(
      'success', true,
      'message', 'Stock already reduced for this order',
      'processed_count', 0,
      'order_id', p_order_id
    );
  end if;

  v_failed_products := v_katalog_kalemleri;

  for v_item in
    select oi.product_id, oi.quantity, p.name as product_name, p.stock_qty
    from public.venthub_order_items oi
    join public.products p on p.id = oi.product_id
    where oi.order_id = v_order_uuid
  loop
    begin
      v_current_stock := coalesce(v_item.stock_qty, 0);

      if v_current_stock >= v_item.quantity then
        perform public.adjust_stock(v_item.product_id, -v_item.quantity, 'order_sale', v_order_uuid);

        -- Hareketi siparise bagla: geri-verme hesabinin KANITI bu satirdir.
        update public.inventory_movements
          set order_id = v_order_uuid
          where batch_id = v_order_uuid
            and product_id = v_item.product_id
            and order_id is null;

        v_processed_count := v_processed_count + 1;
      else
        v_failed_products := array_append(v_failed_products, v_item.product_name);
      end if;

    exception when others then
      v_failed_products := array_append(v_failed_products, v_item.product_name || ' (ERROR: ' || sqlerrm || ')');
    end;
  end loop;

  return jsonb_build_object(
    -- Kismi basarisizlik BASARI DEGILDIR: cagiran taraf damgayi buna gore basar.
    'success', (array_length(v_failed_products, 1) is null),
    'processed_count', v_processed_count,
    'failed_products', v_failed_products,
    'order_id', p_order_id
  );
end;
$$;


ALTER FUNCTION "public"."process_order_stock_reduction"("p_order_id" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."process_order_stock_restore"("p_order_id" "text", "p_reason" "text") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog, public'
    AS $$
declare
  v_order_uuid uuid;
  v_order_tenant uuid;
  v_item record;
  v_qty int;
  v_restored_count int := 0;
  v_restored_units int := 0;
  v_skipped int := 0;
begin
  -- Yetki kapisi: `public.adjust_stock` ile BIREBIR AYNI. `user_profiles.role` mesru bir
  -- kaynak: `trg_enforce_role_change` kullanicinin KENDI rolunu degistirmesini engelliyor.
  if not (coalesce(auth.role(), '') = 'service_role' or exists (
    select 1 from public.user_profiles up
    where up.id = auth.uid()
      and up.role in ('super_admin', 'admin', 'warehouse', 'moderator')
  )) then
    raise exception 'not authorized';
  end if;

  -- Yazma sebebi sozlugu DEGISMEDI: yeni kayitlar yalniz bu ucunden biriyle yazilir.
  -- `'return'` bilerek burada YOK — okumada sayilir, yazmada kabul edilmez.
  if p_reason is null or p_reason not in ('order_cancel', 'order_refund', 'order_expire') then
    return jsonb_build_object(
      'success', false,
      'error', 'Invalid reason (expected order_cancel|order_refund|order_expire)',
      'restored_count', 0
    );
  end if;

  begin
    v_order_uuid := p_order_id::uuid;
  exception when invalid_text_representation then
    return jsonb_build_object('success', false, 'error', 'Invalid order ID format', 'restored_count', 0);
  end;

  select o.tenant_id into v_order_tenant from public.venthub_orders o where o.id = v_order_uuid for update;
  if not found then
    -- ALT-136: tarayıcı oturumu için "yok" ile "başka kiracının" ayırt edilemez (var olma sızıntısı yok): ikisi de RAISE.
    -- service_role (edge: release-expired-reservations, iyzico-refund) eski zarfı alır, davranışı DEĞİŞMEDİ.
    if coalesce(auth.role(), '') <> 'service_role' then
      raise exception 'not authorized';
    end if;
    return jsonb_build_object('success', false, 'error', 'Order not found', 'restored_count', 0);
  end if;

  -- ALT-136 (kural 12) kiracı kapısı: sipariş çağıranın kiracısına ait değilse reddedilir (sipariş satırı yukarıda
  -- kilitlendi; kiracı değişmez). Durum/monotonluk mantığı (kural 11) DEĞİŞMEDİ: bu yalnız erişim süzgecidir.
  if coalesce(auth.role(), '') <> 'service_role'
     and v_order_tenant is distinct from public.jwt_tenant_id() then
    raise exception 'not authorized';
  end if;

  for v_item in
    select
      im.product_id,
      sum(case when im.reason = 'order_sale' then -im.delta else 0 end) as deducted,
      -- 'return' EKLENDI: goc etmemis yollarin izi. Bunu saymamak cift geri-ekleme demek.
      sum(case when im.reason in ('order_cancel', 'order_refund', 'order_expire', 'return')
               then im.delta else 0 end) as restored
    from public.inventory_movements im
    where im.order_id = v_order_uuid
    group by im.product_id
  loop
    v_qty := v_item.deducted - v_item.restored;
    continue when v_qty <= 0;

    -- ALT-136: ürün güncellemesi de siparişin kiracısıyla süzülür. Kiracısı uyuşmayan ürün için satır etkilenmez, hareket
    -- YAZILMAZ (stoğa dokunmayan hareket sayaçları saptırırdı) ve ürün SAYILIR (v_skipped); sessiz başarı YOKTUR, döngü
    -- sonundaki kapı bunu hataya çevirir. Yeniden denemek aynı ürünü yine atlar: veri (ürünün ya da siparişin kiracısı)
    -- onarılana dek her çağrı hata verir.
    update public.products
      set stock_qty = coalesce(stock_qty, 0) + v_qty
      where id = v_item.product_id
        and tenant_id = v_order_tenant;
    if not found then
      v_skipped := v_skipped + 1;
      continue;
    end if;

    insert into public.inventory_movements (product_id, order_id, delta, reason, tenant_id)
    values (v_item.product_id, v_order_uuid, v_qty, p_reason, v_order_tenant);

    v_restored_count := v_restored_count + 1;
    v_restored_units := v_restored_units + v_qty;
  end loop;

  -- ALT-136: atlanan ürün varsa (ürünün kiracısı siparişinkiyle uyuşmuyor) başarı DÖNMEZ. Tarayıcı oturumunda RAISE: işlem
  -- geri alınır, kısmi geri-verme kalmaz. service_role (edge) success:false zarfı alır; iyzico-refund yalnız success'e bakar
  -- ve bunu hata sayar (gelir alarmı). Zarfa yazılan restored_* o çağrıda GERÇEKTEN geri verilenlerdir.
  if v_skipped > 0 then
    if coalesce(auth.role(), '') <> 'service_role' then
      raise exception 'stock restore: % product(s) skipped (tenant mismatch)', v_skipped;
    end if;
    return jsonb_build_object(
      'success', false,
      'error', 'Product tenant mismatch',
      'restored_count', v_restored_count,
      'restored_units', v_restored_units,
      'skipped', v_skipped,
      'reason', p_reason,
      'order_id', p_order_id
    );
  end if;

  return jsonb_build_object(
    'success', true,
    'restored_count', v_restored_count,
    'restored_units', v_restored_units,
    'skipped', v_skipped,
    'reason', p_reason,
    'order_id', p_order_id
  );
end;
$$;


ALTER FUNCTION "public"."process_order_stock_restore"("p_order_id" "text", "p_reason" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."product_costs_senkron"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public', 'pg_temp'
    AS $$
begin
  insert into public.product_costs as c (product_id, tenant_id, purchase_price, purchase_currency,
    purchase_rate_to_base, cost_in_base, last_purchase_cost, last_purchase_currency,
    last_purchased_at, supplier_name, updated_at)
  values (new.id, new.tenant_id, new.purchase_price, new.purchase_currency,
    new.purchase_rate_to_base, new.cost_in_base, new.last_purchase_cost, new.last_purchase_currency,
    new.last_purchased_at, new.supplier_name, now())
  on conflict (product_id) do update set
    tenant_id              = excluded.tenant_id,
    purchase_price         = excluded.purchase_price,
    purchase_currency      = excluded.purchase_currency,
    purchase_rate_to_base  = excluded.purchase_rate_to_base,
    cost_in_base           = excluded.cost_in_base,
    last_purchase_cost     = excluded.last_purchase_cost,
    last_purchase_currency = excluded.last_purchase_currency,
    last_purchased_at      = excluded.last_purchased_at,
    supplier_name          = excluded.supplier_name,
    updated_at             = now();
  return null;
end $$;


ALTER FUNCTION "public"."product_costs_senkron"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."product_families_single_level_guard"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
begin
  if new.parent_family_id is not null then
    -- Ebeveynin kendisinin ebeveyni olmamalı (ebeveyn = seri).
    if exists (
      select 1 from public.product_families p
      where p.id = new.parent_family_id and p.parent_family_id is not null
    ) then
      raise exception 'product_families: hiyerarsi TEK SEVIYE (seri -> model); % zaten bir modeldir', new.parent_family_id;
    end if;
  else
    -- Bu satır seri olacaksa, altında model varken ebeveynli hale gelemez (ters yön TG_OP=UPDATE).
    null;
  end if;

  if tg_op = 'UPDATE' and new.parent_family_id is not null and exists (
    select 1 from public.product_families c where c.parent_family_id = new.id
  ) then
    raise exception 'product_families: % satirinin altinda model var, kendisi model yapilamaz', new.id;
  end if;

  return new;
end $$;


ALTER FUNCTION "public"."product_families_single_level_guard"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."quote_items_durum_kilidi"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public', 'pg_temp'
    AS $$
declare
  v_durum text;
begin
  select status into v_durum from public.venthub_quotes
   where id = case when tg_op = 'DELETE' then old.quote_id else new.quote_id end;
  -- Başlık yoksa (cascade silmede başlık zaten gitmiştir) kilit uygulanmaz.
  if v_durum is not null and v_durum not in ('requested', 'draft') then
    raise exception 'teklif kalemi degistirilemez: belge % durumunda (yalniz requested/draft)', v_durum
      using errcode = 'P0001';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;


ALTER FUNCTION "public"."quote_items_durum_kilidi"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."rate_limits_temizle"("p_saklama" interval DEFAULT '1 day'::interval) RETURNS bigint
    LANGUAGE "plpgsql"
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
declare
  v_silinen bigint;
begin
  -- Güvenlik freni: en uzun sayaç penceresi 1 saat; 2 saatten kısa saklama canlı sayacı bozar.
  if p_saklama is null or p_saklama < interval '2 hours' then
    raise exception 'rate_limits_temizle: saklama süresi en az 2 saat olmalı (verilen: %)', p_saklama;
  end if;

  delete from public.rate_limits where bucket < now() - p_saklama;
  get diagnostics v_silinen = row_count;
  return v_silinen;
end;
$$;


ALTER FUNCTION "public"."rate_limits_temizle"("p_saklama" interval) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."reverse_inventory_batch"("p_batch_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
    v_batch RECORD;
    v_movement RECORD;
BEGIN
    -- Get batch info
    SELECT * INTO v_batch FROM public.inventory_batches WHERE id = p_batch_id;
    
    IF v_batch IS NULL THEN
        RAISE EXCEPTION 'Batch not found: %', p_batch_id;
    END IF;
    
    IF v_batch.reversed THEN
        RAISE EXCEPTION 'Batch already reversed: %', p_batch_id;
    END IF;
    
    -- Reverse all movements in this batch
    FOR v_movement IN 
        SELECT * FROM public.inventory_movements WHERE batch_id = p_batch_id
    LOOP
        -- Reverse the stock change
        UPDATE public.products
        SET stock_quantity = stock_quantity - v_movement.quantity_change
        WHERE id = v_movement.product_id;
    END LOOP;
    
    -- Mark batch as reversed
    UPDATE public.inventory_batches
    SET reversed = true, reversed_at = NOW()
    WHERE id = p_batch_id;
END;
$$;


ALTER FUNCTION "public"."reverse_inventory_batch"("p_batch_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."reverse_inventory_batch"("p_batch_id" "uuid", "p_max_minutes" integer DEFAULT 30) RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
DECLARE
  r RECORD;
  cnt int := 0;
  comp_id uuid;
  cutoff timestamptz := now() - (make_interval(mins => p_max_minutes));
  v_actor uuid;
BEGIN
  IF p_batch_id IS NULL THEN
    RETURN 0;
  END IF;

  -- Determine actor (caller) if available
  BEGIN
    v_actor := nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub';
  EXCEPTION WHEN others THEN
    v_actor := NULL;
  END;

  -- Enforce time window: earliest movement must be newer than cutoff
  IF EXISTS (
    SELECT 1 FROM public.inventory_movements
    WHERE batch_id = p_batch_id AND created_at < cutoff
  ) THEN
    RAISE EXCEPTION 'UNDO_WINDOW_EXPIRED';
  END IF;

  FOR r IN SELECT id, product_id, delta FROM public.inventory_movements WHERE batch_id = p_batch_id LOOP
    -- revert stock
    UPDATE public.products
    SET stock_qty = GREATEST(0, COALESCE(stock_qty, 0) - r.delta)
    WHERE id = r.product_id;

    -- compensating movement with metadata
    INSERT INTO public.inventory_movements (product_id, delta, reason, batch_id, original_movement_id, undo_by_user_id, undo_at)
    VALUES (r.product_id, -r.delta, 'undo:csv', p_batch_id, r.id, v_actor::uuid, now())
    RETURNING id INTO comp_id;

    -- link original to compensating record
    UPDATE public.inventory_movements SET reversed_by_movement_id = comp_id WHERE id = r.id;

    cnt := cnt + 1;
  END LOOP;

  RETURN cnt;
END;
$$;


ALTER FUNCTION "public"."reverse_inventory_batch"("p_batch_id" "uuid", "p_max_minutes" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."riza_durumum"() RETURNS TABLE("tur" "text", "verildi" boolean, "zaman" timestamp with time zone, "metin_surumu" "text", "kaynak" "text")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
  select distinct on (k.tur)
         k.tur,
         (k.verildi_at is not null),
         coalesce(k.verildi_at, k.geri_alindi_at),
         k.metin_surumu,
         k.kaynak
    from public.kullanici_riza k
   where k.user_id = (select auth.uid())
     and k.tenant_id = public.jwt_tenant_id()
   order by k.tur, k.id desc
$$;


ALTER FUNCTION "public"."riza_durumum"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."riza_durumum"() IS 'Hesabım > İletişim izinleri: çağıranın KENDİ rızalarının güncel durumu, tür başına tek satır (kayıt yoksa o tür satırı yoktur). Parametresizdir: kimlik gövdeden gelmez. Kolonlar sabit ve dardır (metin_hash ve tenant_id YOK). anon ve PUBLIC kapalı, yalnız authenticated. ALT-399.';



CREATE OR REPLACE FUNCTION "public"."riza_geri_al"("p_tur" "text") RETURNS TABLE("tur" "text", "verildi" boolean, "zaman" timestamp with time zone, "metin_surumu" "text", "kaynak" "text")
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
#variable_conflict use_column
declare
  v_uid    uuid := (select auth.uid());
  v_kiraci uuid := public.jwt_tenant_id();
  v_son    public.kullanici_riza%rowtype;
begin
  if v_uid is null then
    raise exception 'oturum yok' using errcode = '42501';
  end if;
  if p_tur is null or p_tur <> 'sepet_hatirlatma' then
    raise exception 'gecersiz riza turu' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_uid::text || ':' || p_tur, 0));

  select k.*
    into v_son
    from public.kullanici_riza k
   where k.user_id = v_uid and k.tenant_id = v_kiraci and k.tur = p_tur
   order by k.id desc
   limit 1;

  -- yalnız güncel durum "verildi" iken geri çekme satırı eklenir; hiç kayıt yok ya da zaten geri çekilmişse bir şey yazılmaz
  if found and v_son.verildi_at is not null then
    insert into public.kullanici_riza (tenant_id, user_id, tur, geri_alindi_at, metin_surumu, metin_hash, kaynak)
    values (v_kiraci, v_uid, p_tur, clock_timestamp(), v_son.metin_surumu, v_son.metin_hash, 'hesap');
  end if;

  return query
    select k.tur, (k.verildi_at is not null), coalesce(k.verildi_at, k.geri_alindi_at), k.metin_surumu, k.kaynak
      from public.kullanici_riza k
     where k.user_id = v_uid and k.tenant_id = v_kiraci and k.tur = p_tur
     order by k.id desc
     limit 1;
end
$$;


ALTER FUNCTION "public"."riza_geri_al"("p_tur" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."riza_geri_al"("p_tur" "text") IS 'Çağıranın (auth.uid()) rızasını geri çeker: geri_alindi_at = sunucu clock_timestamp() (kilit sonrası) olan YENİ satır (geri çekilen rızanın metin sürümü ve özetiyle). Güncel durum "verildi" değilse satır eklemez (idempotent); hiç kaydı yoksa boş döner. Kimlik parametresi yoktur. anon ve PUBLIC kapalı. ALT-399.';



CREATE OR REPLACE FUNCTION "public"."riza_ver"("p_tur" "text", "p_metin_surumu" "text", "p_metin_hash" "text", "p_kaynak" "text") RETURNS TABLE("tur" "text", "verildi" boolean, "zaman" timestamp with time zone, "metin_surumu" "text", "kaynak" "text")
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public'
    AS $_$
#variable_conflict use_column
declare
  v_uid    uuid := (select auth.uid());
  v_kiraci uuid := public.jwt_tenant_id();
  v_verili boolean;
begin
  if v_uid is null then
    raise exception 'oturum yok' using errcode = '42501';
  end if;
  -- Tür tek: sepet_hatirlatma. Kaynak: hesap (Hesabım) ya da odeme (ödeme adımı aynı rızayı yazar; ekrana bağlanmadı).
  if p_tur is distinct from 'sepet_hatirlatma' then
    raise exception 'gecersiz riza turu' using errcode = '22023';
  end if;
  if p_kaynak is null or p_kaynak not in ('hesap', 'odeme') then
    raise exception 'gecersiz riza kaynagi' using errcode = '22023';
  end if;
  if p_metin_surumu is null or char_length(p_metin_surumu) not between 1 and 60 then
    raise exception 'gecersiz metin surumu' using errcode = '22023';
  end if;
  if p_metin_hash is null or p_metin_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'gecersiz metin ozeti' using errcode = '22023';
  end if;

  -- aynı kullanıcı ve tür için yazımlar sıraya girer (çift tıklama ve yarış ikinci satır üretmez)
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text || ':' || p_tur, 0));

  select (k.verildi_at is not null)
    into v_verili
    from public.kullanici_riza k
   where k.user_id = v_uid and k.tenant_id = v_kiraci and k.tur = p_tur
   order by k.id desc
   limit 1;

  if v_verili is distinct from true then
    insert into public.kullanici_riza (tenant_id, user_id, tur, verildi_at, metin_surumu, metin_hash, kaynak)
    values (v_kiraci, v_uid, p_tur, clock_timestamp(), p_metin_surumu, p_metin_hash, p_kaynak);
  end if;

  return query
    select k.tur, (k.verildi_at is not null), coalesce(k.verildi_at, k.geri_alindi_at), k.metin_surumu, k.kaynak
      from public.kullanici_riza k
     where k.user_id = v_uid and k.tenant_id = v_kiraci and k.tur = p_tur
     order by k.id desc
     limit 1;
end
$_$;


ALTER FUNCTION "public"."riza_ver"("p_tur" "text", "p_metin_surumu" "text", "p_metin_hash" "text", "p_kaynak" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."riza_ver"("p_tur" "text", "p_metin_surumu" "text", "p_metin_hash" "text", "p_kaynak" "text") IS 'Çağıranın (auth.uid()) rızasını SUNUCU zamanıyla ekler; güncel durum zaten "verildi" ise satır EKLEMEZ (idempotent). Kimlik parametresi yoktur. Dönüş: güncel durum satırı. anon ve PUBLIC kapalı. ALT-399.';



CREATE OR REPLACE FUNCTION "public"."satis_kipi_oku"() RETURNS "jsonb"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select coalesce(
    (select jsonb_build_object(
              'acik',  case when jsonb_typeof(s.value->'acik') = 'boolean' then (s.value->'acik')::boolean else false end,
              'damga', s.updated_at)
       from public.site_settings s
      where s.key = 'satis_kipi'
      limit 1),
    jsonb_build_object('acik', false, 'damga', null));
$$;


ALTER FUNCTION "public"."satis_kipi_oku"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."satis_talep_imha"("p_parti" integer DEFAULT 500, "p_azami_parti" integer DEFAULT 40, "p_butce_sn" numeric DEFAULT 20) RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_kosum       uuid := gen_random_uuid();
  v_simdi       timestamptz := now();
  v_basla       timestamptz := clock_timestamp();
  v_n           integer;
  v_parti_say   integer := 0;
  v_silinen     integer := 0;
  v_kalan       integer;
begin
  if p_parti is null or p_parti not between 1 and 1000 then
    raise exception 'satis_talep_imha: p_parti 1..1000 olmali (verilen: %)', p_parti using errcode = '22023';
  end if;
  if p_azami_parti is null or p_azami_parti not between 1 and 50 then
    raise exception 'satis_talep_imha: p_azami_parti 1..50 olmali (verilen: %)', p_azami_parti using errcode = '22023';
  end if;
  if p_butce_sn is null or p_butce_sn not between 0.001 and 600 then
    raise exception 'satis_talep_imha: p_butce_sn 0.001..600 olmali (verilen: %)', p_butce_sn using errcode = '22023';
  end if;

  while v_parti_say < p_azami_parti loop
    with silinenler as (
      delete from public.satis_talep t
       where t.id = any(array(
         select s.id
           from public.satis_talep s
          where s.saklama_bitis < v_simdi
          order by s.saklama_bitis, s.id
          limit p_parti
          for update skip locked
       ))
      returning t.tenant_id
    ), ozet as (
      select x.tenant_id, count(*)::integer as n from silinenler x group by x.tenant_id
    ), yaz as (
      insert into public.satis_talep_imha_gunlugu as g (kosum_id, tenant_id, silinen, kalan, parti_sayisi)
      select v_kosum, o.tenant_id, o.n, 0, 1 from ozet o
      on conflict (kosum_id, tenant_id) do update
        set silinen = g.silinen + excluded.silinen,
            parti_sayisi = g.parti_sayisi + 1
      returning 1
    )
    select coalesce(sum(o.n), 0)::integer into v_n from ozet o;

    exit when v_n = 0;
    v_parti_say := v_parti_say + 1;
    v_silinen := v_silinen + v_n;
    -- parti dolmadıysa eşleşen kilitsiz satır kalmadı: bir tur daha boşuna taranmaz
    exit when v_n < p_parti;
    -- zaman bütçesi: çıkış NORMAL dönüştür (hata değil); ilerleme commit olur, günlük yazılır, kalan>0 ertesi koşuma kalır
    exit when clock_timestamp() - v_basla > make_interval(secs => p_butce_sn::double precision);
  end loop;

  -- her kiracıya koşum özeti (silinecek şey olmasa da: "çalıştı" sinyali) ve süresi geçmiş kalan
  insert into public.satis_talep_imha_gunlugu as g (kosum_id, tenant_id, silinen, kalan, parti_sayisi)
  select v_kosum, k.id, 0, coalesce(a.n, 0), 0
    from public.tenants k
    left join (
      select s.tenant_id, count(*)::integer as n
        from public.satis_talep s
       where s.saklama_bitis < v_simdi
       group by s.tenant_id
    ) a on a.tenant_id = k.id
  on conflict (kosum_id, tenant_id) do update
    set kalan = excluded.kalan;

  select coalesce(sum(g.kalan), 0)::integer into v_kalan
    from public.satis_talep_imha_gunlugu g
   where g.kosum_id = v_kosum;

  return jsonb_build_object('silinen', v_silinen, 'kalan', v_kalan, 'parti_sayisi', v_parti_say);
end
$$;


ALTER FUNCTION "public"."satis_talep_imha"("p_parti" integer, "p_azami_parti" integer, "p_butce_sn" numeric) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."satis_talep_imha"("p_parti" integer, "p_azami_parti" integer, "p_butce_sn" numeric) IS 'Süresi geçen (saklama_bitis < now()) satis_talep satırlarını parti parti siler; koşum başına p_parti × p_azami_parti (500 × 40) satıra kadar ve p_butce_sn (20 sn) zaman bütçesiyle, TEK işlemde (bütçe dolunca normal çıkar, ilerleme commit olur, kalan>0). Kiracı başına özeti satis_talep_imha_gunlugu''na yazar. Kişisel veri okunmaz/yazılmaz. Yalnız service_role (ve pg_cron). Döner: {silinen, kalan, parti_sayisi}. STS-48.';



CREATE OR REPLACE FUNCTION "public"."satis_talep_sil_iletisim"("p_tenant_id" "uuid", "p_eposta" "text" DEFAULT NULL::"text", "p_telefon" "text" DEFAULT NULL::"text", "p_silme" boolean DEFAULT false, "p_beklenen" integer DEFAULT NULL::integer, "p_basvuru_id" "uuid" DEFAULT NULL::"uuid", "p_yapan" "uuid" DEFAULT NULL::"uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_eposta    text := nullif(lower(btrim(coalesce(p_eposta, ''))), '');
  v_tel_ham   text := regexp_replace(coalesce(p_telefon, ''), '[^0-9]', '', 'g');
  v_tel       text := case when length(v_tel_ham) >= 10 then right(v_tel_ham, 10) else nullif(v_tel_ham, '') end;
  v_silme     boolean := coalesce(p_silme, false);
  v_ids       uuid[];
  v_eslesen   integer;
  v_yalniz_e  integer;
  v_yalniz_t  integer;
  v_silinen   integer := 0;
  v_tur       text;
begin
  if p_tenant_id is null then
    raise exception 'satis_talep_sil_iletisim: p_tenant_id zorunlu' using errcode = '22023';
  end if;
  -- yazım hatalı kiracı sessizce 0 eşleşme dönmez (yönetici "kayıt yok" sanıp silmeyi atlardı) ve silme izi yabancı anahtarı çiğnemez
  if not exists (select 1 from public.tenants k where k.id = p_tenant_id) then
    raise exception 'satis_talep_sil_iletisim: bilinmeyen kiraci' using errcode = '22023';
  end if;
  if p_eposta is null and p_telefon is null then
    raise exception 'satis_talep_sil_iletisim: e-posta ya da telefon verilmeli' using errcode = '22023';
  end if;
  -- VERİLEN ama boş/rakamsız değer sessizce yok sayılmaz: eşleşmeyi GENİŞLETİR ve AND kuralını bozardı
  if p_eposta is not null and v_eposta is null then
    raise exception 'satis_talep_sil_iletisim: e-posta bos' using errcode = '22023';
  end if;
  if p_telefon is not null and v_tel is null then
    raise exception 'satis_talep_sil_iletisim: telefon rakam icermiyor' using errcode = '22023';
  end if;

  v_tur := case when v_eposta is not null and v_tel is not null then 'ikisi' when v_eposta is not null then 'eposta' else 'telefon' end;

  -- eşleşme TEK sorguda: telefon özü (telefonOzu: yalnız rakamlar, ≥10 rakamsa son 10 hane) iki tarafta aynı ifadeyle
  select coalesce(array_agg(x.id) filter (where x.m), '{}'::uuid[]),
         (count(*) filter (where x.m))::integer,
         (count(*) filter (where v_eposta is not null and v_tel is not null and x.e_ok and not x.t_ok))::integer,
         (count(*) filter (where v_eposta is not null and v_tel is not null and x.t_ok and not x.e_ok))::integer
    into v_ids, v_eslesen, v_yalniz_e, v_yalniz_t
    from (
      select s.id, s.e_ok, s.t_ok, ((v_eposta is null or s.e_ok) and (v_tel is null or s.t_ok)) as m
        from (
          select t.id,
                 coalesce(lower(btrim(t.eposta)) = v_eposta, false) as e_ok,
                 coalesce(case when length(r.d) >= 10 then right(r.d, 10) else r.d end = v_tel, false) as t_ok
            from public.satis_talep t
           cross join lateral (select regexp_replace(coalesce(t.telefon, ''), '[^0-9]', '', 'g') as d) r
           where t.tenant_id = p_tenant_id
        ) s
    ) x;

  if v_silme then
    if p_beklenen is null then
      raise exception 'satis_talep_sil_iletisim: silme icin p_beklenen (kuru kipin eslesen sayisi) zorunlu' using errcode = '22023';
    end if;
    if p_beklenen <> v_eslesen then
      raise exception 'satis_talep_sil_iletisim: beklenen % ama eslesen % (hicbir sey silinmedi)', p_beklenen, v_eslesen using errcode = '22023';
    end if;

    with silinenler as (
      delete from public.satis_talep t
       where t.tenant_id = p_tenant_id
         and t.id = any(v_ids)
      returning 1
    )
    select count(*)::integer into v_silinen from silinenler;

    -- eşzamanlı değişiklik: onaylanan sayıdan farklı silindiyse HİÇBİR ŞEY kalmaz (işlem geri alınır)
    if v_silinen <> v_eslesen then
      raise exception 'satis_talep_sil_iletisim: silinen % eslesenden % farkli (eszamanli degisiklik; islem geri alindi)', v_silinen, v_eslesen using errcode = '40001';
    end if;

    -- iz yalnız gerçekten silinen bir şey varsa (silinen = 0: iz yok; sayı onayı 0 olan "boş" silme olay değildir)
    if v_silinen > 0 then
      insert into public.satis_talep_silme_gunlugu (tenant_id, silinen, eslesme_turu, basvuru_id, yapan)
      values (p_tenant_id, v_silinen, v_tur, p_basvuru_id, p_yapan);
    end if;
  end if;

  return jsonb_build_object(
    'kip', case when v_silme then 'silindi' else 'kuru' end,
    'eslesen', v_eslesen,
    'yalniz_eposta', v_yalniz_e,
    'yalniz_telefon', v_yalniz_t,
    'silinen', v_silinen
  );
end
$$;


ALTER FUNCTION "public"."satis_talep_sil_iletisim"("p_tenant_id" "uuid", "p_eposta" "text", "p_telefon" "text", "p_silme" boolean, "p_beklenen" integer, "p_basvuru_id" "uuid", "p_yapan" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."satis_talep_sil_iletisim"("p_tenant_id" "uuid", "p_eposta" "text", "p_telefon" "text", "p_silme" boolean, "p_beklenen" integer, "p_basvuru_id" "uuid", "p_yapan" "uuid") IS 'Yönetici silmesi: verilen KİRACIDA e-posta ve/veya telefonla eşleşen satis_talep satırları. Varsayılan KURU KİP: {kip:kuru, eslesen, yalniz_eposta, yalniz_telefon, silinen:0}, silmez. Silmek için p_silme := true VE p_beklenen := kuru kipin eslesen sayısı (zorunlu; farklıysa 22023, hiçbir şey silinmez; p_beklenen yalnız sayıyı onaylar, aramayı bağlamaz); en az bir satır silinirse satis_talep_silme_gunlugu''na iz yazar (p_basvuru_id = data_subject_requests kimliği, p_yapan = yönetici kullanıcı kimliği; ikisi isteğe bağlı, kişisel veri değil). İkisi verilirse ikisi de eşleşir (AND). E-posta lower(btrim); telefon telefonOzu (rakamlar, ≥10 ise son 10 hane). Yalnız RPC/parametreli çağrı (düz metin SQL sunucu günlüğüne girer). Yalnız service_role. Kişisel veri loglanmaz. STS-48.';



CREATE OR REPLACE FUNCTION "public"."set_order_number"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
begin
  if new.order_number is null or new.order_number = '' then
    new.order_number := public.generate_order_number();
  end if;
  return new;
end;
$$;


ALTER FUNCTION "public"."set_order_number"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_stock"("p_product_id" "uuid", "p_new_qty" integer, "p_reason" "text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog, public'
    AS $$
DECLARE
  v_current int;
  v_delta int;
BEGIN
  IF NOT (COALESCE(auth.role(), '') = 'service_role' OR EXISTS (
    SELECT 1 FROM public.user_profiles up
    WHERE up.id = auth.uid() 
      AND up.role IN ('super_admin', 'admin', 'warehouse', 'moderator', 'super_admin', 'moderator')
  )) THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  SELECT COALESCE(stock_qty, 0) INTO v_current 
  FROM public.products 
  WHERE id = p_product_id;
  
  v_delta := p_new_qty - v_current;
  
  IF v_delta = 0 THEN
    RETURN;
  END IF;
  
  UPDATE public.products 
  SET stock_qty = GREATEST(0, p_new_qty)
  WHERE id = p_product_id;
  
  INSERT INTO public.inventory_movements (product_id, delta, reason) 
  VALUES (p_product_id, v_delta, COALESCE(p_reason, 'set'));
END;
$$;


ALTER FUNCTION "public"."set_stock"("p_product_id" "uuid", "p_new_qty" integer, "p_reason" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_stock"("p_product_id" "uuid", "p_new_qty" integer, "p_reason" "text", "p_batch_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog, public'
    AS $$
DECLARE
  v_current int;
  v_delta int;
BEGIN
  IF NOT (COALESCE(auth.role(), '') = 'service_role' OR EXISTS (
    SELECT 1 FROM public.user_profiles up
    WHERE up.id = auth.uid() 
      AND up.role IN ('super_admin', 'admin', 'warehouse', 'moderator', 'super_admin', 'moderator')
  )) THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  SELECT COALESCE(stock_qty, 0) INTO v_current 
  FROM public.products 
  WHERE id = p_product_id;

  v_delta := p_new_qty - v_current;
  IF v_delta = 0 THEN
    RETURN;
  END IF;

  UPDATE public.products 
  SET stock_qty = GREATEST(0, p_new_qty)
  WHERE id = p_product_id;

  INSERT INTO public.inventory_movements (product_id, delta, reason, batch_id) 
  VALUES (p_product_id, v_delta, COALESCE(p_reason, 'set'), p_batch_id);
END;
$$;


ALTER FUNCTION "public"."set_stock"("p_product_id" "uuid", "p_new_qty" integer, "p_reason" "text", "p_batch_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."set_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_user_admin_role"("user_id" "uuid", "new_role" "text") RETURNS boolean
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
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
$$;


ALTER FUNCTION "public"."set_user_admin_role"("user_id" "uuid", "new_role" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_user_role"("user_id" "uuid", "new_role" "text") RETURNS boolean
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
    INSERT INTO public.user_profiles (id, role) VALUES (user_id, new_role)
    ON CONFLICT (id) DO UPDATE SET role = new_role, updated_at = NOW();
    RETURN TRUE;
END;
$$;


ALTER FUNCTION "public"."set_user_role"("user_id" "uuid", "new_role" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."stamp_order_paid_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
  if new.payment_status = 'paid'
     and (old.payment_status is distinct from 'paid')
     and new.paid_at is null then
    new.paid_at := now();
  end if;
  return new;
end;
$$;


ALTER FUNCTION "public"."stamp_order_paid_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."stamp_quote_published"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public', 'pg_temp'
    AS $$
declare
  v_kalem     int;
  v_fiyatsiz  int;
  v_pb_farkli int;
  v_iskonto   int;
  v_toplam    numeric;
  v_gun       date;
  v_sira      integer;
begin
  -- SUNUCU KAPISI (tüm yollar): istemcideki derivePublishHeader'ın DB aynası.
  select count(*),
         count(*) filter (where unit_price is null),
         count(*) filter (where currency is distinct from new.currency),
         count(*) filter (where coalesce(discount_rate, 0) <> 0),
         round(sum(qty * unit_price), 2)
    into v_kalem, v_fiyatsiz, v_pb_farkli, v_iskonto, v_toplam
    from public.venthub_quote_items
   where quote_id = new.id;

  if v_kalem = 0 then
    raise exception 'yayim reddedildi: teklifin kalemi yok' using errcode = 'P0001';
  end if;
  if v_fiyatsiz > 0 then
    raise exception 'yayim reddedildi: % kalemde fiyat yok', v_fiyatsiz using errcode = 'P0001';
  end if;
  if v_pb_farkli > 0 then
    raise exception 'yayim reddedildi: % kalemin para birimi belge para biriminden (%) farkli', v_pb_farkli, new.currency
      using errcode = 'P0001';
  end if;
  -- İskonto alanı ekranda yazılmıyor ve toplam onu hesaba katmıyor: dolu iskontolu belge yanlış toplamla
  -- müşteriye gitmesin, gürültüyle dursun.
  if v_iskonto > 0 then
    raise exception 'yayim reddedildi: iskontolu kalem henuz desteklenmiyor (% kalem)', v_iskonto
      using errcode = 'P0001';
  end if;

  new.total_amount := v_toplam;          -- §3.1: kalemlerden türetilir, snapshot'lanır (KDV hariç)
  new.sent_at      := now();             -- §12: yayım anı

  -- Numara yalnız kök belgeye (H3) ve bir kez. Anahtar new.tenant_id: service_role yolunda JWT yok.
  if new.amended_from is null and new.quote_no is null then
    v_gun := (now() at time zone 'Europe/Istanbul')::date;
    insert into public.quote_number_counters as c (tenant_id, gun, son_no)
         values (new.tenant_id, v_gun, 1)
    on conflict (tenant_id, gun) do update set son_no = c.son_no + 1
      returning c.son_no into v_sira;
    if v_sira > 9999 then
      raise exception 'REC-384: gunluk teklif numarasi tasti (% > 9999, gun %). Bicim genisletilmeli.', v_sira, v_gun
        using errcode = 'check_violation';
    end if;
    new.quote_no := 'TK-' || to_char(v_gun, 'YYYYMMDD') || '-' || lpad(v_sira::text, 4, '0');
  end if;

  return new;
end;
$$;


ALTER FUNCTION "public"."stamp_quote_published"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."submit_contact_message"("p_name" "text", "p_message" "text", "p_email" "text" DEFAULT NULL::"text", "p_phone" "text" DEFAULT NULL::"text", "p_company" "text" DEFAULT NULL::"text", "p_city" "text" DEFAULT NULL::"text", "p_application_area" "text" DEFAULT NULL::"text", "p_subject" "text" DEFAULT 'web-form'::"text", "p_consent" boolean DEFAULT false) RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_id uuid;
  v_kiraci uuid := public.jwt_tenant_id();
  v_ham text;
  v_basliklar jsonb;
  v_ip text;
  v_izin boolean;
  v_ad text := btrim(coalesce(p_name, ''));
  v_mesaj text := btrim(coalesce(p_message, ''));
  v_eposta text := nullif(btrim(coalesce(p_email, '')), '');
  v_telefon text := nullif(btrim(coalesce(p_phone, '')), '');
  v_firma text := nullif(btrim(coalesce(p_company, '')), '');
  v_sehir text := nullif(btrim(coalesce(p_city, '')), '');
  v_alan text := nullif(btrim(coalesce(p_application_area, '')), '');
  v_konu text := coalesce(nullif(btrim(coalesce(p_subject, '')), ''), 'web-form');
begin
  -- Doğrulama sayaçtan ÖNCE: geçersiz istek kova yemez.
  if v_ad = '' then
    raise exception 'ad zorunlu' using errcode = '22023';
  end if;
  if v_mesaj = '' then
    raise exception 'mesaj zorunlu' using errcode = '22023';
  end if;
  if v_eposta is null and v_telefon is null then
    raise exception 'e-posta ya da telefon zorunlu' using errcode = '22023';
  end if;
  if p_consent is not true then
    raise exception 'kvkk rizasi zorunlu' using errcode = '22023';
  end if;
  if char_length(v_ad) > 120
     or char_length(coalesce(v_eposta, '')) > 254
     or char_length(coalesce(v_telefon, '')) > 32
     or char_length(coalesce(v_firma, '')) > 200
     or char_length(coalesce(v_sehir, '')) > 100
     or char_length(coalesce(v_alan, '')) > 100
     or char_length(v_konu) > 200
     or char_length(v_mesaj) > 5000 then
    raise exception 'alan uzunlugu siniri asildi' using errcode = '22001';
  end if;

  -- İstemci IP'si: cf-connecting-ip → x-forwarded-for'un SON öğesi. Boş ya da bozuk başlık güvenle atlanır.
  -- x-real-ip KULLANILMAZ: Supabase vekilinin onu ezdiği ölçülmedi, istemci yazabilir (güvenlik taraması 12 Aralık 2026).
  v_ham := nullif(current_setting('request.headers', true), '');
  if v_ham is not null and pg_catalog.pg_input_is_valid(v_ham, 'jsonb') then
    v_basliklar := v_ham::jsonb;
    v_ip := nullif(btrim(v_basliklar ->> 'cf-connecting-ip'), '');
    if v_ip is null then
      v_ip := nullif(btrim(pg_catalog.split_part(coalesce(v_basliklar ->> 'x-forwarded-for', ''), ',', -1)), '');
    end if;
  end if;
  v_ip := left(coalesce(v_ip, 'bilinmeyen'), 64);

  select r.allowed into v_izin
  from public.bump_rate_limit('iletisim:' || pg_catalog.md5(v_kiraci::text || ':' || v_ip), 5, 600) r;
  if v_izin is not true then
    raise exception 'cok fazla istek, lutfen biraz sonra tekrar deneyin' using errcode = 'PT429';
  end if;

  insert into public.contact_messages (
    tenant_id, name, email, phone, company, subject, message,
    city, application_area, kvkk_consent, consent_at
  ) values (
    v_kiraci, v_ad, v_eposta, v_telefon, v_firma, v_konu, v_mesaj,
    v_sehir, v_alan, true, pg_catalog.now()
  )
  returning id into v_id;

  return v_id;
end;
$$;


ALTER FUNCTION "public"."submit_contact_message"("p_name" "text", "p_message" "text", "p_email" "text", "p_phone" "text", "p_company" "text", "p_city" "text", "p_application_area" "text", "p_subject" "text", "p_consent" boolean) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."submit_contact_message"("p_name" "text", "p_message" "text", "p_email" "text", "p_phone" "text", "p_company" "text", "p_city" "text", "p_application_area" "text", "p_subject" "text", "p_consent" boolean) IS 'Müşteri-yüzü iletişim/talep formunun tek yazma kapısı (form-submission-standard §6). Uzunluk 22001 (400), hız sınırı IP başına 5/600 sn PT429 (429), kiracı jwt_tenant_id(). Tarayıcıdan anon istemciyle çağrılır. ALT-276 ERP-0.';



CREATE OR REPLACE FUNCTION "public"."teklif_kabul_belirtec_ver"("p_tenant_id" "uuid", "p_quote_id" "uuid", "p_belirtec_ozeti" "text", "p_son_kullanma" timestamp with time zone) RETURNS "text"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public', 'pg_temp'
    AS $_$
declare
  q public.venthub_quotes%rowtype;
  v_onceki integer;
  v_yanlis integer;
  v_gonderim integer;
  v_son timestamptz;
  v_kilit boolean;
begin
  if p_tenant_id is null or p_quote_id is null or p_belirtec_ozeti is null or p_belirtec_ozeti !~ '^[0-9a-f]{64}$'
     or p_son_kullanma is null or p_son_kullanma <= now() then
    return 'girdi_gecersiz';
  end if;
  select * into q from public.venthub_quotes where id = p_quote_id and tenant_id = p_tenant_id for update;
  if not found then
    return 'teklif_yok';
  end if;
  if exists (select 1 from public.teklif_kabul_kaniti k
              where k.quote_id = q.id and k.tenant_id = q.tenant_id and k.revision_no = q.revision_no and k.eylem in ('kabul', 'ret')) then
    return 'karar_verilmis';
  end if;
  if q.status <> 'quoted' or q.superseded_by is not null or public.teklif_suresi_doldu(q.valid_until) or p_son_kullanma > q.valid_until then
    return 'teklif_kapali';
  end if;
  select count(*), coalesce(max(b.yanlis_deneme), 0), coalesce(max(b.gonderim_sayisi), 0), max(b.son_gonderim),
         coalesce(bool_or(b.iptal_neden = 'deneme_siniri'), false)
    into v_onceki, v_yanlis, v_gonderim, v_son, v_kilit
    from public.teklif_kabul_belirteci b
   where b.quote_id = q.id and b.tenant_id = q.tenant_id and b.revision_no = q.revision_no;
  if v_onceki >= public.teklif_kabul_sinir('belirtec_en_cok') then  -- [KAPI:tavan]
    return 'sinir';
  end if;
  if v_kilit or v_yanlis >= public.teklif_kabul_sinir('yanlis_esik') then  -- [KAPI:kilitli]
    return 'kilitli';
  end if;
  update public.teklif_kabul_belirteci
     set iptal_at = clock_timestamp(), iptal_neden = 'yenilendi'
   where quote_id = q.id and revision_no = q.revision_no and iptal_at is null;
  insert into public.teklif_kabul_belirteci (tenant_id, quote_id, revision_no, belirtec_ozeti, son_kullanma, yanlis_deneme, gonderim_sayisi, son_gonderim, yenileme_sayisi)
  values (q.tenant_id, q.id, q.revision_no, p_belirtec_ozeti, p_son_kullanma, v_yanlis, v_gonderim, v_son, v_onceki);  -- [KAPI:devir]
  return 'tamam';
end
$_$;


ALTER FUNCTION "public"."teklif_kabul_belirtec_ver"("p_tenant_id" "uuid", "p_quote_id" "uuid", "p_belirtec_ozeti" "text", "p_son_kullanma" timestamp with time zone) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."teklif_kabul_eylem_kaydet"("p_tenant_id" "uuid", "p_eylem" "text", "p_belirtec_ozeti" "text", "p_kod_ozeti" "text", "p_istek_ip" "inet", "p_gorulen_revizyon" integer, "p_gorulen_toplam" numeric, "p_ad" "text" DEFAULT NULL::"text", "p_unvan" "text" DEFAULT NULL::"text", "p_onaylar" "jsonb" DEFAULT NULL::"jsonb", "p_beyan_surumu" "text" DEFAULT NULL::"text", "p_beyan_ozeti" "text" DEFAULT NULL::"text", "p_metin" "text" DEFAULT NULL::"text") RETURNS TABLE("sonuc" "text", "guncel_toplam" numeric, "para_birimi" "text")
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public', 'pg_temp'
    AS $_$
declare
  b public.teklif_kabul_belirteci%rowtype;
  q public.venthub_quotes%rowtype;
  k public.teklif_kabul_kod%rowtype;
  v_kod text;
  v_ayar jsonb;
  v_esik numeric;
  v_esik_para text;
  v_teyit boolean := false;
  v_ozet text;
  v_kanit uuid;
  v_damga timestamptz := clock_timestamp();
begin
  if p_tenant_id is null or p_eylem is null or p_eylem not in ('kabul', 'ret', 'istek') or p_belirtec_ozeti is null or p_belirtec_ozeti !~ '^[0-9a-f]{64}$'
     or p_kod_ozeti is null or p_kod_ozeti !~ '^[0-9a-f]{64}$' or p_gorulen_revizyon is null or p_gorulen_toplam is null then
    return query select 'girdi_gecersiz'::text, null::numeric, null::text;
    return;
  end if;
  -- İstek IP'si sunucudan gelir; geçersizse kabul REDDEDİLİR, yedek değer yoktur.
  if p_istek_ip is null then
    return query select 'ip_gecersiz'::text, null::numeric, null::text;
    return;
  end if;
  if p_metin is not null and char_length(p_metin) > 4000 then
    return query select 'girdi_gecersiz'::text, null::numeric, null::text;
    return;
  end if;
  if p_eylem = 'kabul' and (p_ad is null or btrim(p_ad) = '' or char_length(p_ad) > 200 or char_length(coalesce(p_unvan, '')) > 200
       or p_onaylar is null or jsonb_typeof(p_onaylar) <> 'object' or octet_length(p_onaylar::text) > 2000
       or p_beyan_surumu is null or btrim(p_beyan_surumu) = '' or char_length(p_beyan_surumu) > 64
       or p_beyan_ozeti is null or p_beyan_ozeti !~ '^[0-9a-f]{64}$') then
    return query select 'girdi_gecersiz'::text, null::numeric, null::text;
    return;
  end if;
  if p_eylem = 'istek' and (p_metin is null or btrim(p_metin) = '') then
    return query select 'girdi_gecersiz'::text, null::numeric, null::text;
    return;
  end if;

  select * into b from public.teklif_kabul_belirteci where belirtec_ozeti = p_belirtec_ozeti;
  if not found or b.tenant_id is distinct from p_tenant_id then
    return query select 'belirtec_yok'::text, null::numeric, null::text;
    return;
  end if;
  -- kilit sırası: önce teklif, sonra belirteç
  select * into q from public.venthub_quotes where id = b.quote_id and tenant_id = b.tenant_id for update;
  select * into b from public.teklif_kabul_belirteci where id = b.id for update;
  if found and b.iptal_neden = 'kullanildi' then  -- [KAPI:kullanildi]
    return query select 'karar_verilmis'::text, null::numeric, null::text;
    return;
  end if;
  if not found or b.iptal_at is not null or b.son_kullanma <= now() then
    return query select 'belirtec_yok'::text, null::numeric, null::text;
    return;
  end if;
  if q.id is null or q.status <> 'quoted' or q.superseded_by is not null or public.teklif_suresi_doldu(q.valid_until)
     or q.revision_no is distinct from b.revision_no then
    return query select 'teklif_kapali'::text, null::numeric, null::text;
    return;
  end if;
  if p_eylem in ('kabul', 'ret') and exists (
       select 1 from public.teklif_kabul_kaniti x
        where x.quote_id = q.id and x.tenant_id = q.tenant_id and x.revision_no = q.revision_no and x.eylem in ('kabul', 'ret')) then
    return query select 'karar_verilmis'::text, null::numeric, null::text;
    return;
  end if;

  v_kod := public.teklif_kabul_kod_kontrol(b.id, p_eylem, p_kod_ozeti);
  if v_kod <> 'tamam' then
    return query select v_kod, null::numeric, null::text;
    return;
  end if;

  -- 409: müşterinin gördüğü sürüm ve KDV hariç toplam kayıtla aynı olmalı; tutar istemciden ALINMAZ, yalnız karşılaştırılır.
  if p_gorulen_revizyon is distinct from q.revision_no or p_gorulen_toplam is distinct from q.total_amount then
    return query select 'surum_uyusmadi'::text, q.total_amount, q.currency::text;
    return;
  end if;
  if p_eylem = 'kabul' and q.buyer_kind is null then
    return query select 'alici_turu_yok'::text, null::numeric, null::text;
    return;
  end if;
  -- Tüketicide ön bilgilendirme ve mesafeli satış onayı ikisi de açık true olmadan kabul yazılmaz (kanıt tablosu CHECK'i aynı kuralı taşır).
  -- coalesce şart: eksik anahtar NULL üretir, NULL ne `not` ne CHECK tarafından reddedilir.
  if p_eylem = 'kabul' and q.buyer_kind = 'tuketici'
     and not coalesce((p_onaylar -> 'onBilgi') = 'true'::jsonb and (p_onaylar -> 'mesafeli') = 'true'::jsonb, false) then
    return query select 'girdi_gecersiz'::text, null::numeric, null::text;
    return;
  end if;

  -- Yüksek tutar ek teyit: değer KARAR BEKLİYOR; tanımsız ya da para birimi uyuşmazsa FAIL-CLOSED (kabul beklemede kalır).
  if p_eylem = 'kabul' then
    select deger into v_ayar from public.firma_ayar where tenant_id = q.tenant_id and alan = 'teklif';
    v_esik := case when jsonb_typeof(v_ayar -> 'kabul_ek_teyit_esigi') = 'number' then (v_ayar ->> 'kabul_ek_teyit_esigi')::numeric end;
    v_esik_para := case when jsonb_typeof(v_ayar -> 'kabul_ek_teyit_para_birimi') = 'string' then v_ayar ->> 'kabul_ek_teyit_para_birimi' end;
    v_teyit := v_esik is null or v_esik_para is null or v_esik_para is distinct from q.currency::text or q.total_amount is null or q.total_amount > v_esik;
  end if;

  -- Kalem + toplam özeti: sunucu hesaplar (istemci özeti kanıt değildir).
  select encode(sha256(convert_to(
           coalesce(string_agg(format('%s|%s|%s|%s|%s|%s', coalesce(i.line_no, 0), i.product_id, i.product_name, i.qty, i.unit_price, coalesce(i.discount_rate, 0)),
                               E'\n' order by coalesce(i.line_no, 0), i.id), '')
           || E'\n' || coalesce(q.total_amount::text, '') || '|' || coalesce(q.currency::text, ''), 'UTF8')), 'hex')
    into v_ozet
    from public.venthub_quote_items i where i.quote_id = q.id;

  select * into k from public.teklif_kabul_kod where belirtec_id = b.id and amac = p_eylem;

  insert into public.teklif_kabul_kaniti (
    tenant_id, quote_id, revision_no, eylem, belirtec_id, sunucu_damgasi, istek_ip, kod_ozeti, kod_kanali, gonderilen_adres,
    ad, unvan, metin, onaylar, beyan_surumu, beyan_ozeti, kalem_ozeti, toplam_kdv_haric, para_birimi, buyer_kind, teyit_gerekli
  ) values (
    q.tenant_id, q.id, q.revision_no, p_eylem, b.id, v_damga, p_istek_ip, k.kod_ozeti, k.kanal, k.gonderilen_adres,
    case when p_eylem = 'kabul' then btrim(p_ad) else null end, case when p_eylem = 'kabul' then nullif(btrim(coalesce(p_unvan, '')), '') else null end,
    p_metin, case when p_eylem = 'kabul' then p_onaylar else null end, case when p_eylem = 'kabul' then p_beyan_surumu else null end,
    case when p_eylem = 'kabul' then p_beyan_ozeti else null end, v_ozet, q.total_amount, q.currency, q.buyer_kind, v_teyit
  )
  on conflict (quote_id, revision_no) where eylem in ('kabul', 'ret') do nothing
  returning id into v_kanit;
  if v_kanit is null and p_eylem in ('kabul', 'ret') then
    return query select 'karar_verilmis'::text, null::numeric, null::text;
    return;
  end if;

  delete from public.teklif_kabul_kod where id = k.id;

  if p_eylem = 'kabul' then
    update public.teklif_kabul_belirteci set iptal_at = v_damga, iptal_neden = 'kullanildi' where id = b.id;
    if v_teyit then
      return query select 'beklemede'::text, null::numeric, null::text;
      return;
    end if;
    update public.venthub_quotes
       set status = 'accepted', accepted_at = v_damga, accept_channel = 'link_code', accepted_revision_no = q.revision_no,
           accept_ip = p_istek_ip, accept_declaration_version = p_beyan_surumu
     where id = q.id and tenant_id = q.tenant_id and status = 'quoted';
  elsif p_eylem = 'ret' then
    update public.teklif_kabul_belirteci set iptal_at = v_damga, iptal_neden = 'kullanildi' where id = b.id;
    update public.venthub_quotes set status = 'rejected' where id = q.id and tenant_id = q.tenant_id and status = 'quoted';
  end if;
  return query select 'tamam'::text, null::numeric, null::text;
end
$_$;


ALTER FUNCTION "public"."teklif_kabul_eylem_kaydet"("p_tenant_id" "uuid", "p_eylem" "text", "p_belirtec_ozeti" "text", "p_kod_ozeti" "text", "p_istek_ip" "inet", "p_gorulen_revizyon" integer, "p_gorulen_toplam" numeric, "p_ad" "text", "p_unvan" "text", "p_onaylar" "jsonb", "p_beyan_surumu" "text", "p_beyan_ozeti" "text", "p_metin" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."teklif_kabul_kaniti_degismez"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
declare
  v_sahip name;
begin
  if tg_op = 'UPDATE' then
    select pg_get_userbyid(proowner) into v_sahip from pg_proc where oid = 'public.teklif_kabul_kaniti_maskele(uuid, uuid, text, uuid)'::regprocedure;
    -- [KAPI:degismez] yalnız maskeleme fonksiyonu (bayrak + işlevin sahibi), yalnız kişisel alanlar, yalnız bir kez
    if coalesce(current_setting('venthub.kanit_maske', true), '') = 'on'
       and current_user = v_sahip
       and old.maske_at is null and new.maske_at is not null
       and (new.id, new.tenant_id, new.quote_id, new.revision_no, new.eylem, new.belirtec_id, new.sunucu_damgasi, new.kod_ozeti,
            new.kod_kanali, new.onaylar, new.beyan_surumu, new.beyan_ozeti, new.kalem_ozeti, new.toplam_kdv_haric, new.para_birimi,
            new.buyer_kind, new.teyit_gerekli)
           is not distinct from
           (old.id, old.tenant_id, old.quote_id, old.revision_no, old.eylem, old.belirtec_id, old.sunucu_damgasi, old.kod_ozeti,
            old.kod_kanali, old.onaylar, old.beyan_surumu, old.beyan_ozeti, old.kalem_ozeti, old.toplam_kdv_haric, old.para_birimi,
            old.buyer_kind, old.teyit_gerekli) then
      return new;
    end if;
  end if;
  raise exception 'teklif kabul kaniti degismez (%): yalniz maskeleme fonksiyonu kisisel alanlari maskeleyebilir', tg_op
    using errcode = 'P0001';
end
$$;


ALTER FUNCTION "public"."teklif_kabul_kaniti_degismez"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."teklif_kabul_kaniti_maskele"("p_tenant_id" "uuid", "p_quote_id" "uuid", "p_neden" "text", "p_aktor" "uuid") RETURNS "text"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public', 'pg_temp'
    AS $$
declare
  q public.venthub_quotes%rowtype;
  v_say integer;
  v_kod integer;
  v_ip boolean := false;
begin
  if p_tenant_id is null or p_quote_id is null or p_aktor is null or p_neden is null or char_length(btrim(p_neden)) not between 3 and 500 then
    return 'girdi_gecersiz';
  end if;
  select * into q from public.venthub_quotes where id = p_quote_id and tenant_id = p_tenant_id for update;
  if not found then
    return 'teklif_yok';
  end if;
  if q.status = 'quoted' then  -- [KAPI:maske_durum]
    return 'maske_reddedildi';
  end if;
  -- kod satırları (gönderilen adres taşır) kanıt olsun olmasın silinir
  delete from public.teklif_kabul_kod c
   using public.teklif_kabul_belirteci b
   where c.belirtec_id = b.id and b.tenant_id = p_tenant_id and b.quote_id = p_quote_id;
  get diagnostics v_kod = row_count;
  perform set_config('venthub.kanit_maske', 'on', true);
  update public.teklif_kabul_kaniti
     set istek_ip = null, gonderilen_adres = null, ad = case when ad is null then null else 'maskelendi' end, unvan = null, metin = null,
         maske_at = clock_timestamp()
   where tenant_id = p_tenant_id and quote_id = p_quote_id and maske_at is null;
  get diagnostics v_say = row_count;
  perform set_config('venthub.kanit_maske', 'off', true);
  if v_say = 0 and v_kod = 0 then
    return 'maske_yok';
  end if;
  if q.accept_channel = 'link_code' and q.accept_ip is not null then
    update public.venthub_quotes set accept_ip = null where id = q.id and tenant_id = q.tenant_id;
    v_ip := true;
  end if;
  insert into public.admin_audit_log (actor, table_name, row_pk, action, before, after, comment, tenant_id)
  values (p_aktor, 'teklif_kabul_kaniti', p_quote_id::text, 'UPDATE', null,
          jsonb_build_object('maskelenen_kanit', v_say, 'silinen_kod', v_kod, 'accept_ip_temizlendi', v_ip), btrim(p_neden), p_tenant_id);
  return 'tamam';
end
$$;


ALTER FUNCTION "public"."teklif_kabul_kaniti_maskele"("p_tenant_id" "uuid", "p_quote_id" "uuid", "p_neden" "text", "p_aktor" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."teklif_kabul_kod_kontrol"("p_belirtec_id" "uuid", "p_amac" "text", "p_kod_ozeti" "text") RETURNS "text"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public', 'pg_temp'
    AS $$
declare
  k public.teklif_kabul_kod%rowtype;
begin
  select * into k from public.teklif_kabul_kod where belirtec_id = p_belirtec_id and amac = p_amac for update;
  if not found then
    return 'kod_yok';
  end if;
  if k.son_kullanma <= now() then
    return 'kod_sure';
  end if;
  if k.kod_ozeti is distinct from p_kod_ozeti then
    update public.teklif_kabul_belirteci b
       set yanlis_deneme = b.yanlis_deneme + 1,
           iptal_at = case when b.yanlis_deneme + 1 >= public.teklif_kabul_sinir('yanlis_esik') then clock_timestamp() else b.iptal_at end,
           iptal_neden = case when b.yanlis_deneme + 1 >= public.teklif_kabul_sinir('yanlis_esik') then 'deneme_siniri' else b.iptal_neden end
     where b.id = p_belirtec_id;
    return 'kod_yanlis';  -- [KAPI:return]
  end if;
  return 'tamam';
end
$$;


ALTER FUNCTION "public"."teklif_kabul_kod_kontrol"("p_belirtec_id" "uuid", "p_amac" "text", "p_kod_ozeti" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."teklif_kabul_kod_ver"("p_tenant_id" "uuid", "p_belirtec_ozeti" "text", "p_amac" "text", "p_kod_ozeti" "text", "p_kanal" "text") RETURNS TABLE("sonuc" "text", "adres" "text")
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public', 'pg_temp'
    AS $_$
declare
  b public.teklif_kabul_belirteci%rowtype;
  q public.venthub_quotes%rowtype;
  v_adres text;
begin
  if p_tenant_id is null or p_belirtec_ozeti is null or p_belirtec_ozeti !~ '^[0-9a-f]{64}$' or p_kod_ozeti is null or p_kod_ozeti !~ '^[0-9a-f]{64}$'
     or p_amac is null or p_amac not in ('kabul', 'ret', 'istek') or p_kanal is distinct from 'eposta' then
    return query select 'girdi_gecersiz'::text, null::text;
    return;
  end if;
  select * into b from public.teklif_kabul_belirteci where belirtec_ozeti = p_belirtec_ozeti;
  if not found or b.tenant_id is distinct from p_tenant_id then
    return query select 'belirtec_yok'::text, null::text;
    return;
  end if;
  -- kilit sırası: önce teklif, sonra belirteç
  select * into q from public.venthub_quotes where id = b.quote_id and tenant_id = b.tenant_id for update;
  select * into b from public.teklif_kabul_belirteci where id = b.id for update;
  if found and b.iptal_neden = 'kullanildi' then  -- [KAPI:kullanildi]
    return query select 'karar_verilmis'::text, null::text;
    return;
  end if;
  if not found or b.iptal_at is not null or b.son_kullanma <= now() then
    return query select 'belirtec_yok'::text, null::text;
    return;
  end if;
  if q.id is null then
    return query select 'teklif_kapali'::text, null::text;
    return;
  end if;
  if exists (select 1 from public.teklif_kabul_kaniti k
              where k.quote_id = q.id and k.tenant_id = q.tenant_id and k.revision_no = b.revision_no and k.eylem in ('kabul', 'ret')) then
    return query select 'karar_verilmis'::text, null::text;
    return;
  end if;
  if q.status <> 'quoted' or q.superseded_by is not null or q.revision_no is distinct from b.revision_no
     or public.teklif_suresi_doldu(q.valid_until) then
    return query select 'teklif_kapali'::text, null::text;
    return;
  end if;
  v_adres := q.contact_email;
  if v_adres is null or btrim(v_adres) = '' then
    return query select 'adres_yok'::text, null::text;
    return;
  end if;
  if b.gonderim_sayisi >= public.teklif_kabul_sinir('gonderim_en_cok') then
    return query select 'sinir'::text, null::text;
    return;
  end if;
  if b.son_gonderim is not null and clock_timestamp() - b.son_gonderim < make_interval(secs => public.teklif_kabul_sinir('gonderim_aralik_sn')) then
    return query select 'cok_sik'::text, null::text;
    return;
  end if;
  delete from public.teklif_kabul_kod where belirtec_id = b.id and amac = p_amac;
  insert into public.teklif_kabul_kod (tenant_id, belirtec_id, amac, kod_ozeti, kanal, gonderilen_adres, son_kullanma)
  values (b.tenant_id, b.id, p_amac, p_kod_ozeti, p_kanal, v_adres, clock_timestamp() + make_interval(secs => public.teklif_kabul_sinir('kod_omur_sn')));
  update public.teklif_kabul_belirteci
     set gonderim_sayisi = gonderim_sayisi + 1, son_gonderim = clock_timestamp()
   where id = b.id;
  return query select 'tamam'::text, v_adres;
end
$_$;


ALTER FUNCTION "public"."teklif_kabul_kod_ver"("p_tenant_id" "uuid", "p_belirtec_ozeti" "text", "p_amac" "text", "p_kod_ozeti" "text", "p_kanal" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."teklif_kabul_sinir"("p_ad" "text") RETURNS integer
    LANGUAGE "sql" IMMUTABLE
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
  select case p_ad
    when 'kod_omur_sn' then 600          -- eylemler.ts sözleşmesi: 10 dk
    when 'yanlis_esik' then 5            -- (teklif, revizyon) toplamı KÜMÜLATİF yanlış kod sayısı (belirteç yenilenince devredilir); eşikte belirteç iptal, revizyon kilitli
    when 'gonderim_en_cok' then 5        -- (teklif, revizyon) toplamı en çok kod gönderimi (belirteç yenilenince devredilir)
    when 'gonderim_aralik_sn' then 60    -- iki gönderim arası en az süre
    when 'belirtec_en_cok' then 5        -- (teklif, revizyon) başına en çok belirteç (ilk + yenilemeler); sayaçlar devredilir
  end
$$;


ALTER FUNCTION "public"."teklif_kabul_sinir"("p_ad" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."teklif_suresi_doldu"("p_valid_until" timestamp with time zone) RETURNS boolean
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
  select p_valid_until is null or p_valid_until < now()
$$;


ALTER FUNCTION "public"."teklif_suresi_doldu"("p_valid_until" timestamp with time zone) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."tg_arama_aile_kuyrukla"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
begin
  insert into public.search_reindex_queue (kapsam, ref_id)
  values ('aile', new.id)
  on conflict (kapsam, ref_id) do nothing;
  return null;
end;
$$;


ALTER FUNCTION "public"."tg_arama_aile_kuyrukla"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."tg_arama_kategori_kuyrukla"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
begin
  insert into public.search_reindex_queue (kapsam, ref_id)
  values ('kategori', new.id)
  on conflict (kapsam, ref_id) do nothing;
  return null;
end;
$$;


ALTER FUNCTION "public"."tg_arama_kategori_kuyrukla"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."tg_arama_metin_doldur"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
begin
  -- arama_normalize ile BİREBİR aynı ifade (tetik yardımcıya EXECUTE bağımlılığı taşımasın diye gömülü).
  new.arama_ek     := replace(translate(lower(translate(coalesce(new.search_body,''), 'İ', 'i')),
                                        'ıİşŞğĞüÜöÖçÇâîû', 'iisSgGuUoOcCaiu'), chr(775), '');
  new.arama_kelime := new.arama_ek;
  return new;
end;
$$;


ALTER FUNCTION "public"."tg_arama_metin_doldur"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."tg_arama_urun_tazele"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
begin
  perform public.arama_indeksi_tazele(array[new.id]);
  return null;  -- AFTER tetiği; dönüş değeri yok sayılır
end;
$$;


ALTER FUNCTION "public"."tg_arama_urun_tazele"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."tg_categories_set_level"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
begin
  if new.parent_id is null then
    new.level := 0;
  else
    select c.level + 1 into new.level from public.categories c where c.id = new.parent_id;
    if new.level is null then
      raise exception 'categories level guard: parent % bulunamadı', new.parent_id;
    end if;
  end if;
  return new;
end;
$$;


ALTER FUNCTION "public"."tg_categories_set_level"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."tg_set_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
begin
  new.updated_at := now();
  return new;
end;
$$;


ALTER FUNCTION "public"."tg_set_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."tg_url_takma_ad_yaz"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
declare
  v_sebep text := 'tetik: ' || tg_table_name || ' ' || to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
begin
  -- INSERT'te yalnız "canlı slug önceliği" silmeleri koşar (güvenlik incelemesi bulgu 6: eski adı X
  -- olan bir takma ad varken slug'ı X olan YENİ bir nesne eklenirse takma ad kalkmalı). Eski değer
  -- yazımları yalnız UPDATE'te; boş dize eski değer hiç yazılmaz (bulgu 3 — `eski_slug <> ''`
  -- kısıtına çarpıp admin UPDATE'ini düşürmesin; canlıda boş değer 0, ölçüldü 2026-09-23).
  if tg_table_name = 'products' then
    if tg_op = 'UPDATE' and nullif(old.slug, '') is not null and old.slug is distinct from new.slug then
      insert into public.url_takma_adlari (tenant_id, tur, dil, eski_slug, hedef_id, sebep)
      values (new.tenant_id, 'urun', '*', lower(old.slug), new.id, v_sebep)
      on conflict (tenant_id, tur, dil, eski_slug)
      do update set hedef_id = excluded.hedef_id, sebep = excluded.sebep, created_at = now();
    end if;
    if new.slug is not null then
      delete from public.url_takma_adlari
       where tenant_id = new.tenant_id and tur = 'urun' and dil = '*' and eski_slug = lower(new.slug);
    end if;

    if tg_op = 'UPDATE' and nullif(old.sku, '') is not null and old.sku is distinct from new.sku then
      insert into public.url_takma_adlari (tenant_id, tur, dil, eski_slug, hedef_id, sebep)
      values (new.tenant_id, 'sku', '*', lower(old.sku), new.id, v_sebep)
      on conflict (tenant_id, tur, dil, eski_slug)
      do update set hedef_id = excluded.hedef_id, sebep = excluded.sebep, created_at = now();
    end if;
    delete from public.url_takma_adlari
     where tenant_id = new.tenant_id and tur = 'sku' and dil = '*' and eski_slug = lower(new.sku);

  elsif tg_table_name = 'product_families' then
    if tg_op = 'UPDATE' and nullif(old.slug, '') is not null and old.slug is distinct from new.slug then
      insert into public.url_takma_adlari (tenant_id, tur, dil, eski_slug, hedef_id, sebep)
      values (new.tenant_id, 'aile', '*', lower(old.slug), new.id, v_sebep)
      on conflict (tenant_id, tur, dil, eski_slug)
      do update set hedef_id = excluded.hedef_id, sebep = excluded.sebep, created_at = now();
    end if;
    delete from public.url_takma_adlari
     where tenant_id = new.tenant_id and tur = 'aile' and dil = '*' and eski_slug = lower(new.slug);

  elsif tg_table_name = 'categories' then
    -- EN: kanonik `slug` (bugün 31/31 satırda metadata.slug.en ile eşit — ölçüldü 2026-09-23;
    -- ikisi ayrışırsa ikisinin eski değeri de kaydedilir).
    if tg_op = 'UPDATE' and nullif(old.slug, '') is not null and old.slug is distinct from new.slug then
      insert into public.url_takma_adlari (tenant_id, tur, dil, eski_slug, hedef_id, sebep)
      values (new.tenant_id, 'kategori', 'en', lower(old.slug), new.id, v_sebep)
      on conflict (tenant_id, tur, dil, eski_slug)
      do update set hedef_id = excluded.hedef_id, sebep = excluded.sebep, created_at = now();
    end if;
    if tg_op = 'UPDATE' and nullif(old.metadata -> 'slug' ->> 'en', '') is not null
       and (old.metadata -> 'slug' ->> 'en') is distinct from (new.metadata -> 'slug' ->> 'en')
       and lower(old.metadata -> 'slug' ->> 'en') is distinct from lower(old.slug) then
      insert into public.url_takma_adlari (tenant_id, tur, dil, eski_slug, hedef_id, sebep)
      values (new.tenant_id, 'kategori', 'en', lower(old.metadata -> 'slug' ->> 'en'), new.id, v_sebep)
      on conflict (tenant_id, tur, dil, eski_slug)
      do update set hedef_id = excluded.hedef_id, sebep = excluded.sebep, created_at = now();
    end if;
    if tg_op = 'UPDATE' and nullif(old.metadata -> 'slug' ->> 'tr', '') is not null
       and (old.metadata -> 'slug' ->> 'tr') is distinct from (new.metadata -> 'slug' ->> 'tr') then
      insert into public.url_takma_adlari (tenant_id, tur, dil, eski_slug, hedef_id, sebep)
      values (new.tenant_id, 'kategori', 'tr', lower(old.metadata -> 'slug' ->> 'tr'), new.id, v_sebep)
      on conflict (tenant_id, tur, dil, eski_slug)
      do update set hedef_id = excluded.hedef_id, sebep = excluded.sebep, created_at = now();
    end if;
    -- Canlı slug önceliği, iki dilde.
    delete from public.url_takma_adlari
     where tenant_id = new.tenant_id and tur = 'kategori'
       and ((dil = 'en' and eski_slug in (lower(new.slug), lower(coalesce(new.metadata -> 'slug' ->> 'en', ''))))
         or (dil = 'tr' and eski_slug = lower(coalesce(new.metadata -> 'slug' ->> 'tr', ''))));
  end if;

  -- ⛔EXCEPTION bloğu YOK — fail-closed, kasıtlı: takma ad yazılamıyorsa yeniden adlandırma da
  -- olmamalı; aksi hâlde eski adres sessizce 404'e düşer ve bunu hiçbir kapı görmez.
  return new;
end;
$$;


ALTER FUNCTION "public"."tg_url_takma_ad_yaz"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."tg_url_takma_ad_yaz"() IS 'REC-300 Faz 1-A: slug/SKU yeniden adlandırılınca eski değeri url_takma_adlari''na yazar; yeni değerle çakışan takma adı siler (canlı slug önceliği). SECURITY DEFINER: admin authenticated rolle düzenliyor, invoker yetkisi RLS''e takılıp UPDATE''i düşürürdü.';



CREATE OR REPLACE FUNCTION "public"."touch_product_prices_computed_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_catalog'
    AS $$
begin
  new.computed_at := now();
  return new;
end $$;


ALTER FUNCTION "public"."touch_product_prices_computed_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_inventory_settings"("p_default_low_stock_threshold" integer) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'auth'
    AS $$
begin
  -- Allow CI/MCP via service role; otherwise require admin user
  if auth.role() = 'service_role' then
    -- allowed
  elsif not public.is_user_admin(auth.uid()) then
    raise exception 'not authorized';
  end if;

  if exists (select 1 from public.inventory_settings) then
    update public.inventory_settings
      set default_low_stock_threshold = p_default_low_stock_threshold,
          updated_at = now()
      where id is true; -- explicit filter (single-row table)
  else
    insert into public.inventory_settings (id, default_low_stock_threshold)
    values (true, p_default_low_stock_threshold);
  end if;
end;
$$;


ALTER FUNCTION "public"."update_inventory_settings"("p_default_low_stock_threshold" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_inventory_thresholds"("p_default" integer, "p_reset_overrides" boolean DEFAULT false) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'auth'
    AS $$
begin
  -- Auth: allow service_role (CI/MCP), otherwise require admin user
  if auth.role() = 'service_role' then
    -- allowed
  elsif not public.is_user_admin(auth.uid()) then
    raise exception 'not authorized';
  end if;

  -- Upsert settings (single row)
  if exists (select 1 from public.inventory_settings) then
    update public.inventory_settings
      set default_low_stock_threshold = p_default,
          updated_at = now()
      where id is true;
  else
    insert into public.inventory_settings (id, default_low_stock_threshold) values (true, p_default);
  end if;

  if p_reset_overrides is true then
    -- Apply to all products: explicit WHERE using primary key list to satisfy safety checks
    update public.products
       set low_stock_threshold = null,
           low_stock_override = false
     where id in (select id from public.products);
  else
    -- Normalize: any override equal to new default is cleared
    update public.products
       set low_stock_threshold = null,
           low_stock_override = false
     where low_stock_override is true
       and low_stock_threshold is not null
       and low_stock_threshold = p_default;
  end if;
end;
$$;


ALTER FUNCTION "public"."update_inventory_thresholds"("p_default" integer, "p_reset_overrides" boolean) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_updated_at_column"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."update_updated_at_column"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_user_profiles_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."update_user_profiles_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."url_takma_ad_coz"("p_tur" "text", "p_dil" "text", "p_eski_slug" "text") RETURNS "uuid"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  select t.hedef_id
    from public.url_takma_adlari t
   where t.tenant_id = public.jwt_tenant_id()
     and t.tur = p_tur
     and t.dil in (p_dil, '*')
     and t.eski_slug = lower(p_eski_slug)
   order by (t.dil = p_dil) desc
   limit 1;
$$;


ALTER FUNCTION "public"."url_takma_ad_coz"("p_tur" "text", "p_dil" "text", "p_eski_slug" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."url_takma_ad_coz"("p_tur" "text", "p_dil" "text", "p_eski_slug" "text") IS 'REC-300 Faz 1-A: eski slug → hedef kimliği (yoksa NULL). Kiracı jwt_tenant_id() ile; tam liste dökmez. Hedef nesne çağıranın RLS''iyle ayrıca okunur.';



CREATE OR REPLACE FUNCTION "public"."url_takma_adlari_listele"() RETURNS TABLE("tenant_id" "uuid", "tur" "text", "dil" "text", "eski_slug" "text", "hedef_id" "uuid")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  select t.tenant_id, t.tur, t.dil, t.eski_slug, t.hedef_id
    from public.url_takma_adlari t
   where t.tenant_id = (select public.jwt_tenant_id())
   order by t.tur, t.dil, t.eski_slug;
$$;


ALTER FUNCTION "public"."url_takma_adlari_listele"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."url_takma_adlari_listele"() IS 'ALT-37e (karar 310): url_takma_adlari tablosunun kiracı süzgeçli, yalnız-okuma listesi (tenant_id, tur, dil, eski_slug, hedef_id). Kiracı jwt_tenant_id() ile; parametre almaz. Tabloya doğrudan erişim hâlâ YOK. Tüketici: src/lib/adres/haritaUret.ts (eski adres haritası üreteci).';



CREATE OR REPLACE FUNCTION "public"."user_invoice_profiles_ensure_single_default"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
    IF NEW.is_default = true THEN
        UPDATE public.user_invoice_profiles
        SET is_default = false
        WHERE user_id = NEW.user_id
        AND id != NEW.id
        AND is_default = true;
    END IF;
    RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."user_invoice_profiles_ensure_single_default"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."venthub_orders_monoton_durum"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
declare
  v_durum_izin constant jsonb := '{
    "pending":    ["confirmed", "cancelled"],
    "confirmed":  ["processing", "shipped", "cancelled"],
    "processing": ["shipped", "cancelled"],
    "shipped":    ["delivered", "cancelled"],
    "delivered":  [],
    "cancelled":  []
  }'::jsonb;
  v_odeme_izin constant jsonb := '{
    "pending":          ["paid", "failed"],
    "failed":           ["paid"],
    "paid":             ["partial_refunded", "refunded"],
    "partial_refunded": ["refunded"],
    "refunded":         []
  }'::jsonb;
  v_odeme_eski text := coalesce(old.payment_status, 'pending');
  v_odeme_yeni text := coalesce(new.payment_status, 'pending');
begin
  if new.status is distinct from old.status then
    if not coalesce((v_durum_izin -> old.status) ? new.status, false) then
      raise exception 'ALT131_MONOTON: siparis durumu % -> % gecisi yasak (siparis %)',
        old.status, new.status, old.id
        using errcode = 'VH409',
              hint = 'Siparis durumu yalniz ileri tasinabilir; iptal ve teslim son durumdur.';
    end if;
  end if;

  if v_odeme_yeni is distinct from v_odeme_eski then
    if not coalesce((v_odeme_izin -> v_odeme_eski) ? v_odeme_yeni, false) then
      raise exception 'ALT131_MONOTON: odeme durumu % -> % gecisi yasak (siparis %)',
        v_odeme_eski, v_odeme_yeni, old.id
        using errcode = 'VH409',
              hint = 'Odeme durumu yalniz ileri tasinabilir; iade yalniz odenmis siparise yazilir.';
    end if;
  end if;

  return new;
end;
$$;


ALTER FUNCTION "public"."venthub_orders_monoton_durum"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."venthub_orders_monoton_durum"() IS 'ALT-131: venthub_orders.status ve payment_status yalniz izin tablosundaki ileri gecislerle degisir; ihlal SQLSTATE VH409. Tablo: migration 20261103120000.';



CREATE OR REPLACE FUNCTION "public"."vitrin_fiyat"("p_model_idleri" "uuid"[]) RETURNS TABLE("model_id" "uuid", "net" numeric, "brut" numeric, "para_birimi" "text", "kdv_orani" numeric, "liste_id" "uuid")
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  -- KİRACI: jwt_tenant_id() oturum claim'i yoksa (service_role çağrısı dahil) GÖMÜLÜ VARSAYILAN kiracıya düşer; bu bilerek böyledir.
  -- Dönen satır yalnız o kiracının modelidir; sunucu başka kiracıdaysa satır dönmez (çağıran bunu URUN_SATILAMAZ sayar).
  -- organizations.tier_level -> liste eşlemesi kararlaşmadığı için oturumlu dal da STANDART liste döner (anon ile aynı).
  return query select * from public.vitrin_fiyat_kiraci(public.jwt_tenant_id(), p_model_idleri);
end;
$$;


ALTER FUNCTION "public"."vitrin_fiyat"("p_model_idleri" "uuid"[]) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."vitrin_fiyat"("p_model_idleri" "uuid"[]) IS 'Görünür fiyatın TEK yolu (taslak §2). Parametre p_model_idleri (en çok 100). Model başına EN ÇOK BİR satır {model_id, net, brut, para_birimi, kdv_orani, liste_id}; yalnız TRY + standart liste + aktif/geçerli; satış kipi satis_kipi_oku(); teklif modu, yayında olmayan, kip kapalı, fiyatsız model için SATIR DÖNMEZ. Kiracı jwt_tenant_id() (claim yoksa gömülü varsayılan). anon/authenticated/service_role EXECUTE: KASITLI (vitrin okuması). STS-86 Y2.';



CREATE OR REPLACE FUNCTION "public"."vitrin_fiyat_kiraci"("p_tenant_id" "uuid", "p_model_idleri" "uuid"[]) RETURNS TABLE("model_id" "uuid", "net" numeric, "brut" numeric, "para_birimi" "text", "kdv_orani" numeric, "liste_id" "uuid")
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
#variable_conflict use_column
begin
  if p_tenant_id is null then
    raise exception 'vitrin_fiyat_kiraci: kiraci zorunlu' using errcode = '22023';
  end if;
  if p_model_idleri is null or cardinality(p_model_idleri) = 0 then
    return;
  end if;
  if cardinality(p_model_idleri) > 100 then
    raise exception 'vitrin_fiyat: en cok 100 model kimligi istenebilir (istenen: %)', cardinality(p_model_idleri) using errcode = '22023';
  end if;
  -- Satış kipi kapalıysa hiçbir model için fiyat dönmez.
  if coalesce((public.satis_kipi_oku() ->> 'acik')::boolean, false) is not true then
    return;
  end if;
  return query
    select s.mid, s.net, s.brut, s.para, s.kdv, s.lid
      from (
        select distinct on (m.id) m.id as mid, f.net, f.brut, f.para_birimi as para, f.kdv_orani as kdv, l.id as lid
          from unnest(p_model_idleri) as u (id)
          join public.katalog_model m on m.id = u.id and m.tenant_id = p_tenant_id
          -- O2: seri zinciri RLS modeliyle (katalog_aile_okuma_yayinda, katalog_model_okuma_yayinda) AYNI okunur: aile, kategori, marka ve (varsa) üst aile yayında
          join public.katalog_aile a on a.id = m.aile_id and a.tenant_id = m.tenant_id and a.durum = 'yayinda'
          join public.katalog_kategori kt on kt.id = a.kategori_id and kt.tenant_id = a.tenant_id and kt.durum = 'yayinda'
          join public.katalog_marka mk on mk.id = a.marka_id and mk.tenant_id = a.tenant_id and mk.durum = 'yayinda'
          join public.katalog_model_fiyat f on f.model_id = m.id and f.tenant_id = m.tenant_id
          join public.katalog_fiyat_listesi l on l.id = f.liste_id and l.tenant_id = m.tenant_id
         where m.durum = 'yayinda'
           and (a.ust_aile_id is null or exists (
                 select 1 from public.katalog_ust_aile ua
                  where ua.tenant_id = a.tenant_id and ua.marka_id = a.marka_id and ua.id = a.ust_aile_id and ua.durum = 'yayinda'))
           and m.teklif_modu = false
           and f.durum = 'yayinda'
           and f.para_birimi = 'TRY'
           and f.net > 0
           and f.gecerli_bas <= now()
           and (f.gecerli_bit is null or f.gecerli_bit > now())
           and l.kod = 'standart'
           and l.aktif
           and l.durum = 'yayinda'
           and l.para_birimi = 'TRY'
           and (l.gecerli_bas is null or l.gecerli_bas <= now())
           and (l.gecerli_bit is null or l.gecerli_bit > now())
         order by m.id, f.gecerli_bas desc, f.id
      ) s;
end;
$$;


ALTER FUNCTION "public"."vitrin_fiyat_kiraci"("p_tenant_id" "uuid", "p_model_idleri" "uuid"[]) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."vitrin_fiyat_kiraci"("p_tenant_id" "uuid", "p_model_idleri" "uuid"[]) IS 'vitrin_fiyat çekirdeği: kiracı AÇIK parametredir (claim okumaz). Yalnız iç çağrı (misafir_siparis_olustur ve vitrin_fiyat); hiçbir istemci rolüne EXECUTE yok. STS-86 Y2.';



CREATE OR REPLACE FUNCTION "public"."webhook_olay_tuket"("p_zaman" "text", "p_govde" "text", "p_imza" "text") RETURNS "text"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public', 'vault'
    AS $_$
DECLARE
  v_secret text;
  v_beklenen text;
  v_olay text;
  v_eklenen integer;
BEGIN
  SELECT decrypted_secret INTO v_secret
  FROM vault.decrypted_secrets
  WHERE name = 'supabase_webhook_secret'
  LIMIT 1;
  IF v_secret IS NULL OR v_secret = '' THEN
    RETURN 'yapilandirma';
  END IF;

  IF p_zaman IS NULL OR p_zaman !~ '^[0-9]{9,12}$' THEN
    RETURN 'bayat';
  END IF;
  IF abs(extract(epoch FROM clock_timestamp()) - p_zaman::bigint) > 300 THEN
    RETURN 'bayat';
  END IF;

  IF p_govde IS NULL OR p_imza IS NULL THEN
    RETURN 'gecersiz';
  END IF;
  v_beklenen := encode(extensions.hmac(p_zaman || '.' || p_govde, v_secret, 'sha256'), 'hex');
  IF lower(p_imza) <> v_beklenen THEN
    RETURN 'gecersiz';
  END IF;

  -- Gövde imzalı, yani tetiğin ürettiği jsonb metnidir; yine de biçim doğrulanır.
  BEGIN
    v_olay := p_govde::jsonb ->> 'event_id';
  EXCEPTION WHEN others THEN
    RETURN 'gecersiz';
  END;
  IF v_olay IS NULL OR v_olay !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN 'gecersiz';
  END IF;

  DELETE FROM public.webhook_olaylari WHERE alindi < now() - interval '1 hour';

  INSERT INTO public.webhook_olaylari (olay_kimligi) VALUES (v_olay::uuid)
  ON CONFLICT (olay_kimligi) DO NOTHING;
  GET DIAGNOSTICS v_eklenen = ROW_COUNT;
  IF v_eklenen = 1 THEN
    RETURN 'yeni';
  END IF;
  RETURN 'tekrar';
END;
$_$;


ALTER FUNCTION "public"."webhook_olay_tuket"("p_zaman" "text", "p_govde" "text", "p_imza" "text") OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "archive_pre_kademe2"."cart_items" (
    "id" "uuid",
    "cart_id" "uuid",
    "product_id" "uuid",
    "quantity" integer,
    "unit_price" numeric(10,2),
    "created_at" timestamp with time zone,
    "updated_at" timestamp with time zone,
    "price_list_id" "uuid",
    "tenant_id" "uuid"
);


ALTER TABLE "archive_pre_kademe2"."cart_items" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "archive_pre_kademe2"."inventory_movements" (
    "id" "uuid",
    "product_id" "uuid",
    "order_id" "uuid",
    "delta" integer,
    "reason" "text",
    "created_at" timestamp with time zone,
    "batch_id" "uuid",
    "original_movement_id" "uuid",
    "reversed_by_movement_id" "uuid",
    "undo_by_user_id" "uuid",
    "undo_at" timestamp with time zone,
    "tenant_id" "uuid"
);


ALTER TABLE "archive_pre_kademe2"."inventory_movements" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "archive_pre_kademe2"."payment_transactions" (
    "id" "uuid",
    "transaction_id" "text",
    "order_id" "uuid",
    "user_id" "uuid",
    "amount" numeric(10,2),
    "currency" "text",
    "status" "text",
    "payment_method" "text",
    "provider_response" "jsonb",
    "created_at" timestamp with time zone,
    "updated_at" timestamp with time zone
);


ALTER TABLE "archive_pre_kademe2"."payment_transactions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "archive_pre_kademe2"."product_images" (
    "id" "uuid",
    "product_id" "uuid",
    "path" "text",
    "alt" "text",
    "sort_order" integer,
    "created_at" timestamp with time zone
);


ALTER TABLE "archive_pre_kademe2"."product_images" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "archive_pre_kademe2"."product_prices" (
    "id" "uuid",
    "product_id" "uuid",
    "price_list_id" "uuid",
    "base_price" numeric(10,2),
    "sale_price" numeric(10,2),
    "discount_percentage" numeric(5,2),
    "is_active" boolean,
    "valid_from" timestamp with time zone,
    "valid_until" timestamp with time zone,
    "created_at" timestamp with time zone,
    "updated_at" timestamp with time zone,
    "tenant_id" "uuid"
);


ALTER TABLE "archive_pre_kademe2"."product_prices" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "archive_pre_kademe2"."products" (
    "id" "uuid",
    "name" "text",
    "brand" "text",
    "price" numeric(10,2),
    "sku" "text",
    "category_id" "uuid",
    "subcategory_id" "uuid",
    "status" "text",
    "is_featured" boolean,
    "description" "text",
    "technical_specs" "jsonb",
    "image_url" "text",
    "stock_qty" integer,
    "low_stock_threshold" integer,
    "airflow_capacity" numeric(10,2),
    "noise_level" numeric(5,2),
    "pressure_rating" numeric(10,2),
    "created_at" timestamp with time zone,
    "updated_at" timestamp with time zone,
    "low_stock_override" boolean,
    "purchase_price" numeric(12,2),
    "slug" "text",
    "meta_title" "text",
    "meta_description" "text",
    "model_code" "text",
    "warehouse_location" "text",
    "supplier_name" "text",
    "is_category_manual" boolean
);


ALTER TABLE "archive_pre_kademe2"."products" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "archive_pre_kademe2"."project_items" (
    "id" "uuid",
    "project_id" "uuid",
    "product_id" "uuid",
    "quantity" integer,
    "notes" "text",
    "created_at" timestamp with time zone,
    "updated_at" timestamp with time zone
);


ALTER TABLE "archive_pre_kademe2"."project_items" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "archive_pre_kademe2"."shopping_carts" (
    "id" "uuid",
    "user_id" "uuid",
    "created_at" timestamp with time zone,
    "updated_at" timestamp with time zone,
    "tenant_id" "uuid"
);


ALTER TABLE "archive_pre_kademe2"."shopping_carts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "archive_pre_kademe2"."venthub_order_items" (
    "id" "uuid",
    "order_id" "uuid",
    "product_id" "uuid",
    "product_name" "text",
    "product_sku" "text",
    "product_brand" "text",
    "unit_price" numeric(10,2),
    "quantity" integer,
    "total_price" numeric(10,2),
    "product_snapshot" "jsonb",
    "created_at" timestamp with time zone,
    "price_at_time" numeric(10,2),
    "product_image_url" "text",
    "unit_price_snapshot" numeric(10,2),
    "price_list_id_snapshot" "uuid",
    "product_name_snapshot" "text",
    "product_sku_snapshot" "text",
    "tax_rate_snapshot" numeric,
    "tenant_id" "uuid"
);


ALTER TABLE "archive_pre_kademe2"."venthub_order_items" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "archive_pre_kademe2"."venthub_orders" (
    "id" "uuid",
    "order_number" "text",
    "user_id" "uuid",
    "status" "text",
    "total_amount" numeric(10,2),
    "shipping_method" "text",
    "shipping_address" "jsonb",
    "billing_address" "jsonb",
    "invoice_profile" "jsonb",
    "payment_method" "text",
    "payment_status" "text",
    "conversation_id" "text",
    "shipping_carrier" "text",
    "shipping_tracking_number" "text",
    "shipped_at" timestamp with time zone,
    "delivered_at" timestamp with time zone,
    "created_at" timestamp with time zone,
    "updated_at" timestamp with time zone,
    "customer_name" "text",
    "customer_email" "text",
    "carrier" "text",
    "tracking_url" "text",
    "subtotal_snapshot" numeric(10,2),
    "legal_consents" "jsonb",
    "invoice_type" "text",
    "invoice_info" "jsonb",
    "payment_token" "text",
    "customer_phone" "text",
    "tracking_number" "text",
    "payment_debug" "jsonb",
    "coupon_code" "text",
    "coupon_discount" numeric,
    "locale" "text",
    "tenant_id" "uuid"
);


ALTER TABLE "archive_pre_kademe2"."venthub_orders" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "archive_pre_kademe2"."venthub_returns" (
    "id" "uuid",
    "user_id" "uuid",
    "order_id" "uuid",
    "status" "text",
    "reason" "text",
    "description" "text",
    "refund_amount" numeric(10,2),
    "admin_notes" "text",
    "requested_at" timestamp with time zone,
    "approved_at" timestamp with time zone,
    "processed_at" timestamp with time zone,
    "completed_at" timestamp with time zone,
    "created_at" timestamp with time zone,
    "updated_at" timestamp with time zone,
    "tenant_id" "uuid"
);


ALTER TABLE "archive_pre_kademe2"."venthub_returns" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."_migration_ledger" (
    "name" "text" NOT NULL,
    "applied_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."_migration_ledger" OWNER TO "postgres";


COMMENT ON TABLE "public"."_migration_ledger" IS 'RLS açık, istemci erişimi yok; yalnız service_role ve SECURITY DEFINER fonksiyonlar (ALT-135). Migration defteri: supabase-migrate.yml postgres rolüyle yazar.';



CREATE TABLE IF NOT EXISTS "public"."admin_audit_log" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "actor" "uuid" DEFAULT "auth"."uid"(),
    "table_name" "text" NOT NULL,
    "row_pk" "text",
    "action" "text" NOT NULL,
    "before" "jsonb",
    "after" "jsonb",
    "comment" "text",
    "tenant_id" "uuid" DEFAULT 'd3b07384-d113-495f-a558-8c38634e0000'::"uuid" NOT NULL,
    "cagiran_kaynak" "text"
);


ALTER TABLE "public"."admin_audit_log" OWNER TO "postgres";


COMMENT ON TABLE "public"."admin_audit_log" IS '@graphql({"disabled": true})';



COMMENT ON COLUMN "public"."admin_audit_log"."cagiran_kaynak" IS 'Katalog yazımının çağıranı (panel, katalog_betigi, unopim_paketi); katalog_yukle işlem-yerel ayarından. Diğer tablolarda NULL. KANIT DEĞİL, atıf yardımıdır. ALT-245 M2.';



CREATE TABLE IF NOT EXISTS "public"."user_profiles" (
    "id" "uuid" NOT NULL,
    "role" character varying(20) DEFAULT 'user'::character varying NOT NULL,
    "full_name" "text",
    "phone" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "organization_id" "uuid",
    "tenant_id" "uuid" DEFAULT 'd3b07384-d113-495f-a558-8c38634e0000'::"uuid" NOT NULL,
    CONSTRAINT "user_profiles_role_check" CHECK ((("role")::"text" = ANY ((ARRAY['super_admin'::character varying, 'admin'::character varying, 'moderator'::character varying, 'warehouse'::character varying, 'sales'::character varying, 'viewer'::character varying, 'user'::character varying])::"text"[])))
);


ALTER TABLE "public"."user_profiles" OWNER TO "postgres";


COMMENT ON TABLE "public"."user_profiles" IS 'Kullanıcı profilleri ve rolleri | @graphql({"disabled": true})';



COMMENT ON COLUMN "public"."user_profiles"."role" IS 'Kullanıcı rolü: user, admin, moderator';



CREATE OR REPLACE VIEW "public"."admin_users" WITH ("security_invoker"='on') AS
 SELECT "u"."id",
    "u"."email",
    "up"."full_name",
    "up"."phone",
    "up"."role",
    "up"."created_at",
    "up"."updated_at"
   FROM ("auth"."users" "u"
     LEFT JOIN "public"."user_profiles" "up" ON (("u"."id" = "up"."id")))
  WHERE (("up"."role")::"text" = ANY ((ARRAY['admin'::character varying, 'moderator'::character varying])::"text"[]))
  ORDER BY "up"."created_at" DESC;


ALTER VIEW "public"."admin_users" OWNER TO "postgres";


COMMENT ON VIEW "public"."admin_users" IS 'Admin ve moderatör kullanıcıları listesi | @graphql({"disabled": true})';



CREATE TABLE IF NOT EXISTS "public"."brands" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" DEFAULT "public"."jwt_tenant_id"() NOT NULL,
    "name" "text" NOT NULL,
    "slug" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."brands" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."cari" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "kod" "text" NOT NULL,
    "tur" "text" DEFAULT 'tuzel'::"text" NOT NULL,
    "unvan" "text" NOT NULL,
    "kisa_ad" "text",
    "vergi_dairesi" "text",
    "vergi_no" "text",
    "efatura" boolean DEFAULT false NOT NULL,
    "senaryo" "text" DEFAULT 'ticari'::"text" NOT NULL,
    "e_irsaliye" boolean DEFAULT false NOT NULL,
    "bayi" boolean DEFAULT false NOT NULL,
    "sektor" "text",
    "web" "text",
    "ana_cari_id" "uuid",
    "kanal" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "teslim" "text",
    "uyari" "text",
    "roller" "text"[] DEFAULT '{musteri}'::"text"[] NOT NULL,
    "grup" "text",
    "para" "text" DEFAULT 'TRY'::"text" NOT NULL,
    "sorumlu_id" "uuid",
    "etiket" "text",
    "aciklama" "text",
    "pasif" boolean DEFAULT false NOT NULL,
    "fatura_unvan" "text",
    "fatura_eposta" "text",
    "fatura_etiket" "text",
    "kullanici_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "cari_ana_cari_ck" CHECK (("ana_cari_id" <> "id")),
    CONSTRAINT "cari_kanal_ck" CHECK (("kanal" <@ ARRAY['eposta'::"text", 'telefon'::"text", 'whatsapp'::"text"])),
    CONSTRAINT "cari_kod_ck" CHECK (("kod" ~ '^C-[0-9]{4,9}$'::"text")),
    CONSTRAINT "cari_metin_ck" CHECK (((("kisa_ad" IS NULL) OR (("btrim"("kisa_ad") <> ''::"text") AND ("char_length"("kisa_ad") <= 200))) AND (("vergi_dairesi" IS NULL) OR (("btrim"("vergi_dairesi") <> ''::"text") AND ("char_length"("vergi_dairesi") <= 200))) AND (("sektor" IS NULL) OR (("btrim"("sektor") <> ''::"text") AND ("char_length"("sektor") <= 200))) AND (("grup" IS NULL) OR (("btrim"("grup") <> ''::"text") AND ("char_length"("grup") <= 200))) AND (("etiket" IS NULL) OR (("btrim"("etiket") <> ''::"text") AND ("char_length"("etiket") <= 200))) AND (("fatura_unvan" IS NULL) OR (("btrim"("fatura_unvan") <> ''::"text") AND ("char_length"("fatura_unvan") <= 200))) AND (("fatura_etiket" IS NULL) OR (("btrim"("fatura_etiket") <> ''::"text") AND ("char_length"("fatura_etiket") <= 200))) AND (("web" IS NULL) OR (("btrim"("web") <> ''::"text") AND ("char_length"("web") <= 2000))) AND (("uyari" IS NULL) OR (("btrim"("uyari") <> ''::"text") AND ("char_length"("uyari") <= 2000))) AND (("aciklama" IS NULL) OR (("btrim"("aciklama") <> ''::"text") AND ("char_length"("aciklama") <= 2000))) AND (("fatura_eposta" IS NULL) OR (("btrim"("fatura_eposta") <> ''::"text") AND ("char_length"("fatura_eposta") <= 2000))))),
    CONSTRAINT "cari_para_ck" CHECK (("para" = ANY (ARRAY['TRY'::"text", 'USD'::"text", 'EUR'::"text"]))),
    CONSTRAINT "cari_roller_ck" CHECK (("roller" <@ ARRAY['musteri'::"text", 'tedarikci'::"text", 'muteahhit'::"text", 'mekanik'::"text", 'musavir'::"text", 'isletmeci'::"text"])),
    CONSTRAINT "cari_teslim_ck" CHECK (("teslim" = ANY (ARRAY['fabrika'::"text", 'depo'::"text", 'santiye'::"text"]))),
    CONSTRAINT "cari_tur_ck" CHECK (("tur" = ANY (ARRAY['tuzel'::"text", 'sahis'::"text"]))),
    CONSTRAINT "cari_unvan_ck" CHECK ((("btrim"("unvan") <> ''::"text") AND ("char_length"("unvan") <= 200))),
    CONSTRAINT "cari_vergi_no_ck" CHECK (("vergi_no" ~ '^[0-9]{10,11}$'::"text"))
);


ALTER TABLE "public"."cari" OWNER TO "postgres";


COMMENT ON TABLE "public"."cari" IS 'Cari (müşteri, tedarikçi, müteahhit...): ticari kayıt, silinmez pasiflenir (DELETE grant''i yok). kod yalnız tetikle (C-0001). Finans alanları cari_finans, banka cari_banka, teminat cari_teminat (istemciye kapalı, RPC). kullanici_id: site müşterisi bağı, panel rollerinin grant''inde yok (bağlama ERP-2a). ALT-307 ERP-1b.';



CREATE TABLE IF NOT EXISTS "public"."cari_adres" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "cari_id" "uuid" NOT NULL,
    "tur" "text" NOT NULL,
    "ad" "text",
    "adres" "text",
    "posta_kodu" "text",
    "ilce" "text",
    "il" "text",
    "ulke" "text" DEFAULT 'Türkiye'::"text",
    "birincil" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "cari_adres_metin_ck" CHECK (((("ad" IS NULL) OR (("btrim"("ad") <> ''::"text") AND ("char_length"("ad") <= 200))) AND (("posta_kodu" IS NULL) OR (("btrim"("posta_kodu") <> ''::"text") AND ("char_length"("posta_kodu") <= 200))) AND (("ilce" IS NULL) OR (("btrim"("ilce") <> ''::"text") AND ("char_length"("ilce") <= 200))) AND (("il" IS NULL) OR (("btrim"("il") <> ''::"text") AND ("char_length"("il") <= 200))) AND (("ulke" IS NULL) OR (("btrim"("ulke") <> ''::"text") AND ("char_length"("ulke") <= 200))) AND (("adres" IS NULL) OR (("btrim"("adres") <> ''::"text") AND ("char_length"("adres") <= 2000))))),
    CONSTRAINT "cari_adres_tur_ck" CHECK (("tur" = ANY (ARRAY['fatura'::"text", 'sevk'::"text", 'santiye'::"text"])))
);


ALTER TABLE "public"."cari_adres" OWNER TO "postgres";


COMMENT ON TABLE "public"."cari_adres" IS 'Cari adresleri (fatura, sevk, şantiye); cari başına en çok bir birincil adres. Üçüncü kişi verisi: saklama süresi kararı OPS-748 (Mevzuat) bekliyor. ALT-307 ERP-1b.';



CREATE TABLE IF NOT EXISTS "public"."cari_banka" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "cari_id" "uuid" NOT NULL,
    "banka" "text",
    "sube" "text",
    "iban" "text",
    "para" "text" DEFAULT 'TRY'::"text" NOT NULL,
    "birincil" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "cari_banka_iban_ck" CHECK ((("btrim"("iban") <> ''::"text") AND (("char_length"("iban") >= 15) AND ("char_length"("iban") <= 34)))),
    CONSTRAINT "cari_banka_metin_ck" CHECK (((("banka" IS NULL) OR (("btrim"("banka") <> ''::"text") AND ("char_length"("banka") <= 200))) AND (("sube" IS NULL) OR (("btrim"("sube") <> ''::"text") AND ("char_length"("sube") <= 200))))),
    CONSTRAINT "cari_banka_para_ck" CHECK (("para" = ANY (ARRAY['TRY'::"text", 'USD'::"text", 'EUR'::"text"])))
);


ALTER TABLE "public"."cari_banka" OWNER TO "postgres";


COMMENT ON TABLE "public"."cari_banka" IS 'Cari banka hesapları (finans sınıfı): istemciye grant YOK, restrictive yasak politikası; erişim yalnız DEFINER RPC (okuma cari.onayla ya da muhasebe.gor, yazma cari.onayla). IBAN tam saklanır, denetim izine ilk 4 + son 4 maskeli yazılır; cari başına en çok bir birincil. ALT-307 ERP-1b.';



CREATE TABLE IF NOT EXISTS "public"."cari_finans" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "cari_id" "uuid" NOT NULL,
    "vade_gun" integer,
    "odeme" "text",
    "risk_limiti" numeric(18,4),
    "blokaj" boolean DEFAULT false NOT NULL,
    "blokaj_neden" "text",
    "muhasebe_kodu" "text",
    "tevkifat" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "cari_finans_metin_ck" CHECK (((("blokaj_neden" IS NULL) OR (("btrim"("blokaj_neden") <> ''::"text") AND ("char_length"("blokaj_neden") <= 2000))) AND (("muhasebe_kodu" IS NULL) OR (("btrim"("muhasebe_kodu") <> ''::"text") AND ("char_length"("muhasebe_kodu") <= 200))) AND (("tevkifat" IS NULL) OR (("btrim"("tevkifat") <> ''::"text") AND ("char_length"("tevkifat") <= 200))))),
    CONSTRAINT "cari_finans_odeme_ck" CHECK (("odeme" = ANY (ARRAY['pesin'::"text", 'havale'::"text", 'cek'::"text", 'senet'::"text", 'kart'::"text"]))),
    CONSTRAINT "cari_finans_risk_ck" CHECK (("risk_limiti" > (0)::numeric)),
    CONSTRAINT "cari_finans_vade_ck" CHECK (("vade_gun" >= 0))
);


ALTER TABLE "public"."cari_finans" OWNER TO "postgres";


COMMENT ON TABLE "public"."cari_finans" IS 'Cari finans alanları (vade, ödeme, risk limiti, blokaj, muhasebe kodu, tevkifat; cari başına tek satır). İstemciye grant YOK, restrictive yasak politikası; erişim yalnız DEFINER RPC (okuma cari.onayla ya da muhasebe.gor, yazma cari.onayla). updated_at iyimser kilit belirtecidir. ALT-307 ERP-1b.';



CREATE TABLE IF NOT EXISTS "public"."cari_teminat" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "cari_id" "uuid" NOT NULL,
    "tur" "text" NOT NULL,
    "tutar" numeric(18,4),
    "para" "text" DEFAULT 'TRY'::"text" NOT NULL,
    "vade" "date",
    "aciklama" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "cari_teminat_metin_ck" CHECK ((("aciklama" IS NULL) OR (("btrim"("aciklama") <> ''::"text") AND ("char_length"("aciklama") <= 2000)))),
    CONSTRAINT "cari_teminat_para_ck" CHECK (("para" = ANY (ARRAY['TRY'::"text", 'USD'::"text", 'EUR'::"text"]))),
    CONSTRAINT "cari_teminat_tur_ck" CHECK (("tur" = ANY (ARRAY['cek'::"text", 'senet'::"text", 'mektup'::"text", 'nakit'::"text", 'ipotek'::"text"]))),
    CONSTRAINT "cari_teminat_tutar_ck" CHECK (("tutar" >= (0)::numeric))
);


ALTER TABLE "public"."cari_teminat" OWNER TO "postgres";


COMMENT ON TABLE "public"."cari_teminat" IS 'Cari teminatları (çek, senet, mektup, nakit, ipotek; finans sınıfı): istemciye grant YOK, restrictive yasak politikası; erişim yalnız DEFINER RPC (okuma cari.onayla ya da muhasebe.gor, yazma cari.onayla). ALT-307 ERP-1b.';



CREATE TABLE IF NOT EXISTS "public"."cari_yetkili" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "cari_id" "uuid" NOT NULL,
    "ad" "text",
    "unvan" "text",
    "tel" "text",
    "eposta" "text",
    "birincil" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "cari_yetkili_eposta_ck" CHECK ((("eposta" ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'::"text") AND ("char_length"("eposta") <= 320))),
    CONSTRAINT "cari_yetkili_metin_ck" CHECK (((("ad" IS NULL) OR (("btrim"("ad") <> ''::"text") AND ("char_length"("ad") <= 200))) AND (("unvan" IS NULL) OR (("btrim"("unvan") <> ''::"text") AND ("char_length"("unvan") <= 200))))),
    CONSTRAINT "cari_yetkili_tel_ck" CHECK ((("tel" ~ '^[0-9[:space:]()+-]+$'::"text") AND ("length"("regexp_replace"("tel", '[^0-9]'::"text", ''::"text", 'g'::"text")) >= 10) AND ("char_length"("tel") <= 40)))
);


ALTER TABLE "public"."cari_yetkili" OWNER TO "postgres";


COMMENT ON TABLE "public"."cari_yetkili" IS 'Cari yetkilileri (ad, unvan, telefon, e-posta); cari başına en çok bir birincil. İş ilişkisi içindeki üçüncü kişi verisi: saklama süresi kararı OPS-748 (Mevzuat) bekliyor. ALT-307 ERP-1b.';



CREATE TABLE IF NOT EXISTS "public"."cart_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "cart_id" "uuid" NOT NULL,
    "product_id" "uuid" NOT NULL,
    "quantity" integer DEFAULT 1 NOT NULL,
    "unit_price" numeric(10,2),
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "price_list_id" "uuid",
    "tenant_id" "uuid" DEFAULT 'd3b07384-d113-495f-a558-8c38634e0000'::"uuid" NOT NULL,
    CONSTRAINT "cart_items_quantity_check" CHECK (("quantity" > 0))
);


ALTER TABLE "public"."cart_items" OWNER TO "postgres";


COMMENT ON TABLE "public"."cart_items" IS '@graphql({"disabled": true})';



CREATE TABLE IF NOT EXISTS "public"."categories" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "slug" "text" NOT NULL,
    "parent_id" "uuid",
    "level" integer DEFAULT 0 NOT NULL,
    "description" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "image_url" "text",
    "seo_title" "text",
    "seo_desc" "text",
    "is_featured" boolean DEFAULT false,
    "sort_order" integer DEFAULT 0,
    "metadata" "jsonb" DEFAULT '{}'::"jsonb",
    "is_active" boolean DEFAULT true,
    "authority_content" "jsonb",
    "menu_label" "text",
    "marketing_title" "text",
    "translation_key" "text",
    "display_mode" "text" DEFAULT 'series'::"text",
    "tenant_id" "uuid" DEFAULT "public"."jwt_tenant_id"() NOT NULL,
    CONSTRAINT "categories_slug_adres_ayirici_yok" CHECK ((("slug" !~* '-p-'::"text") AND (COALESCE((("metadata" -> 'slug'::"text") ->> 'tr'::"text"), ''::"text") !~* '-p-'::"text") AND (COALESCE((("metadata" -> 'slug'::"text") ->> 'en'::"text"), ''::"text") !~* '-p-'::"text")))
);


ALTER TABLE "public"."categories" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."category_mapping_rules" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "priority" integer DEFAULT 0,
    "brand_filter" "text",
    "name_pattern" "text" NOT NULL,
    "exclude_pattern" "text",
    "spec_conditions" "jsonb",
    "target_subcategory_id" "uuid",
    "description" "text",
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."category_mapping_rules" OWNER TO "postgres";


COMMENT ON TABLE "public"."category_mapping_rules" IS '@graphql({"disabled": true})';



CREATE TABLE IF NOT EXISTS "public"."client_errors" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "url" "text",
    "message" "text" NOT NULL,
    "stack" "text",
    "user_agent" "text",
    "release" "text",
    "env" "text",
    "level" "text" DEFAULT 'error'::"text" NOT NULL,
    "extra" "jsonb",
    "group_id" "uuid"
);


ALTER TABLE "public"."client_errors" OWNER TO "postgres";


COMMENT ON TABLE "public"."client_errors" IS '@graphql({"disabled": true})';



CREATE TABLE IF NOT EXISTS "public"."contact_messages" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "email" "text",
    "phone" "text",
    "company" "text",
    "subject" "text" DEFAULT 'web-form'::"text" NOT NULL,
    "message" "text" NOT NULL,
    "department" "public"."contact_department" DEFAULT 'sales'::"public"."contact_department" NOT NULL,
    "status" "public"."contact_status" DEFAULT 'new'::"public"."contact_status" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "ip_address" "text",
    "city" "text",
    "application_area" "text",
    "kvkk_consent" boolean DEFAULT false NOT NULL,
    "consent_at" timestamp with time zone,
    "tenant_id" "uuid" NOT NULL,
    CONSTRAINT "contact_messages_iletisim_var" CHECK (((("email" IS NOT NULL) AND ("btrim"("email") <> ''::"text")) OR (("phone" IS NOT NULL) AND ("btrim"("phone") <> ''::"text")))),
    CONSTRAINT "contact_messages_uzunluk_ck" CHECK ((("char_length"("name") <= 120) AND (("email" IS NULL) OR ("char_length"("email") <= 254)) AND (("phone" IS NULL) OR ("char_length"("phone") <= 32)) AND (("company" IS NULL) OR ("char_length"("company") <= 200)) AND (("city" IS NULL) OR ("char_length"("city") <= 100)) AND (("application_area" IS NULL) OR ("char_length"("application_area") <= 100)) AND ("char_length"("subject") <= 200) AND ("char_length"("message") <= 5000)))
);


ALTER TABLE "public"."contact_messages" OWNER TO "postgres";


COMMENT ON TABLE "public"."contact_messages" IS '@graphql({"disabled": true})';



COMMENT ON COLUMN "public"."contact_messages"."kvkk_consent" IS 'KVKK açık rıza kutusu işaretlendi mi. Rıza kayıtla AYNI satırda saklanır; toplanıp saklanmayan rızanın kanıtı yoktur.';



COMMENT ON COLUMN "public"."contact_messages"."consent_at" IS 'Rızanın alındığı an (sunucu saati).';



COMMENT ON COLUMN "public"."contact_messages"."tenant_id" IS 'Mesajın kiracısı (kural 12). submit_contact_message jwt_tenant_id() ile yazar; anonim ziyaretçi varsayılan kiracıya düşer. ALT-276 ERP-0.';



CREATE TABLE IF NOT EXISTS "public"."coupons" (
    "id" "uuid" DEFAULT "extensions"."gen_random_uuid"() NOT NULL,
    "code" "text" NOT NULL,
    "description" "text",
    "discount_type" "text" NOT NULL,
    "discount_value" numeric(10,2) NOT NULL,
    "minimum_order_amount" numeric(10,2) DEFAULT 0,
    "usage_limit" integer,
    "used_count" integer DEFAULT 0,
    "is_active" boolean DEFAULT true,
    "valid_from" timestamp with time zone DEFAULT "now"(),
    "valid_until" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "created_by" "uuid",
    "tenant_id" "uuid" DEFAULT 'd3b07384-d113-495f-a558-8c38634e0000'::"uuid" NOT NULL,
    CONSTRAINT "coupons_code_check" CHECK ((("length"("code") >= 3) AND ("length"("code") <= 50))),
    CONSTRAINT "coupons_discount_type_check" CHECK (("discount_type" = ANY (ARRAY['percentage'::"text", 'fixed_amount'::"text"]))),
    CONSTRAINT "coupons_discount_value_check" CHECK (("discount_value" > (0)::numeric)),
    CONSTRAINT "coupons_minimum_order_amount_check" CHECK (("minimum_order_amount" >= (0)::numeric)),
    CONSTRAINT "coupons_usage_limit_check" CHECK ((("usage_limit" IS NULL) OR ("usage_limit" > 0))),
    CONSTRAINT "coupons_used_count_check" CHECK (("used_count" >= 0)),
    CONSTRAINT "usage_limit_check" CHECK ((("usage_limit" IS NULL) OR ("used_count" <= "usage_limit"))),
    CONSTRAINT "valid_date_range" CHECK ((("valid_until" IS NULL) OR ("valid_until" > "valid_from")))
);


ALTER TABLE "public"."coupons" OWNER TO "postgres";


COMMENT ON TABLE "public"."coupons" IS '@graphql({"disabled": true})';



CREATE TABLE IF NOT EXISTS "public"."currency_rates" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" DEFAULT "public"."jwt_tenant_id"() NOT NULL,
    "base_ccy" character(3) DEFAULT 'TRY'::"bpchar" NOT NULL,
    "quote_ccy" character(3) NOT NULL,
    "rate" numeric(18,6) NOT NULL,
    "spread_pct" numeric DEFAULT 0 NOT NULL,
    "source" "text" NOT NULL,
    "effective_date" "date" NOT NULL,
    "fetched_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "currency_rates_rate_check" CHECK (("rate" > (0)::numeric)),
    CONSTRAINT "currency_rates_source_check" CHECK (("source" = ANY (ARRAY['tcmb'::"text", 'manual'::"text"])))
);


ALTER TABLE "public"."currency_rates" OWNER TO "postgres";


COMMENT ON TABLE "public"."currency_rates" IS 'Append-only kur defteri (pricing-standard §10). rate = TCMB Efektif Satış; en güncel kur = max(effective_date) ≤ bugün, sonra max(fetched_at).';



CREATE TABLE IF NOT EXISTS "public"."data_subject_requests" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid",
    "applicant_email" "text" NOT NULL,
    "request_type" "text" NOT NULL,
    "status" "text" DEFAULT 'received'::"text" NOT NULL,
    "received_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "due_at" timestamp with time zone DEFAULT ("now"() + '30 days'::interval) NOT NULL,
    "identity_verified_at" timestamp with time zone,
    "completed_at" timestamp with time zone,
    "outcome" "text",
    "retained_data_note" "text",
    "handled_by" "uuid",
    "tenant_id" "uuid" DEFAULT "public"."jwt_tenant_id"(),
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "data_subject_requests_request_type_check" CHECK (("request_type" = ANY (ARRAY['access'::"text", 'rectification'::"text", 'erasure'::"text", 'portability'::"text", 'objection'::"text", 'restriction'::"text"]))),
    CONSTRAINT "data_subject_requests_status_check" CHECK (("status" = ANY (ARRAY['received'::"text", 'identity_pending'::"text", 'in_progress'::"text", 'completed'::"text", 'rejected'::"text"])))
);


ALTER TABLE "public"."data_subject_requests" OWNER TO "postgres";


COMMENT ON TABLE "public"."data_subject_requests" IS 'KVKK m.11 veri sahibi talepleri. 30 günlük süre ve sonucun ispatı için tutulur.';



COMMENT ON COLUMN "public"."data_subject_requests"."retained_data_note" IS 'Saklama yükümlülüğü nedeniyle SİLİNMEYEN veri ve hukuki dayanağı — kısmi ret bildirimi.';



CREATE TABLE IF NOT EXISTS "public"."erp_sayac" (
    "tenant_id" "uuid" NOT NULL,
    "tur" "text" NOT NULL,
    "son" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "erp_sayac_son_ck" CHECK (("son" >= 0)),
    CONSTRAINT "erp_sayac_tur_ck" CHECK (("tur" = ANY (ARRAY['cari'::"text", 'proje'::"text", 'yer'::"text"])))
);


ALTER TABLE "public"."erp_sayac" OWNER TO "postgres";


COMMENT ON TABLE "public"."erp_sayac" IS 'Kayıt kodu sayacı (cari C, proje P, yer Y; kiracı başına). Yalnız erp_sayac_al (SECURITY DEFINER) yazar; istemci grant''i yok, restrictive yasak politikası var (ALT-173). ERP-3 belge sayacından bağımsız. ALT-276 ERP-1a.';



CREATE TABLE IF NOT EXISTS "public"."error_groups" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "signature" "text" NOT NULL,
    "level" "text" DEFAULT 'error'::"text" NOT NULL,
    "last_message" "text",
    "url_sample" "text",
    "env" "text",
    "release" "text",
    "first_seen" timestamp with time zone DEFAULT "now"() NOT NULL,
    "last_seen" timestamp with time zone DEFAULT "now"() NOT NULL,
    "count" bigint DEFAULT 1 NOT NULL,
    "status" "text" DEFAULT 'open'::"text" NOT NULL,
    "assigned_to" "uuid",
    "notes" "text"
);


ALTER TABLE "public"."error_groups" OWNER TO "postgres";


COMMENT ON TABLE "public"."error_groups" IS '@graphql({"disabled": true})';



CREATE TABLE IF NOT EXISTS "public"."firma_ayar" (
    "tenant_id" "uuid" NOT NULL,
    "alan" "text" NOT NULL,
    "deger" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "firma_ayar_alan_ck" CHECK (("alan" = ANY (ARRAY['cari'::"text", 'donem'::"text", 'teklif'::"text", 'stok'::"text", 'bildirim'::"text", 'gorunum'::"text", 'genel'::"text", 'firma'::"text", 'magaza'::"text", 'bayi'::"text"]))),
    CONSTRAINT "firma_ayar_deger_bicim_ck" CHECK (
CASE "alan"
    WHEN 'gorunum'::"text" THEN ((("deger" - ARRAY['tema'::"text", 'logo_yolu'::"text", 'birincil_renk'::"text", 'ikincil_renk'::"text"]) = '{}'::"jsonb") AND ((NOT ("deger" ? 'tema'::"text")) OR (("jsonb_typeof"(("deger" -> 'tema'::"text")) = 'string'::"text") AND (("char_length"(("deger" ->> 'tema'::"text")) >= 1) AND ("char_length"(("deger" ->> 'tema'::"text")) <= 64)))) AND ((NOT ("deger" ? 'logo_yolu'::"text")) OR (("jsonb_typeof"(("deger" -> 'logo_yolu'::"text")) = 'string'::"text") AND (("char_length"(("deger" ->> 'logo_yolu'::"text")) >= 1) AND ("char_length"(("deger" ->> 'logo_yolu'::"text")) <= 1000)))) AND ((NOT ("deger" ? 'birincil_renk'::"text")) OR (("jsonb_typeof"(("deger" -> 'birincil_renk'::"text")) = 'string'::"text") AND (("char_length"(("deger" ->> 'birincil_renk'::"text")) >= 1) AND ("char_length"(("deger" ->> 'birincil_renk'::"text")) <= 64)))) AND ((NOT ("deger" ? 'ikincil_renk'::"text")) OR (("jsonb_typeof"(("deger" -> 'ikincil_renk'::"text")) = 'string'::"text") AND (("char_length"(("deger" ->> 'ikincil_renk'::"text")) >= 1) AND ("char_length"(("deger" ->> 'ikincil_renk'::"text")) <= 64)))))
    WHEN 'genel'::"text" THEN ((("deger" - ARRAY['varsayilan_dil'::"text", 'para_birimi'::"text"]) = '{}'::"jsonb") AND ((NOT ("deger" ? 'varsayilan_dil'::"text")) OR (("jsonb_typeof"(("deger" -> 'varsayilan_dil'::"text")) = 'string'::"text") AND (("deger" ->> 'varsayilan_dil'::"text") = ANY (ARRAY['tr'::"text", 'en'::"text"])))) AND ((NOT ("deger" ? 'para_birimi'::"text")) OR (("jsonb_typeof"(("deger" -> 'para_birimi'::"text")) = 'string'::"text") AND (("deger" ->> 'para_birimi'::"text") = ANY (ARRAY['TRY'::"text", 'USD'::"text", 'EUR'::"text"])))))
    WHEN 'firma'::"text" THEN "public"."firma_ayar_bicim_gecerli"("alan", "deger")
    WHEN 'magaza'::"text" THEN "public"."firma_ayar_bicim_gecerli"("alan", "deger")
    WHEN 'bayi'::"text" THEN "public"."firma_ayar_bicim_gecerli"("alan", "deger")
    ELSE true
END),
    CONSTRAINT "firma_ayar_deger_ck" CHECK ((("jsonb_typeof"("deger") = 'object'::"text") AND ("octet_length"(("deger")::"text") <= 65536)))
);


ALTER TABLE "public"."firma_ayar" OWNER TO "postgres";


COMMENT ON TABLE "public"."firma_ayar" IS 'Firma ayarı: alan başına bir jsonb nesnesi (cari, donem, teklif, stok, bildirim, gorunum, genel, firma, magaza, bayi). Okuma panel kapısı + ilgili modülde gor (bildirim, firma, magaza: modülsüz gor eylemi; bayi: cari gor; gorunum ve genel: yalnız panel kapısı); yazma cari, teklif, stok ve donem için ilgili modülde ayar; bildirim, gorunum, genel, firma, magaza ve bayi için modülsüz firma_ayar eylemi (yalnız super_admin ve admin). gorunum ve genel anahtarları firma_ayar_deger_bicim_ck ile, firma, magaza ve bayi firma_ayar_bicim_gecerli ile sınırlı. ALT-276 ERP-1a, ALT-417.';



CREATE TABLE IF NOT EXISTS "public"."goods_receipts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" DEFAULT "public"."jwt_tenant_id"() NOT NULL,
    "po_id" "uuid" NOT NULL,
    "document_no" "text" NOT NULL,
    "received_by" "uuid",
    "received_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "note" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "goods_receipts_document_no_check" CHECK (("btrim"("document_no") <> ''::"text"))
);


ALTER TABLE "public"."goods_receipts" OWNER TO "postgres";


COMMENT ON TABLE "public"."goods_receipts" IS 'Mal kabul basligi (purchasing-standard §4). Kanit satirlari inventory_movements''ta (reason=purchase_receipt, goods_receipt_id FK).';



CREATE TABLE IF NOT EXISTS "public"."icerik_yasal" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "kod" "text" NOT NULL,
    "baslik_tr" "text" NOT NULL,
    "baslik_en" "text",
    "govde_tr" "text",
    "govde_en" "text",
    "surum" "text" NOT NULL,
    "yururluk" "date",
    "durum" "text" DEFAULT 'taslak'::"text" NOT NULL,
    "kaynak" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "icerik_yasal_durum_ck" CHECK (("durum" = ANY (ARRAY['taslak'::"text", 'yayinda'::"text", 'arsiv'::"text"]))),
    CONSTRAINT "icerik_yasal_kod_ck" CHECK (("kod" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::"text")),
    CONSTRAINT "icerik_yasal_surum_ck" CHECK ((COALESCE("btrim"("surum"), ''::"text") <> ''::"text"))
);


ALTER TABLE "public"."icerik_yasal" OWNER TO "postgres";


COMMENT ON TABLE "public"."icerik_yasal" IS 'Yasal metinler (9 anahtar), sürümlü. Onay kaydı sürüme bağlıdır. ALT-245 M1.';



CREATE TABLE IF NOT EXISTS "public"."icerik_yazi" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "kod" "text" NOT NULL,
    "tur" "text" NOT NULL,
    "raf" "text",
    "slug_tr" "text" NOT NULL,
    "slug_en" "text",
    "baslik_tr" "text" NOT NULL,
    "baslik_en" "text",
    "ozet_tr" "text",
    "ozet_en" "text",
    "govde" "jsonb",
    "sss" "jsonb",
    "vurgu" "jsonb",
    "kaynaklar" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "yayin_tarihi" "date",
    "okuma_dk" smallint,
    "durum" "text" DEFAULT 'taslak'::"text" NOT NULL,
    "kaynak" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "kart_ozeti_tr" "text",
    "kart_ozeti_en" "text",
    "guncelleme_tarihi" "date",
    "tarih_gizli" boolean DEFAULT true NOT NULL,
    CONSTRAINT "icerik_yazi_durum_ck" CHECK (("durum" = ANY (ARRAY['taslak'::"text", 'yayinda'::"text", 'arsiv'::"text"]))),
    CONSTRAINT "icerik_yazi_jsonb_dizi_ck" CHECK (((("govde" IS NULL) OR ("jsonb_typeof"("govde") = 'array'::"text")) AND (("sss" IS NULL) OR ("jsonb_typeof"("sss") = 'array'::"text")) AND (("vurgu" IS NULL) OR ("jsonb_typeof"("vurgu") = 'array'::"text")))),
    CONSTRAINT "icerik_yazi_kod_ck" CHECK (("kod" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::"text")),
    CONSTRAINT "icerik_yazi_okuma_dk_ck" CHECK ((("okuma_dk" IS NULL) OR ("okuma_dk" > 0))),
    CONSTRAINT "icerik_yazi_slug_en_ck" CHECK ((("slug_en" IS NULL) OR ("slug_en" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::"text"))),
    CONSTRAINT "icerik_yazi_slug_tr_ck" CHECK (("slug_tr" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::"text"))
);


ALTER TABLE "public"."icerik_yazi" OWNER TO "postgres";


COMMENT ON TABLE "public"."icerik_yazi" IS 'Rehber ve blog yazısı. govde, sss ve vurgu jsonb dizidir. ALT-245 M1.';



CREATE TABLE IF NOT EXISTS "public"."icerik_yazi_aile" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "yazi_id" "uuid" NOT NULL,
    "aile_id" "uuid" NOT NULL,
    "sira" integer DEFAULT 0 NOT NULL,
    "durum" "text" DEFAULT 'taslak'::"text" NOT NULL,
    "kaynak" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "icerik_yazi_aile_durum_ck" CHECK (("durum" = ANY (ARRAY['taslak'::"text", 'yayinda'::"text", 'arsiv'::"text"])))
);


ALTER TABLE "public"."icerik_yazi_aile" OWNER TO "postgres";


COMMENT ON TABLE "public"."icerik_yazi_aile" IS 'Yazı ile seri (aile) bağlantısı. ALT-245 M1.';



CREATE TABLE IF NOT EXISTS "public"."inventory_movements" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "product_id" "uuid" NOT NULL,
    "order_id" "uuid",
    "delta" integer NOT NULL,
    "reason" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "batch_id" "uuid",
    "original_movement_id" "uuid",
    "reversed_by_movement_id" "uuid",
    "undo_by_user_id" "uuid",
    "undo_at" timestamp with time zone,
    "tenant_id" "uuid" DEFAULT 'd3b07384-d113-495f-a558-8c38634e0000'::"uuid" NOT NULL,
    "unit_cost" numeric,
    "unit_cost_currency" character(3),
    "goods_receipt_id" "uuid",
    CONSTRAINT "inventory_movements_purchase_receipt_evidence" CHECK ((("reason" <> 'purchase_receipt'::"text") OR (("goods_receipt_id" IS NOT NULL) AND ("unit_cost" IS NOT NULL) AND ("unit_cost" >= (0)::numeric) AND ("unit_cost_currency" IS NOT NULL) AND ("delta" > 0) AND ("order_id" IS NULL)))),
    CONSTRAINT "inventory_movements_reason_check" CHECK ((("char_length"("reason") >= 3) AND ("char_length"("reason") <= 32)))
);


ALTER TABLE "public"."inventory_movements" OWNER TO "postgres";


COMMENT ON TABLE "public"."inventory_movements" IS '@graphql({"disabled": true})';



CREATE TABLE IF NOT EXISTS "public"."inventory_settings" (
    "id" boolean DEFAULT true NOT NULL,
    "default_low_stock_threshold" integer DEFAULT 5,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "alert_email" "text",
    "alert_webhook_url" "text",
    "reservation_timeout_hours" integer DEFAULT 24,
    "tenant_id" "uuid" DEFAULT 'd3b07384-d113-495f-a558-8c38634e0000'::"uuid" NOT NULL
);


ALTER TABLE "public"."inventory_settings" OWNER TO "postgres";


COMMENT ON TABLE "public"."inventory_settings" IS '@graphql({"disabled": true})';



CREATE TABLE IF NOT EXISTS "public"."product_costs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "product_id" "uuid" NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "purchase_price" numeric(12,2) DEFAULT 0 NOT NULL,
    "purchase_currency" "text" DEFAULT 'TRY'::"text" NOT NULL,
    "purchase_rate_to_base" numeric(18,6),
    "cost_in_base" numeric(14,4),
    "last_purchase_cost" numeric,
    "last_purchase_currency" "text",
    "last_purchased_at" timestamp with time zone,
    "supplier_name" "text",
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "product_costs_last_purchase_cost_check" CHECK (("last_purchase_cost" >= (0)::numeric)),
    CONSTRAINT "product_costs_last_purchase_currency_len" CHECK (("char_length"("last_purchase_currency") = 3)),
    CONSTRAINT "product_costs_purchase_currency_len" CHECK (("char_length"("purchase_currency") = 3)),
    CONSTRAINT "product_costs_purchase_price_nonneg" CHECK (("purchase_price" >= (0)::numeric))
);


ALTER TABLE "public"."product_costs" OWNER TO "postgres";


COMMENT ON TABLE "public"."product_costs" IS 'REC-140: ürün liste/maliyet/tedarikçi alanları — yalnız admin/super_admin (karar 95). Faz 3''e kadar products''taki kopyadan tetikle beslenir; doğrudan YAZILMAZ.';



CREATE OR REPLACE VIEW "public"."inventory_summary" WITH ("security_invoker"='true') AS
 WITH "movement_stats" AS (
         SELECT "inventory_movements"."product_id",
            COALESCE("sum"("abs"("inventory_movements"."delta")), (0)::bigint) AS "total_out_30d"
           FROM "public"."inventory_movements"
          WHERE (("inventory_movements"."delta" < 0) AND (("inventory_movements"."reason" = 'sale'::"text") OR ("inventory_movements"."reason" = 'manual_out'::"text")) AND ("inventory_movements"."created_at" >= ("now"() - '30 days'::interval)))
          GROUP BY "inventory_movements"."product_id"
        )
 SELECT "p"."id" AS "product_id",
    "p"."stock_qty",
    COALESCE("m"."total_out_30d", (0)::bigint) AS "total_out_30d",
    "round"(((COALESCE("m"."total_out_30d", (0)::bigint))::numeric / 30.0), 2) AS "daily_velocity",
        CASE
            WHEN (COALESCE("m"."total_out_30d", (0)::bigint) = 0) THEN (9999)::numeric
            ELSE "round"((("p"."stock_qty")::numeric / ((COALESCE("m"."total_out_30d", (0)::bigint))::numeric / 30.0)))
        END AS "days_until_empty",
    ("c"."purchase_price" * ("p"."stock_qty")::numeric) AS "capital_tied_up",
        CASE
            WHEN (COALESCE("m"."total_out_30d", (0)::bigint) >= 10) THEN 'A'::"text"
            WHEN (COALESCE("m"."total_out_30d", (0)::bigint) >= 3) THEN 'B'::"text"
            ELSE 'C'::"text"
        END AS "abc_class"
   FROM (("public"."products" "p"
     LEFT JOIN "movement_stats" "m" ON (("p"."id" = "m"."product_id")))
     LEFT JOIN "public"."product_costs" "c" ON (("c"."product_id" = "p"."id")));


ALTER VIEW "public"."inventory_summary" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."venthub_order_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "order_id" "uuid" NOT NULL,
    "product_id" "uuid",
    "product_name" "text" NOT NULL,
    "product_sku" "text",
    "product_brand" "text",
    "unit_price" numeric(10,2) NOT NULL,
    "quantity" integer DEFAULT 1 NOT NULL,
    "total_price" numeric(10,2) NOT NULL,
    "product_snapshot" "jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "price_at_time" numeric(10,2),
    "product_image_url" "text",
    "unit_price_snapshot" numeric(10,2) NOT NULL,
    "price_list_id_snapshot" "uuid",
    "product_name_snapshot" "text" NOT NULL,
    "product_sku_snapshot" "text" NOT NULL,
    "tax_rate_snapshot" numeric NOT NULL,
    "tenant_id" "uuid" DEFAULT 'd3b07384-d113-495f-a558-8c38634e0000'::"uuid" NOT NULL,
    "display_currency" character(3) DEFAULT 'TRY'::"bpchar" NOT NULL,
    "display_rate" numeric DEFAULT 1 NOT NULL,
    "rate_effective_date" "date" DEFAULT CURRENT_DATE NOT NULL,
    "katalog_model_id" "uuid",
    CONSTRAINT "venthub_order_items_kaynak_ck" CHECK ((("product_id" IS NOT NULL) <> ("katalog_model_id" IS NOT NULL))),
    CONSTRAINT "venthub_order_items_snapshot_sane" CHECK ((("unit_price_snapshot" >= (0)::numeric) AND ("tax_rate_snapshot" >= (0)::numeric) AND ("tax_rate_snapshot" <= (100)::numeric) AND ("display_rate" > (0)::numeric) AND ("char_length"("display_currency") = 3)))
);


ALTER TABLE "public"."venthub_order_items" OWNER TO "postgres";


COMMENT ON TABLE "public"."venthub_order_items" IS 'Order items schema fixed on 2025-09-03 - optional fields made nullable | @graphql({"disabled": true})';



COMMENT ON COLUMN "public"."venthub_order_items"."total_price" IS 'unit_price * quantity - calculated field';



COMMENT ON COLUMN "public"."venthub_order_items"."katalog_model_id" IS 'Katalog modeli (kiracılı bileşik FK (tenant_id, katalog_model_id) -> katalog_model(tenant_id, id), RESTRICT). product_id ile ARASINDA TAM BİRİ dolu (venthub_order_items_kaynak_ck). STS-86.';



CREATE OR REPLACE VIEW "public"."inventory_velocity" WITH ("security_invoker"='true') AS
 WITH "reserved" AS (
         SELECT "voi"."product_id",
            ("sum"("voi"."quantity"))::integer AS "reserved_qty"
           FROM ("public"."venthub_order_items" "voi"
             JOIN "public"."venthub_orders" "o" ON (("o"."id" = "voi"."order_id")))
          WHERE (("o"."status" = ANY (ARRAY['confirmed'::"text", 'paid'::"text", 'processing'::"text"])) AND ("o"."shipped_at" IS NULL))
          GROUP BY "voi"."product_id"
        )
 SELECT "p"."id" AS "product_id",
    "p"."name",
    COALESCE("p"."stock_qty", 0) AS "physical_stock",
    COALESCE("r"."reserved_qty", 0) AS "reserved_stock",
    (COALESCE("p"."stock_qty", 0) - COALESCE("r"."reserved_qty", 0)) AS "available_stock",
    "p"."warehouse_location",
    "c"."supplier_name"
   FROM (("public"."products" "p"
     LEFT JOIN "reserved" "r" ON (("r"."product_id" = "p"."id")))
     LEFT JOIN "public"."product_costs" "c" ON (("c"."product_id" = "p"."id")));


ALTER VIEW "public"."inventory_velocity" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."katalog_aile" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "marka_id" "uuid" NOT NULL,
    "kategori_id" "uuid" NOT NULL,
    "ust_aile_id" "uuid",
    "kod" "text" NOT NULL,
    "seri_kodu" "text",
    "ad_tr" "text" NOT NULL,
    "ad_en" "text",
    "kisa_ad_tr" "text",
    "kisa_ad_en" "text",
    "slug_tr" "text" NOT NULL,
    "slug_en" "text",
    "aciklama_tr" "text",
    "aciklama_en" "text",
    "kapak_gorsel_yol" "text",
    "sira" integer DEFAULT 0 NOT NULL,
    "durum" "text" DEFAULT 'taslak'::"text" NOT NULL,
    "kaynak" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "seri_kaydi" "jsonb",
    "olcu_cizimi" "jsonb",
    "tur_sira" integer DEFAULT 0 NOT NULL,
    CONSTRAINT "katalog_aile_durum_ck" CHECK (("durum" = ANY (ARRAY['taslak'::"text", 'yayinda'::"text", 'arsiv'::"text"]))),
    CONSTRAINT "katalog_aile_kapak_gorsel_yol_medya_ck" CHECK ((("kapak_gorsel_yol" IS NULL) OR ("kapak_gorsel_yol" ~ '^https://medya\.venthub\.com\.tr/[^\s"''()<>\\]+$'::"text"))),
    CONSTRAINT "katalog_aile_kod_ck" CHECK (("kod" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::"text")),
    CONSTRAINT "katalog_aile_olcu_cizimi_ck" CHECK ((("olcu_cizimi" IS NULL) OR (("jsonb_typeof"("olcu_cizimi") = 'object'::"text") AND ("octet_length"(("olcu_cizimi")::"text") <= 65536)))),
    CONSTRAINT "katalog_aile_seri_kaydi_ck" CHECK ((("seri_kaydi" IS NULL) OR (("jsonb_typeof"("seri_kaydi") = 'object'::"text") AND ("octet_length"(("seri_kaydi")::"text") <= 65536)))),
    CONSTRAINT "katalog_aile_slug_en_ck" CHECK ((("slug_en" IS NULL) OR ("slug_en" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::"text"))),
    CONSTRAINT "katalog_aile_slug_tr_ck" CHECK (("slug_tr" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::"text")),
    CONSTRAINT "katalog_aile_tur_sira_ck" CHECK (("tur_sira" >= 0)),
    CONSTRAINT "katalog_aile_yayinda_en_ck" CHECK ((("durum" <> 'yayinda'::"text") OR ((COALESCE("btrim"("ad_en"), ''::"text") <> ''::"text") AND ("slug_en" IS NOT NULL))))
);


ALTER TABLE "public"."katalog_aile" OWNER TO "postgres";


COMMENT ON TABLE "public"."katalog_aile" IS 'Seri, vitrin birimi. kod: kaynaktaki seri kimliği, değişmeyen iş anahtarı ve upsert hedefi (kiracı, kod); slug değişebilir. seri_kodu boş olabilir ve tekil DEĞİLDİR (eşleme kuralı Katalog''da; arama indeksi var). ust_aile_id doluysa üst aile aynı markadadır (kompozit FK, MATCH SIMPLE: boşken denetlenmez). Kategori yaprak olmalı kuralı M2 doğrulamasındadır (çapraz satır). ALT-245 M1.';



COMMENT ON COLUMN "public"."katalog_aile"."seri_kaydi" IS 'Seri sayfası içeriği (hangisi bana göre, yapı ve parçalar, aksesuarlar, ayrıntılar, SSS blokları, seri düzeyi ses etiketi). Nesne, ≤ 65536 bayt; blok yapısı Katalog betiğinde doğrulanır. Yazım yalnız paket kaynağı (katalog_yukle). ALT-356.';



COMMENT ON COLUMN "public"."katalog_aile"."olcu_cizimi" IS 'Seri ölçü çizimi ve harf → mm tablosu (KTL-178): {birim, harf[], cizim[{gorsel,kaynakSayfa,modeller}], olcu{sku:{harf:değer}}, kaynak}. Nesne, ≤ 65536 bayt. Yazım yalnız paket kaynağı (katalog_yukle). ALT-356.';



COMMENT ON COLUMN "public"."katalog_aile"."tur_sira" IS 'Tür (kategori) sayfasındaki seri sırası; küçük önce, eşitlikte sira ve kod. 0 = sıra verilmemiş (bugünkü hâl). `sira` aile içi / üst aile ızgarası sırası olarak kalır. Yazım yalnız paket kaynağı (katalog_yukle). KTL-225.';



CREATE TABLE IF NOT EXISTS "public"."katalog_aile_uygulama" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "aile_id" "uuid" NOT NULL,
    "alan_id" "uuid" NOT NULL,
    "durum" "text" DEFAULT 'taslak'::"text" NOT NULL,
    "kaynak" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "katalog_aile_uygulama_durum_ck" CHECK (("durum" = ANY (ARRAY['taslak'::"text", 'yayinda'::"text", 'arsiv'::"text"])))
);


ALTER TABLE "public"."katalog_aile_uygulama" OWNER TO "postgres";


COMMENT ON TABLE "public"."katalog_aile_uygulama" IS 'Seri ile uygulama alanı etiketi eşlemesi (seri-uygulama-etiket.json). ALT-245 M1.';



CREATE TABLE IF NOT EXISTS "public"."katalog_fiyat_listesi" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "kod" "text" NOT NULL,
    "segment" "text",
    "para_birimi" "text" NOT NULL,
    "gecerli_bas" timestamp with time zone,
    "gecerli_bit" timestamp with time zone,
    "aktif" boolean DEFAULT true NOT NULL,
    "durum" "text" DEFAULT 'taslak'::"text" NOT NULL,
    "kaynak" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "katalog_fiyat_listesi_durum_ck" CHECK (("durum" = ANY (ARRAY['taslak'::"text", 'yayinda'::"text", 'arsiv'::"text"]))),
    CONSTRAINT "katalog_fiyat_listesi_gecerlilik_ck" CHECK ((("gecerli_bit" IS NULL) OR ("gecerli_bas" IS NULL) OR ("gecerli_bit" > "gecerli_bas"))),
    CONSTRAINT "katalog_fiyat_listesi_kod_ck" CHECK (("kod" = ANY (ARRAY['standart'::"text", 'bayi'::"text", 'kurumsal'::"text"]))),
    CONSTRAINT "katalog_fiyat_listesi_para_birimi_ck" CHECK (("para_birimi" ~ '^[A-Z]{3}$'::"text"))
);


ALTER TABLE "public"."katalog_fiyat_listesi" OWNER TO "postgres";


COMMENT ON TABLE "public"."katalog_fiyat_listesi" IS 'Fiyat listeleri (standart, bayi, kurumsal). authenticated yalnız yönetici politikasıyla (katalog_fiyat_listesi_okuma_yonetici) ve kaynak kolonu hariç okur; anon için GRANT ve SELECT politikası YOKTUR. ALT-245 M1, ALT-430.';



CREATE TABLE IF NOT EXISTS "public"."katalog_kategori" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "ust_id" "uuid",
    "kademe" smallint NOT NULL,
    "kod" "text" NOT NULL,
    "baslik" boolean DEFAULT false NOT NULL,
    "slug_tr" "text",
    "slug_en" "text",
    "ad_tr" "text" NOT NULL,
    "ad_en" "text",
    "kisa_ad_tr" "text",
    "kisa_ad_en" "text",
    "ikon" "text",
    "gorsel_yol" "text",
    "aciklama_tr" "text",
    "aciklama_en" "text",
    "kart_kolonlari" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "sira" integer DEFAULT 0 NOT NULL,
    "durum" "text" DEFAULT 'taslak'::"text" NOT NULL,
    "kaynak" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "katalog_kategori_baslik_slug_ck" CHECK (("baslik" OR (("slug_tr" IS NOT NULL) AND ("slug_en" IS NOT NULL)))),
    CONSTRAINT "katalog_kategori_durum_ck" CHECK (("durum" = ANY (ARRAY['taslak'::"text", 'yayinda'::"text", 'arsiv'::"text"]))),
    CONSTRAINT "katalog_kategori_gorsel_yol_medya_ck" CHECK ((("gorsel_yol" IS NULL) OR ("gorsel_yol" ~ '^https://medya\.venthub\.com\.tr/[^\s"''()<>\\]+$'::"text"))),
    CONSTRAINT "katalog_kategori_kademe_ck" CHECK ((("kademe" >= 1) AND ("kademe" <= 3))),
    CONSTRAINT "katalog_kategori_kod_ck" CHECK (("kod" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::"text")),
    CONSTRAINT "katalog_kategori_slug_en_ck" CHECK ((("slug_en" IS NULL) OR ("slug_en" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::"text"))),
    CONSTRAINT "katalog_kategori_slug_tr_ck" CHECK (("slug_tr" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::"text")),
    CONSTRAINT "katalog_kategori_ust_kademe_ck" CHECK ((("ust_id" IS NULL) = ("kademe" = 1))),
    CONSTRAINT "katalog_kategori_ust_kendisi_degil_ck" CHECK (("ust_id" IS DISTINCT FROM "id")),
    CONSTRAINT "katalog_kategori_yayinda_en_ck" CHECK ((("durum" <> 'yayinda'::"text") OR (COALESCE("btrim"("ad_en"), ''::"text") <> ''::"text")))
);


ALTER TABLE "public"."katalog_kategori" OWNER TO "postgres";


COMMENT ON TABLE "public"."katalog_kategori" IS 'Kategori ağacı, 3 kademe (karar 410). Kod kanonik EN; görünen adres dile göre slug_tr/slug_en (karar 407). baslik=true: sayfasız başlık düğümü, slug boş olabilir (yalnız o satırda). Birincil ebeveyn ust_id; ikinci yerleşimler katalog_kategori_baglanti. Slug tekilliği yalnız dolu değerlerde geçerlidir (NULL''lar ayrı sayılır). gorsel_yol doluysa medya.venthub.com.tr adresidir. ALT-245 M1.';



CREATE TABLE IF NOT EXISTS "public"."katalog_kategori_aile_baglanti" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "kategori_id" "uuid" NOT NULL,
    "aile_id" "uuid" NOT NULL,
    "sira" integer DEFAULT 0 NOT NULL,
    "durum" "text" DEFAULT 'taslak'::"text" NOT NULL,
    "kaynak" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "katalog_kategori_aile_baglanti_durum_ck" CHECK (("durum" = ANY (ARRAY['taslak'::"text", 'yayinda'::"text", 'arsiv'::"text"])))
);


ALTER TABLE "public"."katalog_kategori_aile_baglanti" OWNER TO "postgres";


COMMENT ON TABLE "public"."katalog_kategori_aile_baglanti" IS 'Serinin ikinci (ve sonraki) kategori yerleşimi; birincil kategori katalog_aile.kategori_id (kaynakta atex-fans: avens-nimax ve avens-nimus). Yazıcı kümesi P. ALT-245 M2.';



CREATE TABLE IF NOT EXISTS "public"."katalog_kategori_baglanti" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "kategori_id" "uuid" NOT NULL,
    "ebeveyn_id" "uuid" NOT NULL,
    "sira" integer DEFAULT 0 NOT NULL,
    "durum" "text" DEFAULT 'taslak'::"text" NOT NULL,
    "kaynak" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "katalog_kategori_baglanti_durum_ck" CHECK (("durum" = ANY (ARRAY['taslak'::"text", 'yayinda'::"text", 'arsiv'::"text"]))),
    CONSTRAINT "katalog_kategori_baglanti_kendisi_degil_ck" CHECK (("kategori_id" <> "ebeveyn_id"))
);


ALTER TABLE "public"."katalog_kategori_baglanti" OWNER TO "postgres";


COMMENT ON TABLE "public"."katalog_kategori_baglanti" IS 'Kategorinin ikinci (ve sonraki) ebeveyn yerleşimi; birincil ebeveyn katalog_kategori.ust_id. ALT-245 M1.';



CREATE TABLE IF NOT EXISTS "public"."katalog_kategori_sss" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "kategori_id" "uuid" NOT NULL,
    "sira" integer DEFAULT 0 NOT NULL,
    "soru_tr" "text" NOT NULL,
    "soru_en" "text",
    "cevap_tr" "text" NOT NULL,
    "cevap_en" "text",
    "durum" "text" DEFAULT 'taslak'::"text" NOT NULL,
    "kaynak" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "katalog_kategori_sss_durum_ck" CHECK (("durum" = ANY (ARRAY['taslak'::"text", 'yayinda'::"text", 'arsiv'::"text"]))),
    CONSTRAINT "katalog_kategori_sss_yayinda_iki_dil_ck" CHECK ((("durum" <> 'yayinda'::"text") OR ((COALESCE("btrim"("soru_en"), ''::"text") <> ''::"text") AND (COALESCE("btrim"("cevap_en"), ''::"text") <> ''::"text"))))
);


ALTER TABLE "public"."katalog_kategori_sss" OWNER TO "postgres";


COMMENT ON TABLE "public"."katalog_kategori_sss" IS 'Grup (kategori) soru-cevapları. Yayında iki dil de dolu. ALT-245 M1.';



CREATE TABLE IF NOT EXISTS "public"."katalog_marka" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "kod" "text" NOT NULL,
    "ad" "text" NOT NULL,
    "slug" "text" NOT NULL,
    "logo_yol" "text",
    "foto_yollari" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "mensei_tr" "text",
    "mensei_en" "text",
    "kurulus_yili" smallint,
    "merkez" "text",
    "grup" "text",
    "web_url" "text",
    "yetkili_distributor" boolean DEFAULT false NOT NULL,
    "sira" integer DEFAULT 0 NOT NULL,
    "durum" "text" DEFAULT 'taslak'::"text" NOT NULL,
    "kaynak" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "katalog_marka_durum_ck" CHECK (("durum" = ANY (ARRAY['taslak'::"text", 'yayinda'::"text", 'arsiv'::"text"]))),
    CONSTRAINT "katalog_marka_foto_yollari_medya_ck" CHECK ((("cardinality"("foto_yollari") = 0) OR (("array_to_string"("foto_yollari", '
'::"text") ~ '^https://medya\.venthub\.com\.tr/[^\s"''()<>\\]+(\nhttps://medya\.venthub\.com\.tr/[^\s"''()<>\\]+)*$'::"text") AND (("length"("array_to_string"("foto_yollari", '
'::"text")) - "length"("replace"("array_to_string"("foto_yollari", '
'::"text"), '
'::"text", ''::"text"))) = ("cardinality"("foto_yollari") - 1))))),
    CONSTRAINT "katalog_marka_kod_ck" CHECK (("kod" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::"text")),
    CONSTRAINT "katalog_marka_kurulus_yili_ck" CHECK ((("kurulus_yili" IS NULL) OR (("kurulus_yili" >= 1800) AND ("kurulus_yili" <= 2100)))),
    CONSTRAINT "katalog_marka_logo_yol_medya_ck" CHECK ((("logo_yol" IS NULL) OR ("logo_yol" ~ '^https://medya\.venthub\.com\.tr/[^\s"''()<>\\]+$'::"text"))),
    CONSTRAINT "katalog_marka_slug_ck" CHECK (("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::"text")),
    CONSTRAINT "katalog_marka_web_url_https_ck" CHECK ((("web_url" IS NULL) OR ("web_url" ~ '^https://[A-Za-z0-9.-]+(:[0-9]+)?(/[^\s"''()<>\\]*)?$'::"text")))
);


ALTER TABLE "public"."katalog_marka" OWNER TO "postgres";


COMMENT ON TABLE "public"."katalog_marka" IS 'Marka bilgisi. yetkili_distributor liste gelene kadar hepsi false (taslak §7 madde 5). logo_yol ve foto_yollari (her öğe) medya.venthub.com.tr adresidir; web_url https ve kullanıcı bilgisiz host içerir. ALT-245 M1.';



CREATE TABLE IF NOT EXISTS "public"."katalog_model" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "aile_id" "uuid" NOT NULL,
    "sku" "text" NOT NULL,
    "model_kodu" "text",
    "ad_tr" "text" NOT NULL,
    "ad_en" "text",
    "kisa_aciklama_tr" "text",
    "kisa_aciklama_en" "text",
    "slug_tr" "text" NOT NULL,
    "slug_en" "text",
    "teknik" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "ekstra" "jsonb",
    "kontrol" "text",
    "teklif_modu" boolean DEFAULT true NOT NULL,
    "kdv_orani" numeric(5,2) DEFAULT 20 NOT NULL,
    "durum" "text" DEFAULT 'taslak'::"text" NOT NULL,
    "kaynak" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "hiz_profili" "jsonb",
    "hiz_profili_kaynak" "jsonb",
    "isi_egrisi" "jsonb",
    "isi_egrisi_kaynak" "jsonb",
    "sira" integer,
    CONSTRAINT "katalog_model_durum_ck" CHECK (("durum" = ANY (ARRAY['taslak'::"text", 'yayinda'::"text", 'arsiv'::"text"]))),
    CONSTRAINT "katalog_model_ekstra_dizi_ck" CHECK ((("ekstra" IS NULL) OR ("jsonb_typeof"("ekstra") = 'array'::"text"))),
    CONSTRAINT "katalog_model_hiz_profili_dizi_ck" CHECK ((("hiz_profili" IS NULL) OR ("jsonb_typeof"("hiz_profili") = 'array'::"text"))),
    CONSTRAINT "katalog_model_hiz_profili_kaynak_ck" CHECK ((("hiz_profili" IS NULL) OR (("hiz_profili_kaynak" IS NOT NULL) AND ((("jsonb_typeof"("hiz_profili_kaynak") = 'object'::"text") AND ("hiz_profili_kaynak" <> '{}'::"jsonb")) OR (("jsonb_typeof"("hiz_profili_kaynak") = 'string'::"text") AND ("btrim"(("hiz_profili_kaynak" #>> '{}'::"text"[])) <> ''::"text")))))),
    CONSTRAINT "katalog_model_isi_egrisi_dizi_ck" CHECK ((("isi_egrisi" IS NULL) OR ("jsonb_typeof"("isi_egrisi") = 'array'::"text"))),
    CONSTRAINT "katalog_model_isi_egrisi_kaynak_ck" CHECK ((("isi_egrisi" IS NULL) OR (("isi_egrisi_kaynak" IS NOT NULL) AND ((("jsonb_typeof"("isi_egrisi_kaynak") = 'object'::"text") AND ("isi_egrisi_kaynak" <> '{}'::"jsonb")) OR (("jsonb_typeof"("isi_egrisi_kaynak") = 'string'::"text") AND ("btrim"(("isi_egrisi_kaynak" #>> '{}'::"text"[])) <> ''::"text")))))),
    CONSTRAINT "katalog_model_kdv_orani_ck" CHECK ((("kdv_orani" >= (0)::numeric) AND ("kdv_orani" <= (100)::numeric))),
    CONSTRAINT "katalog_model_kontrol_ck" CHECK ((("kontrol" IS NULL) OR ("btrim"("kontrol") <> ''::"text"))),
    CONSTRAINT "katalog_model_sira_ck" CHECK ((("sira" IS NULL) OR ("sira" > 0))),
    CONSTRAINT "katalog_model_sku_ck" CHECK (("sku" ~ '^[A-Z0-9-]+$'::"text")),
    CONSTRAINT "katalog_model_slug_en_ck" CHECK ((("slug_en" IS NULL) OR ("slug_en" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::"text"))),
    CONSTRAINT "katalog_model_slug_tr_ck" CHECK (("slug_tr" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::"text")),
    CONSTRAINT "katalog_model_teknik_nesne_ck" CHECK (("jsonb_typeof"("teknik") = 'object'::"text")),
    CONSTRAINT "katalog_model_yayinda_ad_en_ck" CHECK ((("durum" <> 'yayinda'::"text") OR (COALESCE("btrim"("ad_en"), ''::"text") <> ''::"text"))),
    CONSTRAINT "katalog_model_yayinda_slug_ck" CHECK ((("durum" <> 'yayinda'::"text") OR ("slug_en" IS NOT NULL)))
);


ALTER TABLE "public"."katalog_model" OWNER TO "postgres";


COMMENT ON TABLE "public"."katalog_model" IS 'SKU. Slug tekil DEĞİLDİR (kaynakta aynı slug''lı modeller var); adres <slug>-p-<sku> ve adres dizgisi (kiracı, slug || ''-p-'' || lower(sku)) TR ve EN için tekildir. Adres slug ve sku''ya bölünmez; arama aynı ifadeyle eşitlik araması yapar (indeks bunu karşılar). teknik anahtarları katalog_ozellik sözlüğündedir. ekstra: katalog tablosundan gelen ek satırlar, dizi olarak [ {tr,en} etiket, değer, birim ] üçlüleri (kaynakta lineo-quiet, model düzeyinde); kontrol: hız kontrol tipi (kaynakta kademeli), boş olmayan metin. Satıştaysa geçerli standart fiyat şartı M2 doğrulamasındadır. ALT-245 M1.';



COMMENT ON COLUMN "public"."katalog_model"."hiz_profili" IS 'Hava perdesi hız profili: nokta dizisi (m, m/s). Doluysa hiz_profili_kaynak da dolu olmak zorundadır. ALT-245 M2.';



COMMENT ON COLUMN "public"."katalog_model"."isi_egrisi" IS 'Isı eğrisi: nokta dizisi. Doluysa isi_egrisi_kaynak da dolu olmak zorundadır. ALT-245 M2.';



COMMENT ON COLUMN "public"."katalog_model"."sira" IS 'Seri sayfasındaki model sırası; küçük önce. NULL = sıra verilmemiş (bugünkü hâl); dolu ise > 0. YALNIZ sıralama içindir, benzersiz DEĞİLDİR. Yazım yalnız paket kaynağı (katalog_yukle). ALT-415.';



CREATE TABLE IF NOT EXISTS "public"."katalog_model_fiyat" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "model_id" "uuid" NOT NULL,
    "liste_id" "uuid" NOT NULL,
    "para_birimi" "text" NOT NULL,
    "net" numeric(14,4) NOT NULL,
    "kdv_orani" numeric(5,2) NOT NULL,
    "brut" numeric(14,4) GENERATED ALWAYS AS (("net" * ((1)::numeric + ("kdv_orani" / (100)::numeric)))) STORED,
    "gecerli_bas" timestamp with time zone NOT NULL,
    "gecerli_bit" timestamp with time zone,
    "turetilmis" boolean DEFAULT false NOT NULL,
    "durum" "text" DEFAULT 'taslak'::"text" NOT NULL,
    "kaynak" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "katalog_model_fiyat_durum_ck" CHECK (("durum" = ANY (ARRAY['taslak'::"text", 'yayinda'::"text", 'arsiv'::"text"]))),
    CONSTRAINT "katalog_model_fiyat_gecerlilik_ck" CHECK ((("gecerli_bit" IS NULL) OR ("gecerli_bit" > "gecerli_bas"))),
    CONSTRAINT "katalog_model_fiyat_kdv_orani_ck" CHECK ((("kdv_orani" >= (0)::numeric) AND ("kdv_orani" <= (100)::numeric))),
    CONSTRAINT "katalog_model_fiyat_net_pozitif_ck" CHECK (("net" > (0)::numeric)),
    CONSTRAINT "katalog_model_fiyat_para_birimi_ck" CHECK (("para_birimi" ~ '^[A-Z]{3}$'::"text"))
);


ALTER TABLE "public"."katalog_model_fiyat" OWNER TO "postgres";


COMMENT ON TABLE "public"."katalog_model_fiyat" IS 'Model fiyatı. net kaynaktır, brut türetilir. authenticated yalnız yönetici politikasıyla (katalog_model_fiyat_okuma_yonetici) ve kaynak kolonu hariç okur; anon için GRANT ve SELECT politikası YOKTUR; görünür fiyatın tek yolu vitrin_fiyat (M2). ALT-245 M1, ALT-430.';



CREATE TABLE IF NOT EXISTS "public"."katalog_model_gorsel" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "model_id" "uuid" NOT NULL,
    "yol" "text" NOT NULL,
    "foto_turu" "text" NOT NULL,
    "sira" integer DEFAULT 0 NOT NULL,
    "alt_tr" "text",
    "alt_en" "text",
    "durum" "text" DEFAULT 'taslak'::"text" NOT NULL,
    "kaynak" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "katalog_model_gorsel_durum_ck" CHECK (("durum" = ANY (ARRAY['taslak'::"text", 'yayinda'::"text", 'arsiv'::"text"]))),
    CONSTRAINT "katalog_model_gorsel_foto_turu_ck" CHECK (("foto_turu" = ANY (ARRAY['model'::"text", 'seri'::"text"]))),
    CONSTRAINT "katalog_model_gorsel_yol_medya_ck" CHECK (("yol" ~ '^https://medya\.venthub\.com\.tr/[^\s"''()<>\\]+$'::"text"))
);


ALTER TABLE "public"."katalog_model_gorsel" OWNER TO "postgres";


COMMENT ON TABLE "public"."katalog_model_gorsel" IS 'Model galerisi. yol mutlak https medya adresidir ve medya.venthub.com.tr host''una sabittir (kullanıcı bilgisi, başka host, hostsuz adres, boşluk ve ( ) " '' < > \ reddedilir; çok kiracılı genişlemede host değişirse kısıt migration ile değişir). foto_turu: model = modelin kendi fotoğrafı, seri = seri fotoğrafı (model fotoğrafı gibi sunulmaz); varsayılanı yoktur. Aynı yol bir modelde bir kez bulunur (kaynaktaki tekrarlar pakette tekilleştirilir). ALT-245 M1.';



CREATE TABLE IF NOT EXISTS "public"."katalog_model_kademe" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "model_id" "uuid" NOT NULL,
    "kademe_no" smallint NOT NULL,
    "etiket_tr" "text",
    "etiket_en" "text",
    "guc_w" numeric(10,2),
    "akim_a" numeric(8,3),
    "devir_dk" integer,
    "debi_m3h" numeric(12,2),
    "basinc_pa" numeric(12,2),
    "ses_lp_dba" numeric(5,1),
    "egri_pq" "jsonb",
    "egri_pw" "jsonb",
    "ses_lw" "jsonb",
    "ses_lp" "jsonb",
    "basinc_turu" "text",
    "kalite" "text",
    "durum" "text" DEFAULT 'taslak'::"text" NOT NULL,
    "kaynak" "jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "ses_lp_mesafe_m" numeric(3,1),
    "ses_lp_olcut" "text",
    CONSTRAINT "katalog_model_kademe_basinc_turu_ck" CHECK (("basinc_turu" = ANY (ARRAY['statik'::"text", 'toplam'::"text"]))),
    CONSTRAINT "katalog_model_kademe_durum_ck" CHECK (("durum" = ANY (ARRAY['taslak'::"text", 'yayinda'::"text", 'arsiv'::"text"]))),
    CONSTRAINT "katalog_model_kademe_egri_dizi_ck" CHECK (((("egri_pq" IS NULL) OR ("jsonb_typeof"("egri_pq") = 'array'::"text")) AND (("egri_pw" IS NULL) OR ("jsonb_typeof"("egri_pw") = 'array'::"text")))),
    CONSTRAINT "katalog_model_kademe_kademe_no_ck" CHECK (("kademe_no" >= 1)),
    CONSTRAINT "katalog_model_kademe_kaynak_ck" CHECK (((("jsonb_typeof"("kaynak") = 'object'::"text") AND ("kaynak" <> '{}'::"jsonb")) OR (("jsonb_typeof"("kaynak") = 'string'::"text") AND ("btrim"(("kaynak" #>> '{}'::"text"[])) <> ''::"text")))),
    CONSTRAINT "katalog_model_kademe_olcu_negatif_degil_ck" CHECK (((COALESCE("guc_w", (0)::numeric) >= (0)::numeric) AND (COALESCE("akim_a", (0)::numeric) >= (0)::numeric) AND (COALESCE("devir_dk", 0) >= 0) AND (COALESCE("debi_m3h", (0)::numeric) >= (0)::numeric) AND (COALESCE("basinc_pa", (0)::numeric) >= (0)::numeric) AND (COALESCE("ses_lp_dba", (0)::numeric) >= (0)::numeric))),
    CONSTRAINT "katalog_model_kademe_ses_lp_mesafe_ck" CHECK ((("ses_lp_mesafe_m" IS NULL) OR ("ses_lp_mesafe_m" > (0)::numeric))),
    CONSTRAINT "katalog_model_kademe_ses_lp_olcut_ck" CHECK ((("ses_lp_olcut" IS NULL) OR ("ses_lp_olcut" = ANY (ARRAY['olculen'::"text", 'hesaplanan'::"text", 'turetilen'::"text"])))),
    CONSTRAINT "katalog_model_kademe_ses_nesne_ck" CHECK (((("ses_lw" IS NULL) OR ("jsonb_typeof"("ses_lw") = 'object'::"text")) AND (("ses_lp" IS NULL) OR ("jsonb_typeof"("ses_lp") = 'object'::"text"))))
);


ALTER TABLE "public"."katalog_model_kademe" OWNER TO "postgres";


COMMENT ON TABLE "public"."katalog_model_kademe" IS 'Hız kademesi başına ses ve eğri verisi. kaynak (jsonb) zorunlu: tek metin, {tr,en} nesnesi ya da formülle üretilen eğri için {"tur":"turetilmis","yontem":...}; hangi eğrinin hangi biçimle gireceği kuralı Katalog ile M2 doğrulamasındadır. etiket_tr/etiket_en kademe adı (en düşük, orta, en yüksek). basinc_turu eğri bilgisidir (statik | toplam) ve boş olabilir. ses_lw ve ses_lp yalnız nesnedir ({emis, ufleme, govde}, kademe başına; dizi ve skaler reddedilir); egri_pq ve egri_pw dizidir. Eğri [x,y] x artan kuralı M2 doğrulamasındadır. ALT-245 M1.';



COMMENT ON COLUMN "public"."katalog_model_kademe"."ses_lp_mesafe_m" IS 'Ses basıncı (ses_lp_dba) ölçüm mesafesi, metre; null = bilinmiyor. ALT-356.';



COMMENT ON COLUMN "public"."katalog_model_kademe"."ses_lp_olcut" IS 'Ses basıncı değerinin kaynağı: olculen | hesaplanan | turetilen; null = belirtilmemiş. ALT-356.';



CREATE TABLE IF NOT EXISTS "public"."katalog_model_stok" (
    "model_id" "uuid" NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "stok_adedi" integer DEFAULT 0 NOT NULL,
    "dusuk_stok_esigi" integer,
    "depo_yeri" "text",
    "barkod" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "katalog_model_stok_esik_ck" CHECK ((("dusuk_stok_esigi" IS NULL) OR ("dusuk_stok_esigi" >= 0))),
    CONSTRAINT "katalog_model_stok_stok_adedi_ck" CHECK (("stok_adedi" >= 0))
);


ALTER TABLE "public"."katalog_model_stok" OWNER TO "postgres";


COMMENT ON TABLE "public"."katalog_model_stok" IS 'Yalnız yönetici (katalog_model_stok_okuma_yonetici). Vitrin yalnız RPC üzerinden stokta bool görür (M2). ALT-245 M1, ALT-430.';



COMMENT ON COLUMN "public"."katalog_model_stok"."stok_adedi" IS 'TÜRETİLMİŞ ÖZET (K19, ALT-301): panel ve paket yazamaz. Tek yazan, Adım B''de stok_hareket tetiğinin çağıracağı fonksiyondur (katalog.cagiran = stok_hareket). Denetim izine atla:stok_adedi ile yazılmaz; her hareket kendi defteridir.';



CREATE TABLE IF NOT EXISTS "public"."katalog_ozellik" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "anahtar" "text" NOT NULL,
    "etiket_tr" "text" NOT NULL,
    "etiket_en" "text",
    "grup" "text" NOT NULL,
    "birim" "text",
    "sira" integer DEFAULT 0 NOT NULL,
    "bicim" "text",
    "durum" "text" DEFAULT 'taslak'::"text" NOT NULL,
    "kaynak" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "katalog_ozellik_anahtar_ck" CHECK (("anahtar" ~ '^[a-z0-9]+([-_][a-z0-9]+)*$'::"text")),
    CONSTRAINT "katalog_ozellik_durum_ck" CHECK (("durum" = ANY (ARRAY['taslak'::"text", 'yayinda'::"text", 'arsiv'::"text"])))
);


ALTER TABLE "public"."katalog_ozellik" OWNER TO "postgres";


COMMENT ON TABLE "public"."katalog_ozellik" IS 'Özellik sözlüğü. Kullanımdaki anahtar silinmez (fiziksel silme yok). ALT-245 M1.';



CREATE TABLE IF NOT EXISTS "public"."katalog_ozellik_deger" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "ozellik_id" "uuid" NOT NULL,
    "kod" "text" NOT NULL,
    "etiket_tr" "text" NOT NULL,
    "etiket_en" "text",
    "sira" integer DEFAULT 0 NOT NULL,
    "durum" "text" DEFAULT 'taslak'::"text" NOT NULL,
    "kaynak" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "katalog_ozellik_deger_durum_ck" CHECK (("durum" = ANY (ARRAY['taslak'::"text", 'yayinda'::"text", 'arsiv'::"text"]))),
    CONSTRAINT "katalog_ozellik_deger_kod_ck" CHECK (("kod" ~ '^[a-z0-9]+([-_][a-z0-9]+)*$'::"text"))
);


ALTER TABLE "public"."katalog_ozellik_deger" OWNER TO "postgres";


COMMENT ON TABLE "public"."katalog_ozellik_deger" IS 'Kapalı değerli özelliklerin değer sözlüğü (atış yönü, kablo tipi gibi). ALT-245 M1.';



CREATE TABLE IF NOT EXISTS "public"."katalog_ozellik_grup" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "kod" "text" NOT NULL,
    "etiket_tr" "text" NOT NULL,
    "etiket_en" "text",
    "sira" integer DEFAULT 0 NOT NULL,
    "durum" "text" DEFAULT 'taslak'::"text" NOT NULL,
    "kaynak" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "katalog_ozellik_grup_durum_ck" CHECK (("durum" = ANY (ARRAY['taslak'::"text", 'yayinda'::"text", 'arsiv'::"text"]))),
    CONSTRAINT "katalog_ozellik_grup_kod_ck" CHECK (("kod" ~ '^[a-z0-9]+([-_][a-z0-9]+)*$'::"text"))
);


ALTER TABLE "public"."katalog_ozellik_grup" OWNER TO "postgres";


COMMENT ON TABLE "public"."katalog_ozellik_grup" IS 'Özellik grup listesi (performans, elektrik, olcu ...). ALT-245 M1.';



CREATE TABLE IF NOT EXISTS "public"."katalog_tazeleme_kuyrugu" (
    "id" bigint NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "tablo" "text" NOT NULL,
    "kayit_id" "uuid" NOT NULL,
    "surum" bigint DEFAULT 1 NOT NULL,
    "durum" "text" DEFAULT 'bekliyor'::"text" NOT NULL,
    "eski_kayit" "jsonb",
    "yeni_kayit" "jsonb",
    "ilk_zaman" timestamp with time zone DEFAULT "clock_timestamp"() NOT NULL,
    "son_zaman" timestamp with time zone DEFAULT "clock_timestamp"() NOT NULL,
    "deneme" integer DEFAULT 0 NOT NULL,
    "sonraki_deneme_zamani" timestamp with time zone,
    "gonderim_zamani" timestamp with time zone,
    "istek_id" bigint,
    "gonderilen_surum" bigint,
    "son_hata" "text",
    CONSTRAINT "katalog_tazeleme_kuyrugu_durum_ck" CHECK (("durum" = ANY (ARRAY['bekliyor'::"text", 'gonderildi'::"text", 'gecici_hata'::"text", 'kalici_hata'::"text"]))),
    CONSTRAINT "katalog_tazeleme_kuyrugu_tablo_ck" CHECK ((("char_length"("tablo") >= 1) AND ("char_length"("tablo") <= 128)))
);


ALTER TABLE "public"."katalog_tazeleme_kuyrugu" OWNER TO "postgres";


COMMENT ON TABLE "public"."katalog_tazeleme_kuyrugu" IS 'ALT-313: katalog değişimlerinin yeni siteye toplu (BATCH) tazeleme kuyruğu. (tenant_id, tablo, kayit_id) tekil; satır başına istek YOK. Yalnız tetik ve katalog_tazeleme_bosalt yazar.';



ALTER TABLE "public"."katalog_tazeleme_kuyrugu" ALTER COLUMN "id" ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME "public"."katalog_tazeleme_kuyrugu_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."katalog_ust_aile" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "marka_id" "uuid" NOT NULL,
    "kod" "text" NOT NULL,
    "ad" "text" NOT NULL,
    "slug_tr" "text" NOT NULL,
    "slug_en" "text",
    "sira" integer DEFAULT 0 NOT NULL,
    "durum" "text" DEFAULT 'taslak'::"text" NOT NULL,
    "kaynak" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "icerik" "jsonb",
    CONSTRAINT "katalog_ust_aile_durum_ck" CHECK (("durum" = ANY (ARRAY['taslak'::"text", 'yayinda'::"text", 'arsiv'::"text"]))),
    CONSTRAINT "katalog_ust_aile_icerik_ck" CHECK ((("icerik" IS NULL) OR (("jsonb_typeof"("icerik") = 'object'::"text") AND ("octet_length"(("icerik")::"text") <= 65536)))),
    CONSTRAINT "katalog_ust_aile_kod_ck" CHECK (("kod" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::"text")),
    CONSTRAINT "katalog_ust_aile_slug_en_ck" CHECK ((("slug_en" IS NULL) OR ("slug_en" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::"text"))),
    CONSTRAINT "katalog_ust_aile_slug_tr_ck" CHECK (("slug_tr" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::"text")),
    CONSTRAINT "katalog_ust_aile_yayinda_en_ck" CHECK ((("durum" <> 'yayinda'::"text") OR ("slug_en" IS NOT NULL)))
);


ALTER TABLE "public"."katalog_ust_aile" OWNER TO "postgres";


COMMENT ON TABLE "public"."katalog_ust_aile" IS 'Üst aile sayfası (çok serili ürün hattı; kaynak aileSayfa). Seriler katalog_aile.ust_aile_id ile bağlanır. ALT-245 M1.';



COMMENT ON COLUMN "public"."katalog_ust_aile"."icerik" IS 'Seri ailesi sayfası içeriği (iddia, seri kodu başına özet metni ve sınır, kaynak satırı, SSS, katalog modu metinleri; her metin {tr,en}). Nesne, ≤ 65536 bayt; blok yapısı Katalog betiğinde doğrulanır. Yazım yalnız paket kaynağı (katalog_yukle). KTL-224.';



CREATE TABLE IF NOT EXISTS "public"."kullanici_riza" (
    "id" bigint NOT NULL,
    "tenant_id" "uuid" DEFAULT "public"."jwt_tenant_id"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "tur" "text" NOT NULL,
    "verildi_at" timestamp with time zone,
    "geri_alindi_at" timestamp with time zone,
    "metin_surumu" "text",
    "metin_hash" "text",
    "kaynak" "text" NOT NULL,
    CONSTRAINT "kullanici_riza_hash_ck" CHECK ((("metin_hash" IS NULL) OR ("metin_hash" ~ '^[0-9a-f]{64}$'::"text"))),
    CONSTRAINT "kullanici_riza_kaynak_ck" CHECK (("kaynak" = ANY (ARRAY['hesap'::"text", 'odeme'::"text"]))),
    CONSTRAINT "kullanici_riza_metin_ck" CHECK ((("verildi_at" IS NULL) OR (("metin_surumu" IS NOT NULL) AND ("metin_hash" IS NOT NULL)))),
    CONSTRAINT "kullanici_riza_olay_ck" CHECK (("num_nonnulls"("verildi_at", "geri_alindi_at") = 1)),
    CONSTRAINT "kullanici_riza_surum_ck" CHECK ((("metin_surumu" IS NULL) OR (("char_length"("metin_surumu") >= 1) AND ("char_length"("metin_surumu") <= 60)))),
    CONSTRAINT "kullanici_riza_tur_ck" CHECK (("tur" = 'sepet_hatirlatma'::"text"))
);


ALTER TABLE "public"."kullanici_riza" OWNER TO "postgres";


COMMENT ON TABLE "public"."kullanici_riza" IS 'Hesabım iletişim izni (açık rıza) KANIT defteri, yalnız-ekleme: satır güncellenmez/silinmez; geri çekme geri_alindi_at dolu yeni satırdır; güncel durum = (user_id, tenant_id, tur) için en büyük id. İstemci rolleri tabloya doğrudan erişemez; yazım yalnız riza_ver/riza_geri_al, okuma riza_durumum (DEFINER, auth.uid()). ALT-399.';



COMMENT ON COLUMN "public"."kullanici_riza"."user_id" IS 'Rızayı veren oturumun kullanıcısı (auth.uid()); FK yok (migration başlığı madde 8, KVKK açık kalem).';



COMMENT ON COLUMN "public"."kullanici_riza"."metin_surumu" IS 'Gösterilen rıza metninin sürümü (sunucu katmanı sabiti); rıza veren satırda zorunlu.';



COMMENT ON COLUMN "public"."kullanici_riza"."metin_hash" IS 'Gösterilen rıza metninin SHA-256 özeti (onaltılık, 64 karakter); rıza veren satırda zorunlu.';



ALTER TABLE "public"."kullanici_riza" ALTER COLUMN "id" ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME "public"."kullanici_riza_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."kullanici_rol" (
    "tenant_id" "uuid" NOT NULL,
    "kullanici_id" "uuid" NOT NULL,
    "rol_id" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."kullanici_rol" OWNER TO "postgres";


COMMENT ON TABLE "public"."kullanici_rol" IS 'Kullanıcıya atanan rol (sistem rolü, ör. muhasebe, ya da firma rolü). Satır yoksa user_profiles.role. user_profiles.role = ''user'' ise yok sayılır. Yazma grant''i yok. ALT-276 ERP-1a.';



CREATE TABLE IF NOT EXISTS "public"."kullanici_tercih" (
    "tenant_id" "uuid" NOT NULL,
    "kullanici_id" "uuid" NOT NULL,
    "anahtar" "text" NOT NULL,
    "deger" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "kullanici_tercih_anahtar_ck" CHECK ((("char_length"("anahtar") >= 1) AND ("char_length"("anahtar") <= 80))),
    CONSTRAINT "kullanici_tercih_deger_ck" CHECK (("octet_length"(("deger")::"text") <= 16384))
);


ALTER TABLE "public"."kullanici_tercih" OWNER TO "postgres";


COMMENT ON TABLE "public"."kullanici_tercih" IS 'Kullanıcı tercihi: anahtar/değer kabı (alanlar prototipte yok, uydurulmaz). Yalnız satır sahibi (panel kullanıcısı) okur ve yazar. KVKK: kullanıcı silinince satırlar düşer; anonymize_user_personal_data ERP-1b''de kapsar. ALT-276 ERP-1a.';



CREATE TABLE IF NOT EXISTS "public"."misafir_sepet" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "belirtec_ozeti" "text" NOT NULL,
    "sir_surumu" integer NOT NULL,
    "istek_anahtari" "uuid" NOT NULL,
    "govde_ozeti" "text" NOT NULL,
    "durum" "text" DEFAULT 'hazir'::"text" NOT NULL,
    "son_kullanma" timestamp with time zone NOT NULL,
    "kalemler" "jsonb" NOT NULL,
    "ara_toplam_net_kurus" bigint NOT NULL,
    "kdv_kurus" bigint NOT NULL,
    "kargo_kurus" bigint DEFAULT 0 NOT NULL,
    "kargo_kdv_kurus" bigint DEFAULT 0 NOT NULL,
    "genel_toplam_kurus" bigint NOT NULL,
    "para_birimi" "text" DEFAULT 'TRY'::"text" NOT NULL,
    "teslim_yontemi" "text" NOT NULL,
    "istemci_ozeti" "text",
    "siparis_id" "uuid",
    "kullanildi_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "misafir_sepet_belirtec_ozeti_ck" CHECK (("belirtec_ozeti" ~ '^[0-9a-f]{64}$'::"text")),
    CONSTRAINT "misafir_sepet_durum_ck" CHECK (("durum" = ANY (ARRAY['hazir'::"text", 'kullanildi'::"text", 'iptal'::"text"]))),
    CONSTRAINT "misafir_sepet_govde_ozeti_ck" CHECK (("govde_ozeti" ~ '^[0-9a-f]{64}$'::"text")),
    CONSTRAINT "misafir_sepet_istemci_ozeti_ck" CHECK ((("istemci_ozeti" IS NULL) OR ("istemci_ozeti" ~ '^[0-9a-f]{64}$'::"text"))),
    CONSTRAINT "misafir_sepet_kalemler_ck" CHECK ((("jsonb_typeof"("kalemler") = 'array'::"text") AND (("jsonb_array_length"("kalemler") >= 1) AND ("jsonb_array_length"("kalemler") <= 50)))),
    CONSTRAINT "misafir_sepet_kullanildi_ck" CHECK ((("durum" <> 'kullanildi'::"text") OR (("kullanildi_at" IS NOT NULL) AND ("siparis_id" IS NOT NULL)))),
    CONSTRAINT "misafir_sepet_para_birimi_ck" CHECK (("para_birimi" ~ '^[A-Z]{3}$'::"text")),
    CONSTRAINT "misafir_sepet_sir_surumu_ck" CHECK (("sir_surumu" >= 1)),
    CONSTRAINT "misafir_sepet_son_kullanma_ck" CHECK (("son_kullanma" <= ("created_at" + '01:00:00'::interval))),
    CONSTRAINT "misafir_sepet_teslim_yontemi_ck" CHECK (("teslim_yontemi" ~ '^[a-z_]{1,32}$'::"text")),
    CONSTRAINT "misafir_sepet_toplam_ck" CHECK (("genel_toplam_kurus" = (("ara_toplam_net_kurus" + "kdv_kurus") + "kargo_kurus"))),
    CONSTRAINT "misafir_sepet_tutarlar_ck" CHECK ((("ara_toplam_net_kurus" >= 0) AND ("kdv_kurus" >= 0) AND ("kargo_kurus" >= 0) AND ("kargo_kdv_kurus" >= 0) AND ("genel_toplam_kurus" >= 0)))
);


ALTER TABLE "public"."misafir_sepet" OWNER TO "postgres";


COMMENT ON TABLE "public"."misafir_sepet" IS 'Sunucuda dondurulmuş misafir/oturumlu sepet (STS-86). Tutarlar kuruş. Belirteç ham SAKLANMAZ: yalnız HMAC-SHA256 özeti. RLS açık, politika yok, anon/authenticated hak yok; yalnız service_role. hazir ve iptal kayıtlar süresi 24 saat önce dolmuşsa misafir_sepet_temizle ile silinir; kullanildi kayıtlar silinmez (istemci_ozeti sipariş anonimleştirilince NULL olur).';



COMMENT ON COLUMN "public"."misafir_sepet"."kalemler" IS 'Dondurulmuş kalemler (jsonb dizi, 1-50): katalog_model_id, sku, model_kodu, ad, adet, birim_brut_kurus, birim_net_kurus, kdv_orani, fiyat_listesi_id. net ve brüt BİRLİKTE dolu olmalı; net brütten türetilmez.';



COMMENT ON COLUMN "public"."misafir_sepet"."kargo_kurus" IS 'Kargo NET tutarı (kuruş). Toplamda net olarak girer; KDV kargo_kdv_kurus''ta.';



COMMENT ON COLUMN "public"."misafir_sepet"."kargo_kdv_kurus" IS 'Kargo KDV tutarı (kuruş), varsayılan 0. kdv_kurus bunu İÇERİR. kargo_kdv_orani anahtarı yoktur (plan §5).';



COMMENT ON COLUMN "public"."misafir_sepet"."istemci_ozeti" IS 'İstemci IP''sinin HMAC özeti (hex64); ham IP saklanmaz.';



COMMENT ON COLUMN "public"."misafir_sepet"."siparis_id" IS 'Tüketen siparişin kimliği; FK YOKTUR (sipariş silinse de kayıt tüketilmiş kalır; ters yönde venthub_orders.misafir_sepet_id FK vardır).';



CREATE TABLE IF NOT EXISTS "public"."order_attachments" (
    "id" "uuid" DEFAULT "extensions"."gen_random_uuid"() NOT NULL,
    "order_id" "uuid" NOT NULL,
    "filename" "text" NOT NULL,
    "file_path" "text" NOT NULL,
    "file_size" bigint,
    "mime_type" "text",
    "description" "text",
    "is_internal" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "created_by" "uuid",
    "tenant_id" "uuid" DEFAULT 'd3b07384-d113-495f-a558-8c38634e0000'::"uuid" NOT NULL,
    CONSTRAINT "order_attachments_file_size_check" CHECK (("file_size" > 0)),
    CONSTRAINT "order_attachments_filename_check" CHECK (("length"("filename") >= 1))
);


ALTER TABLE "public"."order_attachments" OWNER TO "postgres";


COMMENT ON TABLE "public"."order_attachments" IS '@graphql({"disabled": true})';



CREATE TABLE IF NOT EXISTS "public"."order_email_events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "order_id" "uuid" NOT NULL,
    "email_to" "text" NOT NULL,
    "subject" "text" NOT NULL,
    "provider" "text" DEFAULT 'resend'::"text" NOT NULL,
    "provider_message_id" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "status" "text",
    "error" "text",
    "kind" "text",
    CONSTRAINT "order_email_events_status_check" CHECK ((("status" IS NULL) OR ("status" = ANY (ARRAY['attempt'::"text", 'sent'::"text", 'failed'::"text"]))))
);


ALTER TABLE "public"."order_email_events" OWNER TO "postgres";


COMMENT ON TABLE "public"."order_email_events" IS '@graphql({"disabled": true})';



COMMENT ON COLUMN "public"."order_email_events"."status" IS 'attempt | sent | failed | NULL(eski satir). T137-VH: defter yalniz basariyi yazdigi surece "nicin gitmedi" sorusu cevapsiz kalir — atesle-unut cagrida sessiz kayip gorunmez. attempt = gonderim DENENDI, sonucu henuz yazilmadi. Terminal duruma HIC gecmeyen bir attempt satiri, uc ile damga arasinda OLEN bir cagrinin TEK izidir: e-posta gitmis olabilir ama damga atilmamistir, yani tekrar denemede MUKERRER gonderim olur. Bu satir o mukerrerligi ENGELLEMEZ, ACIKLANABILIR kilar.';



COMMENT ON COLUMN "public"."order_email_events"."kind" IS 'Bildirim turu (ornek: order_paid). T137-VH oncesi tek tur vardi ve adlandirilmamisti; defter cok turlu hale gelirken tur ADIYLA yazilmali, yoksa subject metnine bakmak gerekir.';



CREATE TABLE IF NOT EXISTS "public"."order_invoices" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "order_id" "uuid" NOT NULL,
    "invoice_no" "text" NOT NULL,
    "invoice_date" "date" NOT NULL,
    "invoice_type" "text",
    "issued_by" "uuid",
    "note" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "order_invoices_invoice_no_not_blank" CHECK (("btrim"("invoice_no") <> ''::"text"))
);


ALTER TABLE "public"."order_invoices" OWNER TO "postgres";


COMMENT ON TABLE "public"."order_invoices" IS 'T132-VH fatura defteri. Bir siparisin faturalandigi, BU TABLODA SATIRI OLMASINDAN anlasilir; boolean bayrak bilerek yoktur. Yasal kayit: UPDATE/DELETE politikasi yok.';



CREATE TABLE IF NOT EXISTS "public"."order_notes" (
    "id" "uuid" DEFAULT "extensions"."gen_random_uuid"() NOT NULL,
    "order_id" "uuid" NOT NULL,
    "user_id" "uuid" DEFAULT "auth"."uid"(),
    "note" "text" NOT NULL,
    "is_internal" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "tenant_id" "uuid" DEFAULT 'd3b07384-d113-495f-a558-8c38634e0000'::"uuid" NOT NULL,
    CONSTRAINT "order_notes_note_check" CHECK (("length"("note") >= 1))
);


ALTER TABLE "public"."order_notes" OWNER TO "postgres";


COMMENT ON TABLE "public"."order_notes" IS '@graphql({"disabled": true})';



CREATE TABLE IF NOT EXISTS "public"."order_number_counters" (
    "gun" "date" NOT NULL,
    "son_no" integer DEFAULT 0 NOT NULL,
    CONSTRAINT "order_number_counters_son_no_check" CHECK (("son_no" >= 0))
);


ALTER TABLE "public"."order_number_counters" OWNER TO "postgres";


COMMENT ON TABLE "public"."order_number_counters" IS 'RLS açık, istemci erişimi yok; yalnız service_role ve SECURITY DEFINER fonksiyonlar (ALT-135). REC-156: sipariş numarasının günlük sıra sayacı; yalnız generate_order_number() yazar.';



CREATE TABLE IF NOT EXISTS "public"."order_refund_events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "order_id" "uuid" NOT NULL,
    "amount" numeric(12,2) NOT NULL,
    "reason" "text",
    "actor_user_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "tenant_id" "uuid" DEFAULT 'd3b07384-d113-495f-a558-8c38634e0000'::"uuid" NOT NULL
);


ALTER TABLE "public"."order_refund_events" OWNER TO "postgres";


COMMENT ON TABLE "public"."order_refund_events" IS '@graphql({"disabled": true})';



CREATE TABLE IF NOT EXISTS "public"."organizations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" character varying(255) NOT NULL,
    "tier_level" integer DEFAULT 1,
    "is_active" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."organizations" OWNER TO "postgres";


COMMENT ON TABLE "public"."organizations" IS '@graphql({"disabled": true})';



CREATE TABLE IF NOT EXISTS "public"."payment_transactions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "transaction_id" "text" NOT NULL,
    "order_id" "uuid",
    "user_id" "uuid" NOT NULL,
    "amount" numeric(10,2) NOT NULL,
    "currency" "text" DEFAULT 'TRY'::"text" NOT NULL,
    "status" "text" NOT NULL,
    "payment_method" "text" NOT NULL,
    "provider_response" "jsonb",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "payment_transactions_status_check" CHECK (("status" = ANY (ARRAY['authorized'::"text", 'captured'::"text", 'failed'::"text", 'voided'::"text", 'refunded'::"text", 'partial_refunded'::"text"])))
);


ALTER TABLE "public"."payment_transactions" OWNER TO "postgres";


COMMENT ON TABLE "public"."payment_transactions" IS '@graphql({"disabled": true})';



CREATE TABLE IF NOT EXISTS "public"."price_lists" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" character varying(255) NOT NULL,
    "description" "text",
    "user_type" character varying(50) DEFAULT 'individual'::character varying,
    "is_active" boolean DEFAULT true,
    "effective_from" timestamp with time zone DEFAULT "now"(),
    "effective_to" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "tenant_id" "uuid" DEFAULT 'd3b07384-d113-495f-a558-8c38634e0000'::"uuid" NOT NULL
);


ALTER TABLE "public"."price_lists" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."pricing_policy" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" DEFAULT "public"."jwt_tenant_id"() NOT NULL,
    "scope" smallint NOT NULL,
    "product_id" "uuid",
    "brand_id" "uuid",
    "category_id" "uuid",
    "fx_lock" boolean DEFAULT false NOT NULL,
    "fx_frozen_rate" numeric,
    "frozen_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "frozen_by" "uuid",
    "note" "text",
    "is_active" boolean DEFAULT true NOT NULL,
    "priority" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_by" "uuid",
    CONSTRAINT "pricing_policy_lock_provenance" CHECK ((("fx_lock" = false) OR ("fx_frozen_rate" IS NOT NULL))),
    CONSTRAINT "pricing_policy_scope_check" CHECK ((("scope" >= 0) AND ("scope" <= 4))),
    CONSTRAINT "pricing_policy_scope_target" CHECK (((("scope" = ANY (ARRAY[0, 1])) AND ("product_id" IS NOT NULL) AND ("brand_id" IS NULL) AND ("category_id" IS NULL)) OR (("scope" = 2) AND ("brand_id" IS NOT NULL) AND ("product_id" IS NULL) AND ("category_id" IS NULL)) OR (("scope" = 3) AND ("category_id" IS NOT NULL) AND ("product_id" IS NULL) AND ("brand_id" IS NULL)) OR (("scope" = 4) AND ("product_id" IS NULL) AND ("brand_id" IS NULL) AND ("category_id" IS NULL))))
);


ALTER TABLE "public"."pricing_policy" OWNER TO "postgres";


COMMENT ON TABLE "public"."pricing_policy" IS 'Fiyat politikasi katmani (pricing-standard §8.3). Kural DEGIL ayar: "bu kapsam kur degisiminden etkilenmesin". Merdiven pricing_rule ile birebir ayni (scope ASC, priority DESC; en ozel kazanir). v1: yalniz fx_lock; display_currency/min_margin_pct tuketicileriyle birlikte eklenir.';



CREATE TABLE IF NOT EXISTS "public"."pricing_rule" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" DEFAULT "public"."jwt_tenant_id"() NOT NULL,
    "price_book_id" "uuid",
    "scope" smallint NOT NULL,
    "product_id" "uuid",
    "brand_id" "uuid",
    "category_id" "uuid",
    "method" "text" NOT NULL,
    "base" "text" DEFAULT 'cost'::"text" NOT NULL,
    "margin_pct" numeric,
    "surcharge" numeric DEFAULT 0 NOT NULL,
    "fixed_price" numeric,
    "vat_rate_pct" numeric DEFAULT 20 NOT NULL,
    "price_is_vat_inclusive" boolean DEFAULT false NOT NULL,
    "min_margin_abs" numeric,
    "max_margin_abs" numeric,
    "round_to" numeric,
    "charm_ending" numeric,
    "min_quantity" numeric DEFAULT 1 NOT NULL,
    "priority" integer DEFAULT 0 NOT NULL,
    "is_exclusive" boolean DEFAULT true NOT NULL,
    "currency" character(3),
    "valid_from" "date",
    "valid_to" "date",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_by" "uuid",
    CONSTRAINT "pricing_rule_base_check" CHECK (("base" = ANY (ARRAY['cost'::"text", 'list_price'::"text", 'parent_book'::"text"]))),
    CONSTRAINT "pricing_rule_method_check" CHECK (("method" = ANY (ARRAY['cost_plus'::"text", 'fixed'::"text", 'percent_off_list'::"text"]))),
    CONSTRAINT "pricing_rule_method_fields" CHECK (((("method" <> 'cost_plus'::"text") OR ("margin_pct" IS NOT NULL)) AND (("method" <> 'fixed'::"text") OR ("fixed_price" IS NOT NULL)))),
    CONSTRAINT "pricing_rule_min_quantity_check" CHECK (("min_quantity" >= (0)::numeric)),
    CONSTRAINT "pricing_rule_scope_check" CHECK ((("scope" >= 0) AND ("scope" <= 4))),
    CONSTRAINT "pricing_rule_scope_target" CHECK (((("scope" = ANY (ARRAY[0, 1])) AND ("product_id" IS NOT NULL) AND ("brand_id" IS NULL) AND ("category_id" IS NULL)) OR (("scope" = 2) AND ("brand_id" IS NOT NULL) AND ("product_id" IS NULL) AND ("category_id" IS NULL)) OR (("scope" = 3) AND ("category_id" IS NOT NULL) AND ("product_id" IS NULL) AND ("brand_id" IS NULL)) OR (("scope" = 4) AND ("product_id" IS NULL) AND ("brand_id" IS NULL) AND ("category_id" IS NULL))))
);


ALTER TABLE "public"."pricing_rule" OWNER TO "postgres";


COMMENT ON TABLE "public"."pricing_rule" IS 'Marj kural motoru (pricing-standard §10). Çözüm sırası: scope ASC, kitap-özgüllüğü, min_quantity DESC, priority DESC (§11); ilk exclusive eşleşme kazanır. Panel yüzde/katsayı/sabit girer; kanonik = margin_pct.';



CREATE TABLE IF NOT EXISTS "public"."product_authorities" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "product_id" "uuid" NOT NULL,
    "expert_name" "text" NOT NULL,
    "expert_title" "text",
    "expert_avatar_url" "text",
    "content" "text" NOT NULL,
    "badge_text" "text",
    "rating" integer,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "tenant_id" "uuid" DEFAULT "public"."jwt_tenant_id"() NOT NULL,
    CONSTRAINT "product_authorities_rating_check" CHECK ((("rating" >= 1) AND ("rating" <= 5)))
);


ALTER TABLE "public"."product_authorities" OWNER TO "postgres";


COMMENT ON TABLE "public"."product_authorities" IS '@graphql({"disabled": true})';



CREATE TABLE IF NOT EXISTS "public"."product_families" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" DEFAULT "public"."jwt_tenant_id"() NOT NULL,
    "name" "text" NOT NULL,
    "slug" "text" NOT NULL,
    "brand_id" "uuid" NOT NULL,
    "description" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "is_description_manual" boolean DEFAULT false NOT NULL,
    "category_id" "uuid",
    "subcategory_id" "uuid",
    "meta_title" "jsonb",
    "meta_description" "jsonb",
    "series_code" "text",
    "sort_order" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "deleted_at" timestamp with time zone,
    "parent_family_id" "uuid",
    "name_i18n" "jsonb",
    CONSTRAINT "product_families_parent_not_self" CHECK ((("parent_family_id" IS NULL) OR ("parent_family_id" <> "id"))),
    CONSTRAINT "product_families_slug_adres_ayirici_yok" CHECK (("slug" !~* '-p-'::"text"))
);


ALTER TABLE "public"."product_families" OWNER TO "postgres";


COMMENT ON COLUMN "public"."product_families"."parent_family_id" IS 'NULL = seri (landing sayfası); NOT NULL = model (kart + ürün sayfası). T138-VH, 2026-08-21.';



COMMENT ON COLUMN "public"."product_families"."name_i18n" IS 'Aile adının dil-anahtarlı hali: {"tr":…,"en":…}. `name` TR SSOT olarak durur; okuma yolu name_i18n[lang] -> name sırasıyla düşer. EN yoksa TR basılır (bugünkü davranış).';



CREATE TABLE IF NOT EXISTS "public"."product_images" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "product_id" "uuid" NOT NULL,
    "path" "text" NOT NULL,
    "alt" "text",
    "sort_order" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "tenant_id" "uuid" DEFAULT "public"."jwt_tenant_id"() NOT NULL
);


ALTER TABLE "public"."product_images" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."product_prices" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "product_id" "uuid" NOT NULL,
    "price_list_id" "uuid" NOT NULL,
    "base_price" numeric(10,2) NOT NULL,
    "sale_price" numeric(10,2),
    "discount_percentage" numeric(5,2) DEFAULT 0,
    "is_active" boolean DEFAULT true,
    "valid_from" timestamp with time zone DEFAULT "now"(),
    "valid_until" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "tenant_id" "uuid" DEFAULT 'd3b07384-d113-495f-a558-8c38634e0000'::"uuid" NOT NULL,
    "currency" character(3) DEFAULT 'TRY'::"bpchar" NOT NULL,
    "net_price" numeric,
    "gross_price" numeric,
    "is_derived" boolean DEFAULT false NOT NULL,
    "computed_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "product_prices_cache_sanity" CHECK (((("net_price" IS NULL) OR ("net_price" >= (0)::numeric)) AND (("gross_price" IS NULL) OR ("gross_price" >= (0)::numeric)) AND (("net_price" IS NULL) OR ("gross_price" IS NULL) OR ("gross_price" >= "net_price"))))
);


ALTER TABLE "public"."product_prices" OWNER TO "postgres";


COMMENT ON COLUMN "public"."product_prices"."net_price" IS 'Motor çıktısı KDV-hariç fiyat (kanonik; pricing-standard §5). base/sale_price legacy alanlardır.';



COMMENT ON COLUMN "public"."product_prices"."gross_price" IS 'KDV-dahil gösterim fiyatı (net × (1+KDV)).';



COMMENT ON COLUMN "public"."product_prices"."is_derived" IS 'true = pricing_rule motorundan materialize edildi (cache; elle düzenleme yerine kural değiştir). Varsayılan false: elle satır kendini motor-çıktısı sayamaz.';



COMMENT ON COLUMN "public"."product_prices"."computed_at" IS 'Bu cache satırının motor tarafından türetildiği an (cetvel §8.1 tazelik sözleşmesi).';



CREATE TABLE IF NOT EXISTS "public"."product_search_index" (
    "product_id" "uuid" NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "search_body" "text" NOT NULL,
    "search_document" "tsvector" NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "arama_ek" "text",
    "arama_kelime" "text"
);


ALTER TABLE "public"."product_search_index" OWNER TO "postgres";


COMMENT ON TABLE "public"."product_search_index" IS 'REC-340 Adim 2: urunun aranabilir govdesi. products tablosunda DEGIL cunku products uzerindeki on_products_change (webhook) ve products_set_updated_at tetikleri KOSULSUZ — turetilmis sutunu orada tutmak her tazelemede webhook firtinasi ve bosuna onbellek tazelemesi uretirdi.';



CREATE TABLE IF NOT EXISTS "public"."proje" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "kod" "text" NOT NULL,
    "ad" "text" NOT NULL,
    "aciklama" "text",
    "asama" "text" DEFAULT 'ihale'::"text" NOT NULL,
    "durum" "text" DEFAULT 'acik'::"text" NOT NULL,
    "sorumlu_id" "uuid",
    "kapanis" "date",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "proje_ad_ck" CHECK ((("btrim"("ad") <> ''::"text") AND ("char_length"("ad") <= 200))),
    CONSTRAINT "proje_asama_ck" CHECK (("asama" = ANY (ARRAY['ihale'::"text", 'tasarim'::"text", 'uygulama'::"text", 'tamamlandi'::"text"]))),
    CONSTRAINT "proje_durum_ck" CHECK (("durum" = ANY (ARRAY['acik'::"text", 'kazanildi'::"text", 'kaybedildi'::"text", 'iptal'::"text"]))),
    CONSTRAINT "proje_kod_ck" CHECK (("kod" ~ '^P-[0-9]{4,9}$'::"text")),
    CONSTRAINT "proje_metin_ck" CHECK ((("aciklama" IS NULL) OR (("btrim"("aciklama") <> ''::"text") AND ("char_length"("aciklama") <= 2000))))
);


ALTER TABLE "public"."proje" OWNER TO "postgres";


COMMENT ON TABLE "public"."proje" IS 'Ofis Satış Projesi (müşteri projesi user_projects''te kalır). kod yalnız tetikle (P-0001). durum: yalnız kazanildi''dan çıkış yasak (tetik). DELETE grant''i yok; silme yerine durum = iptal. ALT-307 ERP-1b.';



CREATE TABLE IF NOT EXISTS "public"."proje_yer" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "proje_id" "uuid" NOT NULL,
    "yer_id" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."proje_yer" OWNER TO "postgres";


COMMENT ON TABLE "public"."proje_yer" IS 'Projenin yerleri (proje ↔ yer). Yer silinirken RESTRICT; proje silinirse satırlar düşer. UPDATE yok (sil-ekle). ALT-307 ERP-1b.';



CREATE TABLE IF NOT EXISTS "public"."project_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "project_id" "uuid" NOT NULL,
    "product_id" "uuid" NOT NULL,
    "quantity" integer DEFAULT 1 NOT NULL,
    "notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "project_items_quantity_check" CHECK (("quantity" > 0))
);


ALTER TABLE "public"."project_items" OWNER TO "postgres";


COMMENT ON TABLE "public"."project_items" IS '@graphql({"disabled": true})';



CREATE TABLE IF NOT EXISTS "public"."purchase_order_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" DEFAULT "public"."jwt_tenant_id"() NOT NULL,
    "po_id" "uuid" NOT NULL,
    "product_id" "uuid" NOT NULL,
    "qty_ordered" integer NOT NULL,
    "qty_received" integer DEFAULT 0 NOT NULL,
    "unit_cost" numeric NOT NULL,
    "currency" character(3) NOT NULL,
    "tax_rate" numeric DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "purchase_order_items_currency_check" CHECK (("char_length"("currency") = 3)),
    CONSTRAINT "purchase_order_items_qty_ordered_check" CHECK (("qty_ordered" > 0)),
    CONSTRAINT "purchase_order_items_qty_received_check" CHECK (("qty_received" >= 0)),
    CONSTRAINT "purchase_order_items_receipt_cap" CHECK (("qty_received" <= "qty_ordered")),
    CONSTRAINT "purchase_order_items_tax_rate_check" CHECK ((("tax_rate" >= (0)::numeric) AND ("tax_rate" <= (100)::numeric))),
    CONSTRAINT "purchase_order_items_unit_cost_check" CHECK (("unit_cost" >= (0)::numeric))
);


ALTER TABLE "public"."purchase_order_items" OWNER TO "postgres";


COMMENT ON TABLE "public"."purchase_order_items" IS 'PO satiri (purchasing-standard §5.1). unit_cost+currency siparis ani SNAPSHOT''idir; qty_received yalniz process_goods_receipt tarafindan yazilir.';



CREATE TABLE IF NOT EXISTS "public"."purchase_orders" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" DEFAULT "public"."jwt_tenant_id"() NOT NULL,
    "supplier_id" "uuid" NOT NULL,
    "status" "text" DEFAULT 'draft'::"text" NOT NULL,
    "currency" character(3) NOT NULL,
    "expected_at" "date",
    "note" "text",
    "close_note" "text",
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "purchase_orders_currency_check" CHECK (("char_length"("currency") = 3)),
    CONSTRAINT "purchase_orders_status_check" CHECK (("status" = ANY (ARRAY['draft'::"text", 'ordered'::"text", 'partially_received'::"text", 'received'::"text", 'closed'::"text", 'cancelled'::"text"])))
);


ALTER TABLE "public"."purchase_orders" OWNER TO "postgres";


COMMENT ON TABLE "public"."purchase_orders" IS 'Satinalma siparisi basligi (purchasing-standard §3). Monoton durum makinesi; ara statuler process_goods_receipt tarafindan TURETILIR, elle secilemez.';



CREATE TABLE IF NOT EXISTS "public"."quote_email_events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "quote_id" "uuid" NOT NULL,
    "email_to" "text",
    "subject" "text",
    "provider" "text" DEFAULT 'resend'::"text" NOT NULL,
    "provider_message_id" "text",
    "status" "text" NOT NULL,
    "error" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "event" "text" DEFAULT 'request_created'::"text" NOT NULL,
    CONSTRAINT "quote_email_events_event_check" CHECK (("event" = ANY (ARRAY['request_created'::"text", 'quote_published'::"text", 'accept_code_sent'::"text", 'accept_recorded'::"text", 'accept_request_recorded'::"text"]))),
    CONSTRAINT "quote_email_events_status_check" CHECK (("status" = ANY (ARRAY['sent'::"text", 'failed'::"text", 'mismatch'::"text"])))
);


ALTER TABLE "public"."quote_email_events" OWNER TO "postgres";


COMMENT ON TABLE "public"."quote_email_events" IS 'Teklif bildirimi gonderim defteri (T068-VH). status=failed satirlari BILEREK tutulur: net.http_post atesle-unut oldugu icin basarisizlik baska hicbir yerde gorunmez.';



CREATE TABLE IF NOT EXISTS "public"."quote_number_counters" (
    "tenant_id" "uuid" NOT NULL,
    "gun" "date" NOT NULL,
    "son_no" integer DEFAULT 0 NOT NULL,
    CONSTRAINT "quote_number_counters_son_no_check" CHECK (("son_no" >= 0))
);


ALTER TABLE "public"."quote_number_counters" OWNER TO "postgres";


COMMENT ON TABLE "public"."quote_number_counters" IS 'RLS açık, istemci erişimi yok; yalnız service_role ve SECURITY DEFINER fonksiyonlar (ALT-135). REC-384: teklif numarasının kiracı+gün sayacı; yalnız stamp_quote_published yazar.';



CREATE TABLE IF NOT EXISTS "public"."rate_limits" (
    "key" "text" NOT NULL,
    "bucket" timestamp with time zone NOT NULL,
    "count" integer DEFAULT 0 NOT NULL
);


ALTER TABLE "public"."rate_limits" OWNER TO "postgres";


COMMENT ON TABLE "public"."rate_limits" IS '@graphql({"disabled": true})';



CREATE TABLE IF NOT EXISTS "public"."refund_attempts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "order_id" "uuid" NOT NULL,
    "idempotency_key" "text" NOT NULL,
    "kind" "text" NOT NULL,
    "amount" numeric(12,2) NOT NULL,
    "state" "text" DEFAULT 'in_flight'::"text" NOT NULL,
    "psp_reference" "text",
    "psp_result" "jsonb",
    "failure_code" "text",
    "actor_user_id" "uuid",
    "reason" "text",
    "tenant_id" "uuid" DEFAULT 'd3b07384-d113-495f-a558-8c38634e0000'::"uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "settled_at" timestamp with time zone,
    CONSTRAINT "refund_attempts_amount_check" CHECK (("amount" > (0)::numeric)),
    CONSTRAINT "refund_attempts_kind_check" CHECK (("kind" = ANY (ARRAY['cancel'::"text", 'refund'::"text"]))),
    CONSTRAINT "refund_attempts_state_check" CHECK (("state" = ANY (ARRAY['in_flight'::"text", 'succeeded'::"text", 'failed'::"text"])))
);


ALTER TABLE "public"."refund_attempts" OWNER TO "postgres";


COMMENT ON TABLE "public"."refund_attempts" IS 'Para iadesi talep defteri. Sıra: talebi YAZ -> PSP çağır -> sonucu işle. unique(order_id, idempotency_key) çift iadeyi DB seviyesinde imkânsız kılar. state=in_flight takılı kalırsa OTOMATİK serbest bırakılmaz (para çıktı mı bilinmiyor) — insan kararı.';



CREATE OR REPLACE VIEW "public"."reserved_orders" WITH ("security_invoker"='on') AS
 SELECT "voi"."product_id",
    "o"."id" AS "order_id",
    "o"."created_at",
    "o"."status",
    "o"."payment_status",
    "voi"."quantity"
   FROM ("public"."venthub_order_items" "voi"
     JOIN "public"."venthub_orders" "o" ON (("o"."id" = "voi"."order_id")))
  WHERE (("o"."status" = ANY (ARRAY['confirmed'::"text", 'paid'::"text", 'processing'::"text"])) AND ("o"."shipped_at" IS NULL));


ALTER VIEW "public"."reserved_orders" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."returns_webhook_events" (
    "id" bigint NOT NULL,
    "event_id" "text" NOT NULL,
    "return_id" "uuid",
    "order_id" "uuid",
    "carrier" "text",
    "tracking_number" "text",
    "status_raw" "text",
    "status_mapped" "text",
    "body_hash" "text" NOT NULL,
    "received_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "processed_at" timestamp with time zone,
    "tenant_id" "uuid" DEFAULT 'd3b07384-d113-495f-a558-8c38634e0000'::"uuid" NOT NULL
);


ALTER TABLE "public"."returns_webhook_events" OWNER TO "postgres";


COMMENT ON TABLE "public"."returns_webhook_events" IS '@graphql({"disabled": true})';



CREATE SEQUENCE IF NOT EXISTS "public"."returns_webhook_events_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."returns_webhook_events_id_seq" OWNER TO "postgres";


ALTER SEQUENCE "public"."returns_webhook_events_id_seq" OWNED BY "public"."returns_webhook_events"."id";



CREATE TABLE IF NOT EXISTS "public"."role_permissions" (
    "tenant_id" "uuid" NOT NULL,
    "rol_id" "uuid" NOT NULL,
    "rol_sistem" boolean DEFAULT false NOT NULL,
    "alan" "text" NOT NULL,
    "g" boolean DEFAULT false NOT NULL,
    "e" boolean DEFAULT false NOT NULL,
    "d" boolean DEFAULT false NOT NULL,
    "s" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "role_permissions_alan_ck" CHECK (("alan" = ANY (ARRAY['siparis'::"text", 'lojistik'::"text", 'iade'::"text", 'servis'::"text", 'teklif'::"text", 'kupon'::"text", 'urun'::"text", 'kategori'::"text", 'stok'::"text", 'stok-ayar'::"text", 'fiyat'::"text", 'satinalma'::"text", 'fatura'::"text", 'site-ayar'::"text"]))),
    CONSTRAINT "role_permissions_firma_ck" CHECK (("rol_sistem" = false))
);


ALTER TABLE "public"."role_permissions" OWNER TO "postgres";


COMMENT ON TABLE "public"."role_permissions" IS 'Firma rolünün alan başına izni (14 alan, moduller.js ALAN_MODUL; g/e/d/s = görür/ekler/değiştirir/siler). Sistem rolüne bağlanamaz. Yazma grant''i yok. ALT-276 ERP-1a.';



CREATE TABLE IF NOT EXISTS "public"."satis_talep" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "tur" "text" DEFAULT 'teklif'::"text" NOT NULL,
    "kaynak" "text" DEFAULT 'site'::"text" NOT NULL,
    "durum" "text" DEFAULT 'alindi'::"text" NOT NULL,
    "red_nedeni" "text",
    "yol" "text",
    "ad" "text" NOT NULL,
    "eposta" "text",
    "telefon" "text",
    "firma" "text",
    "rol" "text",
    "donus_kanallari" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "il" "text",
    "sektorler" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "proje_durumu" "text",
    "zaman" "text",
    "proje_adi" "text",
    "ek_not" "text",
    "muadil" "text",
    "montaj" "text",
    "siklik" "text",
    "ihtiyac" "text",
    "teknik" "jsonb",
    "urunler" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "kvkk_aydinlatma_surumu" "text" NOT NULL,
    "kvkk_onay_zamani" timestamp with time zone NOT NULL,
    "saklama_bitis" timestamp with time zone NOT NULL,
    "bildirim_durumu" "text" DEFAULT 'beklemede'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "kullanici_id" "uuid",
    "pazarlama_izni" boolean DEFAULT false NOT NULL,
    "pazarlama_izni_at" timestamp with time zone,
    "pazarlama_izni_metin_surumu" "text",
    "pazarlama_izni_dil" "text",
    "pazarlama_izni_geri_alindi_at" timestamp with time zone,
    CONSTRAINT "satis_talep_a_urun_ck" CHECK ((("yol" IS DISTINCT FROM 'a'::"text") OR (("jsonb_array_length"("urunler") >= 1) AND ("jsonb_array_length"("urunler") <= 50)))),
    CONSTRAINT "satis_talep_ad_dolu_ck" CHECK (("btrim"("ad") <> ''::"text")),
    CONSTRAINT "satis_talep_b_ihtiyac_ck" CHECK ((("yol" IS DISTINCT FROM 'b'::"text") OR (("ihtiyac" IS NOT NULL) AND ("btrim"("ihtiyac") <> ''::"text")))),
    CONSTRAINT "satis_talep_bildirim_ck" CHECK (("bildirim_durumu" = ANY (ARRAY['beklemede'::"text", 'gitti'::"text", 'hata'::"text"]))),
    CONSTRAINT "satis_talep_durum_ck" CHECK (("durum" = ANY (ARRAY['alindi'::"text", 'teklif_hazirlaniyor'::"text", 'teklif_gonderildi'::"text", 'reddedildi'::"text", 'kapandi'::"text"]))),
    CONSTRAINT "satis_talep_geri_arama_tel_ck" CHECK ((("tur" <> 'geri-arama'::"text") OR (("telefon" IS NOT NULL) AND ("btrim"("telefon") <> ''::"text")))),
    CONSTRAINT "satis_talep_iletisim_ck" CHECK (((("eposta" IS NOT NULL) AND ("btrim"("eposta") <> ''::"text")) OR (("telefon" IS NOT NULL) AND ("btrim"("telefon") <> ''::"text")))),
    CONSTRAINT "satis_talep_kanal_kume_ck" CHECK ((("donus_kanallari" <@ ARRAY['eposta'::"text", 'telefon'::"text", 'whatsapp'::"text"]) AND ("cardinality"("donus_kanallari") <= 3))),
    CONSTRAINT "satis_talep_kanal_tel_ck" CHECK (((NOT ("donus_kanallari" && ARRAY['telefon'::"text", 'whatsapp'::"text"])) OR (("telefon" IS NOT NULL) AND ("btrim"("telefon") <> ''::"text")))),
    CONSTRAINT "satis_talep_kaynak_ck" CHECK (("kaynak" = ANY (ARRAY['site'::"text", 'eposta'::"text", 'telefon'::"text", 'whatsapp'::"text", 'fuar'::"text"]))),
    CONSTRAINT "satis_talep_pazarlama_izni_dil_ck" CHECK ((("pazarlama_izni_dil" IS NULL) OR ("pazarlama_izni_dil" = ANY (ARRAY['tr'::"text", 'en'::"text"])))),
    CONSTRAINT "satis_talep_pazarlama_izni_kanit_ck" CHECK ((("pazarlama_izni" AND ("pazarlama_izni_at" IS NOT NULL) AND ("pazarlama_izni_metin_surumu" IS NOT NULL) AND ("pazarlama_izni_dil" IS NOT NULL) AND ("pazarlama_izni_geri_alindi_at" IS NULL)) OR ((NOT "pazarlama_izni") AND ("pazarlama_izni_at" IS NOT NULL) AND ("pazarlama_izni_metin_surumu" IS NOT NULL) AND ("pazarlama_izni_dil" IS NOT NULL) AND ("pazarlama_izni_geri_alindi_at" IS NOT NULL) AND ("pazarlama_izni_geri_alindi_at" >= "pazarlama_izni_at")) OR ((NOT "pazarlama_izni") AND ("pazarlama_izni_at" IS NULL) AND ("pazarlama_izni_metin_surumu" IS NULL) AND ("pazarlama_izni_dil" IS NULL) AND ("pazarlama_izni_geri_alindi_at" IS NULL)))),
    CONSTRAINT "satis_talep_pazarlama_izni_surum_ck" CHECK ((("pazarlama_izni_metin_surumu" IS NULL) OR ("pazarlama_izni_metin_surumu" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'::"text"))),
    CONSTRAINT "satis_talep_red_durum_ck" CHECK ((("durum" = 'reddedildi'::"text") = ("red_nedeni" IS NOT NULL))),
    CONSTRAINT "satis_talep_red_nedeni_ck" CHECK ((("red_nedeni" IS NULL) OR ("red_nedeni" = ANY (ARRAY['stok-yok'::"text", 'kapsam-disi'::"text", 'fiyat'::"text", 'mukerrer'::"text", 'cevap-yok'::"text", 'diger'::"text"])))),
    CONSTRAINT "satis_talep_saklama_ck" CHECK ((("saklama_bitis" > "kvkk_onay_zamani") AND ("saklama_bitis" <= ("kvkk_onay_zamani" + '10 years'::interval)))),
    CONSTRAINT "satis_talep_sektor_ck" CHECK ((("cardinality"("sektorler") <= 15) AND ("octet_length"("array_to_string"("sektorler", ','::"text")) <= 600))),
    CONSTRAINT "satis_talep_teklif_yol_ck" CHECK ((("tur" <> 'teklif'::"text") OR ("yol" IS NOT NULL))),
    CONSTRAINT "satis_talep_teknik_ck" CHECK ((("teknik" IS NULL) OR (("jsonb_typeof"("teknik") = 'object'::"text") AND ("octet_length"(("teknik")::"text") <= 1024)))),
    CONSTRAINT "satis_talep_telefon_bicim_ck" CHECK ((("telefon" IS NULL) OR ("telefon" ~ '^[+0-9 ()-]{7,40}$'::"text"))),
    CONSTRAINT "satis_talep_tur_ck" CHECK (("tur" = ANY (ARRAY['teklif'::"text", 'geri-arama'::"text"]))),
    CONSTRAINT "satis_talep_urunler_ck" CHECK ((("jsonb_typeof"("urunler") = 'array'::"text") AND ("octet_length"(("urunler")::"text") <= 65536))),
    CONSTRAINT "satis_talep_uzunluk_ck" CHECK (((("char_length"("ad") >= 1) AND ("char_length"("ad") <= 120)) AND ("char_length"("eposta") <= 200) AND ("char_length"("telefon") <= 40) AND ("char_length"("firma") <= 200) AND ("char_length"("rol") <= 60) AND ("char_length"("il") <= 60) AND ("char_length"("proje_durumu") <= 30) AND ("char_length"("zaman") <= 30) AND ("char_length"("proje_adi") <= 200) AND ("char_length"("ek_not") <= 4000) AND ("char_length"("muadil") <= 10) AND ("char_length"("montaj") <= 10) AND ("char_length"("siklik") <= 20) AND ("char_length"("ihtiyac") <= 4000) AND (("char_length"("kvkk_aydinlatma_surumu") >= 1) AND ("char_length"("kvkk_aydinlatma_surumu") <= 40)))),
    CONSTRAINT "satis_talep_yol_ck" CHECK ((("yol" IS NULL) OR ("yol" = ANY (ARRAY['a'::"text", 'b'::"text"]))))
);


ALTER TABLE "public"."satis_talep" OWNER TO "postgres";


COMMENT ON TABLE "public"."satis_talep" IS 'Siteden gelen talep kaydı (STS-46; prototip vh-talepler). TEKLİF DEĞİL: teklif ondan türetilir. Yazım yalnız service_role (uç satis-talep-guest); okuma yalnız sistem yöneticisi (admin, super_admin, sales; OPS kabulü) ve teklif alanında gör yetkisi olan firma rolü (erp_yetki_alan_k). Kişisel veri içerir: saklama_bitis ayardan (firma_ayar teklif.talep_saklama_ay).';



COMMENT ON COLUMN "public"."satis_talep"."kvkk_aydinlatma_surumu" IS 'Müşterinin onayladığı aydınlatma metninin sürümü; uç yazar.';



COMMENT ON COLUMN "public"."satis_talep"."kvkk_onay_zamani" IS 'Aydınlatma onayının zamanı; uç now() ile yazar.';



COMMENT ON COLUMN "public"."satis_talep"."kullanici_id" IS 'Talebi gönderen oturumun kullanıcısı (auth.uid()); anonim ve geçmiş kayıtlar NULL. Yazan uç kullanıcıyı JWT''den almalıdır, istek gövdesinden DEĞİL. FK yok (migration başlığındaki gerekçe). Müşteri okuması yalnız hesap_taleplerim(); teklif alanında gör yetkisi olan panel kullanıcısı tabloyu kendi politikasıyla okur. ALT-398.';



COMMENT ON COLUMN "public"."satis_talep"."pazarlama_izni" IS 'Pazarlama iletişimi izni; varsayılan false. Yazım yalnız uç (service_role). İzin kanıtı talep satırıyla birlikte saklanır ve silinir. STS-81.';



COMMENT ON COLUMN "public"."satis_talep"."pazarlama_izni_at" IS 'İznin verildiği an; izin verilmişse (sonradan geri alınmış olsa da) dolu, hiç verilmemişse null. Yazım yalnız uç. STS-81.';



COMMENT ON COLUMN "public"."satis_talep"."pazarlama_izni_metin_surumu" IS 'Onaylanan izin metninin sürümü (YYYY-MM-DD); izin verilmişse (geri alınmış olsa da) dolu, hiç verilmemişse null. Yazım yalnız uç. STS-81.';



COMMENT ON COLUMN "public"."satis_talep"."pazarlama_izni_dil" IS 'İzin metninin gösterildiği dil (tr ya da en); izin verilmişse (geri alınmış olsa da) dolu, hiç verilmemişse null. Yazım yalnız uç. STS-81.';



COMMENT ON COLUMN "public"."satis_talep"."pazarlama_izni_geri_alindi_at" IS 'İznin geri alındığı an; yalnız izin false iken dolu; verilme zamanı, sürüm ve dil geri alınmış kayıtta da kalır. Yazım yalnız uç. STS-81.';



CREATE TABLE IF NOT EXISTS "public"."satis_talep_imha_gunlugu" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "kosum_id" "uuid" NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "kosum_zamani" timestamp with time zone DEFAULT "now"() NOT NULL,
    "silinen" integer DEFAULT 0 NOT NULL,
    "kalan" integer DEFAULT 0 NOT NULL,
    "parti_sayisi" integer DEFAULT 0 NOT NULL,
    CONSTRAINT "satis_talep_imha_gunlugu_sayilar_ck" CHECK ((("silinen" >= 0) AND ("kalan" >= 0) AND ("parti_sayisi" >= 0)))
);


ALTER TABLE "public"."satis_talep_imha_gunlugu" OWNER TO "postgres";


COMMENT ON TABLE "public"."satis_talep_imha_gunlugu" IS 'satis_talep imha koşumlarının kiracı başına özeti (STS-48). KİŞİSEL VERİ İÇERMEZ: yalnız sayılar. Yazım yalnız satis_talep_imha (DEFINER); service_role yalnız okur; okuma kendi kiracısının talep yöneticisi (erp_yetki_alan_k teklif/gor). kalan>0: koşum süresi geçen satırı bitiremedi (ertesi koşuma kalır). Her koşum her kiracıya satır yazar: son kayıt 36 saatten eskiyse imha çalışmıyor demektir. Saklama/temizlik yok (kiracı başına yılda 365 satır).';



COMMENT ON COLUMN "public"."satis_talep_imha_gunlugu"."kosum_id" IS 'Bir imha koşumunun kimliği; koşumun tüm partileri aynı satırı toplar.';



COMMENT ON COLUMN "public"."satis_talep_imha_gunlugu"."silinen" IS 'Bu koşumda bu kiracıdan silinen satır sayısı.';



COMMENT ON COLUMN "public"."satis_talep_imha_gunlugu"."kalan" IS 'Koşum bittiğinde bu kiracıda süresi geçmiş ama silinmemiş satır sayısı (azami parti dolduysa ya da satır kilitliyse > 0).';



COMMENT ON COLUMN "public"."satis_talep_imha_gunlugu"."parti_sayisi" IS 'Bu kiracıdan en az bir satır silinen parti sayısı.';



CREATE TABLE IF NOT EXISTS "public"."satis_talep_silme_gunlugu" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "zaman" timestamp with time zone DEFAULT "now"() NOT NULL,
    "silinen" integer DEFAULT 0 NOT NULL,
    "eslesme_turu" "text" NOT NULL,
    "basvuru_id" "uuid",
    "yapan" "uuid",
    CONSTRAINT "satis_talep_silme_gunlugu_sayi_ck" CHECK (("silinen" >= 0)),
    CONSTRAINT "satis_talep_silme_gunlugu_tur_ck" CHECK (("eslesme_turu" = ANY (ARRAY['eposta'::"text", 'telefon'::"text", 'ikisi'::"text"])))
);


ALTER TABLE "public"."satis_talep_silme_gunlugu" OWNER TO "postgres";


COMMENT ON TABLE "public"."satis_talep_silme_gunlugu" IS 'satis_talep yönetici silmelerinin izi (STS-48): kiracı, zaman, silinen sayı, eşleşme türü, başvuru kimliği (data_subject_requests), yapan (yönetici kullanıcı kimliği). KİŞİSEL VERİ ve serbest metin İÇERMEZ (silinen kişi tutulmaz). Yalnız en az bir satır silindiğinde yazılır. Yazım yalnız satis_talep_sil_iletisim (DEFINER, silme kipi); service_role yalnız okur; okuma kendi kiracısının talep yöneticisi.';



COMMENT ON COLUMN "public"."satis_talep_silme_gunlugu"."basvuru_id" IS 'KVKK başvurusunun kimliği (data_subject_requests.id); yabancı anahtar DEĞİL (başvuru silinse iz kalır). Null olabilir.';



COMMENT ON COLUMN "public"."satis_talep_silme_gunlugu"."yapan" IS 'Silmeyi yapan yöneticinin kullanıcı kimliği; service_role çağrısında auth.uid() NULL olduğundan çağıran parametre olarak verir. Null olabilir.';



CREATE TABLE IF NOT EXISTS "public"."search_reindex_queue" (
    "id" bigint NOT NULL,
    "kapsam" "text" NOT NULL,
    "ref_id" "uuid" NOT NULL,
    "eklenme" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "search_reindex_queue_kapsam_check" CHECK (("kapsam" = ANY (ARRAY['urun'::"text", 'aile'::"text", 'kategori'::"text"])))
);


ALTER TABLE "public"."search_reindex_queue" OWNER TO "postgres";


COMMENT ON TABLE "public"."search_reindex_queue" IS 'RLS açık, istemci erişimi yok; yalnız service_role ve SECURITY DEFINER fonksiyonlar (ALT-135). REC-340: arama gövdesi tazeleme kuyruğu.';



CREATE SEQUENCE IF NOT EXISTS "public"."search_reindex_queue_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."search_reindex_queue_id_seq" OWNER TO "postgres";


ALTER SEQUENCE "public"."search_reindex_queue_id_seq" OWNED BY "public"."search_reindex_queue"."id";



CREATE TABLE IF NOT EXISTS "public"."shipping_email_events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "order_id" "uuid" NOT NULL,
    "email_to" "text" NOT NULL,
    "subject" "text" NOT NULL,
    "provider" "text" DEFAULT 'resend'::"text" NOT NULL,
    "provider_message_id" "text",
    "carrier" "text",
    "tracking_number" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "tenant_id" "uuid" DEFAULT 'd3b07384-d113-495f-a558-8c38634e0000'::"uuid" NOT NULL
);


ALTER TABLE "public"."shipping_email_events" OWNER TO "postgres";


COMMENT ON TABLE "public"."shipping_email_events" IS '@graphql({"disabled": true})';



CREATE TABLE IF NOT EXISTS "public"."shipping_idempotency" (
    "key" "text" NOT NULL,
    "scope" "text" DEFAULT 'admin-update-shipping'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."shipping_idempotency" OWNER TO "postgres";


COMMENT ON TABLE "public"."shipping_idempotency" IS '@graphql({"disabled": true})';



CREATE TABLE IF NOT EXISTS "public"."shipping_webhook_events" (
    "id" bigint NOT NULL,
    "event_id" "text" NOT NULL,
    "order_id" "uuid",
    "order_number" "text",
    "carrier" "text",
    "status_raw" "text",
    "status_mapped" "text",
    "body_hash" "text" NOT NULL,
    "received_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "processed_at" timestamp with time zone,
    "tenant_id" "uuid" DEFAULT 'd3b07384-d113-495f-a558-8c38634e0000'::"uuid" NOT NULL
);


ALTER TABLE "public"."shipping_webhook_events" OWNER TO "postgres";


COMMENT ON TABLE "public"."shipping_webhook_events" IS '@graphql({"disabled": true})';



CREATE SEQUENCE IF NOT EXISTS "public"."shipping_webhook_events_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "public"."shipping_webhook_events_id_seq" OWNER TO "postgres";


ALTER SEQUENCE "public"."shipping_webhook_events_id_seq" OWNED BY "public"."shipping_webhook_events"."id";



CREATE TABLE IF NOT EXISTS "public"."shopping_carts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "tenant_id" "uuid" DEFAULT 'd3b07384-d113-495f-a558-8c38634e0000'::"uuid" NOT NULL
);


ALTER TABLE "public"."shopping_carts" OWNER TO "postgres";


COMMENT ON TABLE "public"."shopping_carts" IS '@graphql({"disabled": true})';



CREATE TABLE IF NOT EXISTS "public"."site_settings" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "key" "text" NOT NULL,
    "value" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "description" "text",
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "updated_by" "uuid"
);


ALTER TABLE "public"."site_settings" OWNER TO "postgres";


COMMENT ON TABLE "public"."site_settings" IS '@graphql({"disabled": true})';



CREATE TABLE IF NOT EXISTS "public"."suppliers" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" DEFAULT "public"."jwt_tenant_id"() NOT NULL,
    "name" "text" NOT NULL,
    "tax_no" "text",
    "contact_name" "text",
    "email" "text",
    "phone" "text",
    "currency" character(3) DEFAULT 'TRY'::"bpchar" NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "note" "text",
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "suppliers_currency_check" CHECK (("char_length"("currency") = 3))
);


ALTER TABLE "public"."suppliers" OWNER TO "postgres";


COMMENT ON TABLE "public"."suppliers" IS 'Tedarikci kartlari (purchasing-standard §2). products.supplier_name serbest metni v1''de kalir; FK gocu v2.';



CREATE TABLE IF NOT EXISTS "public"."teklif_kabul_belirteci" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "quote_id" "uuid" NOT NULL,
    "revision_no" integer NOT NULL,
    "belirtec_ozeti" "text" NOT NULL,
    "son_kullanma" timestamp with time zone NOT NULL,
    "olusturuldu" timestamp with time zone DEFAULT "now"() NOT NULL,
    "gonderim_sayisi" integer DEFAULT 0 NOT NULL,
    "son_gonderim" timestamp with time zone,
    "yanlis_deneme" integer DEFAULT 0 NOT NULL,
    "yenileme_sayisi" integer DEFAULT 0 NOT NULL,
    "iptal_at" timestamp with time zone,
    "iptal_neden" "text",
    CONSTRAINT "teklif_kabul_belirteci_belirtec_ozeti_check" CHECK (("belirtec_ozeti" ~ '^[0-9a-f]{64}$'::"text")),
    CONSTRAINT "teklif_kabul_belirteci_gonderim_sayisi_check" CHECK (("gonderim_sayisi" >= 0)),
    CONSTRAINT "teklif_kabul_belirteci_iptal_ck" CHECK ((("iptal_at" IS NULL) = ("iptal_neden" IS NULL))),
    CONSTRAINT "teklif_kabul_belirteci_iptal_neden_check" CHECK ((("iptal_neden" IS NULL) OR ("iptal_neden" = ANY (ARRAY['yenilendi'::"text", 'deneme_siniri'::"text", 'kullanildi'::"text", 'teklif_degisti'::"text"])))),
    CONSTRAINT "teklif_kabul_belirteci_revision_no_check" CHECK (("revision_no" >= 1)),
    CONSTRAINT "teklif_kabul_belirteci_yanlis_deneme_check" CHECK (("yanlis_deneme" >= 0)),
    CONSTRAINT "teklif_kabul_belirteci_yenileme_sayisi_check" CHECK (("yenileme_sayisi" >= 0))
);


ALTER TABLE "public"."teklif_kabul_belirteci" OWNER TO "postgres";


COMMENT ON TABLE "public"."teklif_kabul_belirteci" IS 'STS-61: hesapsız kabul bağlantı belirteci (yalnız HMAC özeti). Yalnız teklif_kabul_* DEFINER fonksiyonları yazar; istemci rollerinin yetkisi yok. Sayaçlar (teklif, revizyon) boyunca yeni belirtece DEVREDİLİR.';



CREATE TABLE IF NOT EXISTS "public"."teklif_kabul_kaniti" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "quote_id" "uuid" NOT NULL,
    "revision_no" integer NOT NULL,
    "eylem" "text" NOT NULL,
    "belirtec_id" "uuid" NOT NULL,
    "sunucu_damgasi" timestamp with time zone DEFAULT "clock_timestamp"() NOT NULL,
    "istek_ip" "inet",
    "kod_ozeti" "text" NOT NULL,
    "kod_kanali" "text" NOT NULL,
    "gonderilen_adres" "text",
    "ad" "text",
    "unvan" "text",
    "metin" "text",
    "onaylar" "jsonb",
    "beyan_surumu" "text",
    "beyan_ozeti" "text",
    "kalem_ozeti" "text" NOT NULL,
    "toplam_kdv_haric" numeric(12,2) NOT NULL,
    "para_birimi" "text" NOT NULL,
    "buyer_kind" "text",
    "teyit_gerekli" boolean DEFAULT false NOT NULL,
    "maske_at" timestamp with time zone,
    CONSTRAINT "teklif_kabul_kaniti_beyan_ozeti_check" CHECK ((("beyan_ozeti" IS NULL) OR ("beyan_ozeti" ~ '^[0-9a-f]{64}$'::"text"))),
    CONSTRAINT "teklif_kabul_kaniti_beyan_surumu_check" CHECK ((("beyan_surumu" IS NULL) OR (("char_length"("beyan_surumu") >= 1) AND ("char_length"("beyan_surumu") <= 64)))),
    CONSTRAINT "teklif_kabul_kaniti_buyer_kind_check" CHECK ((("buyer_kind" IS NULL) OR ("buyer_kind" = ANY (ARRAY['tuketici'::"text", 'ticari'::"text"])))),
    CONSTRAINT "teklif_kabul_kaniti_eylem_check" CHECK (("eylem" = ANY (ARRAY['kabul'::"text", 'ret'::"text", 'istek'::"text"]))),
    CONSTRAINT "teklif_kabul_kaniti_kabul_ck" CHECK ((("eylem" <> 'kabul'::"text") OR (("buyer_kind" IS NOT NULL) AND ("onaylar" IS NOT NULL) AND ("beyan_surumu" IS NOT NULL) AND ("beyan_ozeti" IS NOT NULL) AND (("maske_at" IS NOT NULL) OR (("ad" IS NOT NULL) AND ("btrim"("ad") <> ''::"text"))) AND (("buyer_kind" <> 'tuketici'::"text") OR COALESCE(((("onaylar" -> 'onBilgi'::"text") = 'true'::"jsonb") AND (("onaylar" -> 'mesafeli'::"text") = 'true'::"jsonb")), false))))),
    CONSTRAINT "teklif_kabul_kaniti_kalem_ozeti_check" CHECK (("kalem_ozeti" ~ '^[0-9a-f]{64}$'::"text")),
    CONSTRAINT "teklif_kabul_kaniti_kisisel_ck" CHECK ((("maske_at" IS NOT NULL) OR (("istek_ip" IS NOT NULL) AND ("gonderilen_adres" IS NOT NULL)))),
    CONSTRAINT "teklif_kabul_kaniti_kod_kanali_check" CHECK (("kod_kanali" = ANY (ARRAY['eposta'::"text", 'sms'::"text"]))),
    CONSTRAINT "teklif_kabul_kaniti_kod_ozeti_check" CHECK (("kod_ozeti" ~ '^[0-9a-f]{64}$'::"text")),
    CONSTRAINT "teklif_kabul_kaniti_metin_check" CHECK ((("metin" IS NULL) OR ("char_length"("metin") <= 4000))),
    CONSTRAINT "teklif_kabul_kaniti_onaylar_check" CHECK ((("onaylar" IS NULL) OR (("jsonb_typeof"("onaylar") = 'object'::"text") AND ("octet_length"(("onaylar")::"text") <= 2000)))),
    CONSTRAINT "teklif_kabul_kaniti_para_birimi_check" CHECK (("para_birimi" ~ '^[A-Z]{3}$'::"text")),
    CONSTRAINT "teklif_kabul_kaniti_revision_no_check" CHECK (("revision_no" >= 1))
);


ALTER TABLE "public"."teklif_kabul_kaniti" OWNER TO "postgres";


COMMENT ON TABLE "public"."teklif_kabul_kaniti" IS 'STS-61: hesapsız kabul/ret/istek KANITI. Değişmez: UPDATE/DELETE/TRUNCATE reddedilir; tek istisna teklif_kabul_kaniti_maskele (kişisel alan maskesi). toplam_kdv_haric = KDV hariç toplam. Yazımı yalnız teklif_kabul_eylem_kaydet yapar.';



CREATE TABLE IF NOT EXISTS "public"."teklif_kabul_kod" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "belirtec_id" "uuid" NOT NULL,
    "amac" "text" NOT NULL,
    "kod_ozeti" "text" NOT NULL,
    "kanal" "text" NOT NULL,
    "gonderilen_adres" "text" NOT NULL,
    "olusturuldu" timestamp with time zone DEFAULT "now"() NOT NULL,
    "son_kullanma" timestamp with time zone NOT NULL,
    CONSTRAINT "teklif_kabul_kod_amac_check" CHECK (("amac" = ANY (ARRAY['kabul'::"text", 'ret'::"text", 'istek'::"text"]))),
    CONSTRAINT "teklif_kabul_kod_gonderilen_adres_check" CHECK ((("char_length"("gonderilen_adres") >= 3) AND ("char_length"("gonderilen_adres") <= 320))),
    CONSTRAINT "teklif_kabul_kod_kanal_check" CHECK (("kanal" = ANY (ARRAY['eposta'::"text", 'sms'::"text"]))),
    CONSTRAINT "teklif_kabul_kod_kod_ozeti_check" CHECK (("kod_ozeti" ~ '^[0-9a-f]{64}$'::"text"))
);


ALTER TABLE "public"."teklif_kabul_kod" OWNER TO "postgres";


COMMENT ON TABLE "public"."teklif_kabul_kod" IS 'STS-61: amaca bağlı tek kullanımlık kod özeti. Kullanılınca satır SİLİNİR (kanıt satırı kod özetini taşır); yeni kod aynı amacın eskisini değiştirir.';



CREATE TABLE IF NOT EXISTS "public"."tenant_modules" (
    "tenant_id" "uuid" NOT NULL,
    "modul" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "tenant_modules_modul_ck" CHECK (("modul" = ANY (ARRAY['satis'::"text", 'cari'::"text", 'stok'::"text", 'satinalma'::"text", 'servis'::"text", 'uretim'::"text", 'muhasebe'::"text", 'magaza'::"text", 'katalog'::"text"])))
);


ALTER TABLE "public"."tenant_modules" OWNER TO "postgres";


COMMENT ON TABLE "public"."tenant_modules" IS 'Kiracının abone olduğu modüller (9 modül). Satır yoksa modül paket dışıdır ve erp_yetki_k false döner. Yazma grant''i yok. ALT-276 ERP-1a.';



CREATE TABLE IF NOT EXISTS "public"."tenant_roles" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "kod" "text" NOT NULL,
    "ad" "text" NOT NULL,
    "sistem" boolean DEFAULT false NOT NULL,
    "moduller" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "eylemler" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "tenant_roles_ad_ck" CHECK ((("btrim"("ad") <> ''::"text") AND ("char_length"("ad") <= 80))),
    CONSTRAINT "tenant_roles_eylemler_ck" CHECK (("eylemler" <@ ARRAY['gor'::"text", 'ekle'::"text", 'degistir'::"text", 'onayla'::"text", 'sil'::"text", 'maliyet'::"text", 'ayar'::"text", 'kullanici'::"text", 'firma_ayar'::"text"])),
    CONSTRAINT "tenant_roles_firma_ck" CHECK (("sistem" OR (("cardinality"("moduller") = 0) AND (NOT ('kullanici'::"text" = ANY ("eylemler"))) AND (NOT ('firma_ayar'::"text" = ANY ("eylemler")))))),
    CONSTRAINT "tenant_roles_kod_ck" CHECK ((("kod" ~ '^[a-z][a-z0-9_]*$'::"text") AND ("char_length"("kod") <= 40))),
    CONSTRAINT "tenant_roles_moduller_ck" CHECK (("moduller" <@ ARRAY['satis'::"text", 'cari'::"text", 'stok'::"text", 'satinalma'::"text", 'servis'::"text", 'uretim'::"text", 'muhasebe'::"text", 'magaza'::"text", 'katalog'::"text"])),
    CONSTRAINT "tenant_roles_sistem_kod_ck" CHECK (("sistem" = ("kod" = ANY (ARRAY['super_admin'::"text", 'admin'::"text", 'moderator'::"text", 'warehouse'::"text", 'sales'::"text", 'viewer'::"text", 'user'::"text", 'muhasebe'::"text"]))))
);


ALTER TABLE "public"."tenant_roles" OWNER TO "postgres";


COMMENT ON TABLE "public"."tenant_roles" IS 'Kiracı rolleri: 8 sistem rolü (7 canlı rol + muhasebe; moduller/eylemler moduller.js ROLLER ve YETKI + firma_ayar eylemi) ve firma rolleri. Yazma grant''i yok (yönetim RPC''leri Dalga 4). ALT-276 ERP-1a.';



CREATE TABLE IF NOT EXISTS "public"."tenants" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "subdomain" "text",
    "custom_domain" "text",
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "features" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "styles" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "config" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "theme_config" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "abonelik_plani" "text"
);


ALTER TABLE "public"."tenants" OWNER TO "postgres";


COMMENT ON COLUMN "public"."tenants"."abonelik_plani" IS 'Kiracının abonelik planı adı. Plan adları henüz karar değil (oz-036): CHECK ve varsayılan yok, değer yazılmadı. Panel okumaz. Modül aboneliği tenant_modules''tadır, bu kolon plan etiketidir. ALT-276 ERP-1a (OPS-718).';



CREATE TABLE IF NOT EXISTS "public"."url_takma_adlari" (
    "tenant_id" "uuid" NOT NULL,
    "tur" "text" NOT NULL,
    "dil" "text" NOT NULL,
    "eski_slug" "text" NOT NULL,
    "hedef_id" "uuid" NOT NULL,
    "sebep" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "url_takma_adlari_dil_check" CHECK (("dil" = ANY (ARRAY['tr'::"text", 'en'::"text", '*'::"text"]))),
    CONSTRAINT "url_takma_adlari_eski_slug_check" CHECK ((("eski_slug" <> ''::"text") AND ("eski_slug" = "lower"("eski_slug")))),
    CONSTRAINT "url_takma_adlari_tur_check" CHECK (("tur" = ANY (ARRAY['urun'::"text", 'sku'::"text", 'aile'::"text", 'kategori'::"text"])))
);


ALTER TABLE "public"."url_takma_adlari" OWNER TO "postgres";


COMMENT ON TABLE "public"."url_takma_adlari" IS 'RLS açık, istemci erişimi yok; yalnız service_role ve SECURITY DEFINER fonksiyonlar (ALT-135). REC-300: eski slug → bugünkü nesne; url_takma_ad_coz()/url_takma_adlari_listele() okur.';



CREATE TABLE IF NOT EXISTS "public"."user_addresses" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "address_line" "text" NOT NULL,
    "district" "text" NOT NULL,
    "city" "text" NOT NULL,
    "postal_code" "text",
    "country" "text" DEFAULT 'Turkey'::"text" NOT NULL,
    "address_type" "text" NOT NULL,
    "is_default" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "is_default_shipping" boolean DEFAULT false,
    "is_default_billing" boolean DEFAULT false,
    "label" "text",
    "full_name" "text",
    "phone" "text",
    "full_address" "text",
    "street_address" "text",
    "tenant_id" "uuid" DEFAULT 'd3b07384-d113-495f-a558-8c38634e0000'::"uuid" NOT NULL,
    CONSTRAINT "user_addresses_address_type_check" CHECK (("address_type" = ANY (ARRAY['shipping'::"text", 'billing'::"text"])))
);


ALTER TABLE "public"."user_addresses" OWNER TO "postgres";


COMMENT ON TABLE "public"."user_addresses" IS '@graphql({"disabled": true})';



CREATE TABLE IF NOT EXISTS "public"."user_invoice_profiles" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "profile_type" "text" NOT NULL,
    "company_name" "text",
    "tax_number" "text",
    "tax_office" "text",
    "first_name" "text",
    "last_name" "text",
    "address_line" "text",
    "district" "text",
    "city" "text",
    "postal_code" "text",
    "country" "text" DEFAULT 'Turkey'::"text" NOT NULL,
    "is_default" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "tenant_id" "uuid" DEFAULT 'd3b07384-d113-495f-a558-8c38634e0000'::"uuid" NOT NULL,
    CONSTRAINT "user_invoice_profiles_profile_type_check" CHECK (("profile_type" = ANY (ARRAY['individual'::"text", 'corporate'::"text"])))
);


ALTER TABLE "public"."user_invoice_profiles" OWNER TO "postgres";


COMMENT ON TABLE "public"."user_invoice_profiles" IS '@graphql({"disabled": true})';



CREATE TABLE IF NOT EXISTS "public"."user_projects" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."user_projects" OWNER TO "postgres";


COMMENT ON TABLE "public"."user_projects" IS '@graphql({"disabled": true})';



CREATE TABLE IF NOT EXISTS "public"."uygulama_alani" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "kume_id" "uuid",
    "kod" "text" NOT NULL,
    "sira" integer DEFAULT 0 NOT NULL,
    "ad_tr" "text" NOT NULL,
    "ad_en" "text",
    "adres_tr" "text",
    "adres_en" "text",
    "onay" "text",
    "durum" "text" DEFAULT 'taslak'::"text" NOT NULL,
    "kaynak" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "uygulama_alani_adres_en_ck" CHECK ((("adres_en" IS NULL) OR ("adres_en" ~ '^/en/[a-z0-9]+(-[a-z0-9]+)*(/[a-z0-9]+(-[a-z0-9]+)*)*$'::"text"))),
    CONSTRAINT "uygulama_alani_adres_tr_ck" CHECK ((("adres_tr" IS NULL) OR ("adres_tr" ~ '^/tr/[a-z0-9]+(-[a-z0-9]+)*(/[a-z0-9]+(-[a-z0-9]+)*)*$'::"text"))),
    CONSTRAINT "uygulama_alani_durum_ck" CHECK (("durum" = ANY (ARRAY['taslak'::"text", 'yayinda'::"text", 'arsiv'::"text"]))),
    CONSTRAINT "uygulama_alani_kod_ck" CHECK (("kod" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::"text"))
);


ALTER TABLE "public"."uygulama_alani" OWNER TO "postgres";


COMMENT ON TABLE "public"."uygulama_alani" IS 'Uygulama alanı (uygulama-alani.json alanlar). Küme bağı isteğe bağlı. adres_tr/adres_en site içi yoldur: /tr/ ya da /en/ ile başlar, küçük harf-rakam-tire parçalı ( //host, mutlak adres ve sondaki / reddedilir). ALT-245 M1.';



CREATE TABLE IF NOT EXISTS "public"."uygulama_bolum_kalemi" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "bolum_id" "uuid" NOT NULL,
    "aile_id" "uuid" NOT NULL,
    "sira" integer DEFAULT 0 NOT NULL,
    "haric" boolean DEFAULT false NOT NULL,
    "kosul_tr" "text",
    "kosul_en" "text",
    "kosul_kaynak" "text",
    "durum" "text" DEFAULT 'taslak'::"text" NOT NULL,
    "kaynak" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "uygulama_bolum_kalemi_durum_ck" CHECK (("durum" = ANY (ARRAY['taslak'::"text", 'yayinda'::"text", 'arsiv'::"text"])))
);


ALTER TABLE "public"."uygulama_bolum_kalemi" OWNER TO "postgres";


COMMENT ON TABLE "public"."uygulama_bolum_kalemi" IS 'Bölümün seri kalemi. Kalemin ailesi bölümün kategorisinde olmalı kuralı M2 doğrulamasındadır (çapraz satır). ALT-245 M1.';



CREATE TABLE IF NOT EXISTS "public"."uygulama_bolumu" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "alan_id" "uuid" NOT NULL,
    "kod" "text" NOT NULL,
    "sira" integer DEFAULT 0 NOT NULL,
    "ad_tr" "text" NOT NULL,
    "ad_en" "text",
    "kural_etiket" "text",
    "kural_tur" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "ana_sayfa" boolean DEFAULT false NOT NULL,
    "durum" "text" DEFAULT 'taslak'::"text" NOT NULL,
    "kaynak" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "uygulama_bolumu_durum_ck" CHECK (("durum" = ANY (ARRAY['taslak'::"text", 'yayinda'::"text", 'arsiv'::"text"]))),
    CONSTRAINT "uygulama_bolumu_kod_ck" CHECK (("kod" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::"text"))
);


ALTER TABLE "public"."uygulama_bolumu" OWNER TO "postgres";


COMMENT ON TABLE "public"."uygulama_bolumu" IS 'Uygulama alanının bölümü. kural_etiket ve kural_tur bölümün hangi kategorileri kapsadığını söyler. ALT-245 M1.';



CREATE TABLE IF NOT EXISTS "public"."uygulama_kumesi" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "kod" "text" NOT NULL,
    "anahtar" "text",
    "onay" "text",
    "notu" "text",
    "durum" "text" DEFAULT 'taslak'::"text" NOT NULL,
    "kaynak" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "uygulama_kumesi_durum_ck" CHECK (("durum" = ANY (ARRAY['taslak'::"text", 'yayinda'::"text", 'arsiv'::"text"]))),
    CONSTRAINT "uygulama_kumesi_kod_ck" CHECK (("kod" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::"text"))
);


ALTER TABLE "public"."uygulama_kumesi" OWNER TO "postgres";


COMMENT ON TABLE "public"."uygulama_kumesi" IS 'Ana sayfada tek blok olarak gösterilen uygulama alanı kümesi (uygulama-alani.json kumeler). ALT-245 M1.';



CREATE TABLE IF NOT EXISTS "public"."uygulama_mahal" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "kod" "text" NOT NULL,
    "tip" "text" NOT NULL,
    "ad_tr" "text" NOT NULL,
    "ad_en" "text",
    "mekanlar" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "baslik_tr" "text",
    "baslik_en" "text",
    "alt_tr" "text",
    "alt_en" "text",
    "adres_tr" "text",
    "adres_en" "text",
    "hikaye_gorsel" "text",
    "hikaye_ust_tr" "text",
    "hikaye_ust_en" "text",
    "hikaye_baslik_tr" "text",
    "hikaye_baslik_en" "text",
    "hikaye_metin_tr" "text",
    "hikaye_metin_en" "text",
    "hikaye_tam" boolean DEFAULT false NOT NULL,
    "durum" "text" DEFAULT 'taslak'::"text" NOT NULL,
    "kaynak" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "uygulama_mahal_adres_en_ck" CHECK ((("adres_en" IS NULL) OR ("adres_en" ~ '^/en/[a-z0-9]+(-[a-z0-9]+)*(/[a-z0-9]+(-[a-z0-9]+)*)*$'::"text"))),
    CONSTRAINT "uygulama_mahal_adres_tr_ck" CHECK ((("adres_tr" IS NULL) OR ("adres_tr" ~ '^/tr/[a-z0-9]+(-[a-z0-9]+)*(/[a-z0-9]+(-[a-z0-9]+)*)*$'::"text"))),
    CONSTRAINT "uygulama_mahal_durum_ck" CHECK (("durum" = ANY (ARRAY['taslak'::"text", 'yayinda'::"text", 'arsiv'::"text"]))),
    CONSTRAINT "uygulama_mahal_hikaye_baslik_metin_ck" CHECK ((("hikaye_baslik_tr" IS NULL) = ("hikaye_metin_tr" IS NULL))),
    CONSTRAINT "uygulama_mahal_hikaye_gorsel_medya_ck" CHECK ((("hikaye_gorsel" IS NULL) OR ("hikaye_gorsel" ~ '^https://medya\.venthub\.com\.tr/[^\s"''()<>\\]+$'::"text"))),
    CONSTRAINT "uygulama_mahal_kod_ck" CHECK (("kod" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::"text"))
);


ALTER TABLE "public"."uygulama_mahal" OWNER TO "postgres";


COMMENT ON TABLE "public"."uygulama_mahal" IS 'Mahal (bina ve mekan) sayfası içeriği (uygulama-alani.json mahaller). hikaye_*: mahal kapak hikayesi (kaynak hikaye nesnesi: gorsel, ust, baslik, metin, tam); hikaye başlığı ve metni birlikte dolu ya da birlikte boştur. adres_tr/adres_en site içi yoldur (/tr/ ya da /en/ ile başlar, küçük harf-rakam-tire parçalı). hikaye_gorsel doluysa medya.venthub.com.tr adresidir (kısıt M2''de eklendi). ALT-245 M1.';



COMMENT ON COLUMN "public"."uygulama_mahal"."hikaye_gorsel" IS 'Mahal kapak hikayesi görseli: doluysa medya.venthub.com.tr adresidir (kısıt uygulama_mahal_hikaye_gorsel_medya_ck, ALT-245 M2). Paket göreli prototip yolunu medya adresine çevirir.';



CREATE TABLE IF NOT EXISTS "public"."uygulama_mahal_parca" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "mahal_id" "uuid" NOT NULL,
    "bolum_id" "uuid" NOT NULL,
    "sira" integer DEFAULT 0 NOT NULL,
    "durum" "text" DEFAULT 'taslak'::"text" NOT NULL,
    "kaynak" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "uygulama_mahal_parca_durum_ck" CHECK (("durum" = ANY (ARRAY['taslak'::"text", 'yayinda'::"text", 'arsiv'::"text"])))
);


ALTER TABLE "public"."uygulama_mahal_parca" OWNER TO "postgres";


COMMENT ON TABLE "public"."uygulama_mahal_parca" IS 'Mahalin parçaları: mahal ile uygulama bölümü eşlemesi. ALT-245 M1.';



CREATE TABLE IF NOT EXISTS "public"."venthub_quote_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "quote_id" "uuid" NOT NULL,
    "product_id" "uuid" NOT NULL,
    "product_name" "text" NOT NULL,
    "qty" integer NOT NULL,
    "note" "text",
    "unit_price" numeric(12,2),
    "currency" "text",
    "valid_until" timestamp with time zone,
    "tenant_id" "uuid" DEFAULT 'd3b07384-d113-495f-a558-8c38634e0000'::"uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "line_no" integer,
    "discount_rate" numeric(5,2),
    "tax_rate" numeric(5,2),
    "line_total" numeric(12,2),
    "group_label" "text",
    "selection_context" "jsonb",
    CONSTRAINT "venthub_quote_items_currency_check" CHECK ((("currency" IS NULL) OR ("char_length"("currency") = 3))),
    CONSTRAINT "venthub_quote_items_qty_check" CHECK (("qty" > 0)),
    CONSTRAINT "venthub_quote_items_selection_context_check" CHECK ((("selection_context" IS NULL) OR COALESCE((("jsonb_typeof"("selection_context") = 'object'::"text") AND ("octet_length"(("selection_context")::"text") <= 4096) AND (NOT (("selection_context" -> 'surum'::"text") IS DISTINCT FROM '1'::"jsonb")) AND ("jsonb_typeof"(("selection_context" -> 'yontem'::"text")) = 'string'::"text") AND (("selection_context" ->> 'yontem'::"text") = ANY (ARRAY['egri'::"text", 'debi'::"text", 'maks_debi'::"text", 'girilmedi'::"text"])) AND ((COALESCE("jsonb_typeof"(("selection_context" -> 'debiM3h'::"text")), 'null'::"text") = 'null'::"text") OR (("jsonb_typeof"(("selection_context" -> 'debiM3h'::"text")) = 'number'::"text") AND (("selection_context" -> 'debiM3h'::"text") > '0'::"jsonb"))) AND ((COALESCE("jsonb_typeof"(("selection_context" -> 'basincPa'::"text")), 'null'::"text") = 'null'::"text") OR (("jsonb_typeof"(("selection_context" -> 'basincPa'::"text")) = 'number'::"text") AND (("selection_context" -> 'basincPa'::"text") >= '0'::"jsonb"))) AND ((COALESCE("jsonb_typeof"(("selection_context" -> 'kademe'::"text")), 'null'::"text") = 'null'::"text") OR (("jsonb_typeof"(("selection_context" -> 'kademe'::"text")) = 'string'::"text") AND (("char_length"(("selection_context" ->> 'kademe'::"text")) >= 1) AND ("char_length"(("selection_context" ->> 'kademe'::"text")) <= 40)) AND (("selection_context" ->> 'kademe'::"text") !~ '[<>&"''`\x01-\x1f\x7f-\x9f]'::"text"))) AND ((COALESCE("jsonb_typeof"(("selection_context" -> 'calismaNoktasi'::"text")), 'null'::"text") = 'null'::"text") OR (("jsonb_typeof"(("selection_context" -> 'calismaNoktasi'::"text")) = 'object'::"text") AND ("jsonb_typeof"((("selection_context" -> 'calismaNoktasi'::"text") -> 'q'::"text")) = 'number'::"text") AND ("jsonb_typeof"((("selection_context" -> 'calismaNoktasi'::"text") -> 'p'::"text")) = 'number'::"text"))) AND ((COALESCE("jsonb_typeof"(("selection_context" -> 'hat'::"text")), 'null'::"text") = 'null'::"text") OR (("jsonb_typeof"(("selection_context" -> 'hat'::"text")) = 'object'::"text") AND ("jsonb_typeof"((("selection_context" -> 'hat'::"text") -> 'elemanlar'::"text")) = 'array'::"text") AND ("jsonb_typeof"((("selection_context" -> 'hat'::"text") -> 'emniyetYuzde'::"text")) = 'number'::"text"))) AND ((COALESCE("jsonb_typeof"(("selection_context" -> 'hukum'::"text")), 'null'::"text") = 'null'::"text") OR (("jsonb_typeof"(("selection_context" -> 'hukum'::"text")) = 'string'::"text") AND (("selection_context" ->> 'hukum'::"text") = ANY (ARRAY['buyuk'::"text", 'yeter'::"text", 'sinirda'::"text", 'yetmez'::"text", 'yok'::"text"])))) AND ("jsonb_typeof"(("selection_context" -> 'kaydedildi'::"text")) = 'string'::"text") AND (("selection_context" ->> 'kaydedildi'::"text") ~ '^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,6})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$'::"text") AND
CASE ("selection_context" ->> 'yontem'::"text")
    WHEN 'egri'::"text" THEN ((COALESCE("jsonb_typeof"(("selection_context" -> 'debiM3h'::"text")), 'null'::"text") <> 'null'::"text") AND (COALESCE("jsonb_typeof"(("selection_context" -> 'basincPa'::"text")), 'null'::"text") <> 'null'::"text") AND ((COALESCE("jsonb_typeof"(("selection_context" -> 'calismaNoktasi'::"text")), 'null'::"text") <> 'null'::"text") OR (NOT (("selection_context" ->> 'hukum'::"text") IS DISTINCT FROM 'yok'::"text"))))
    WHEN 'debi'::"text" THEN ((COALESCE("jsonb_typeof"(("selection_context" -> 'debiM3h'::"text")), 'null'::"text") <> 'null'::"text") AND (COALESCE("jsonb_typeof"(("selection_context" -> 'basincPa'::"text")), 'null'::"text") = 'null'::"text"))
    WHEN 'maks_debi'::"text" THEN ((COALESCE("jsonb_typeof"(("selection_context" -> 'debiM3h'::"text")), 'null'::"text") <> 'null'::"text") AND (COALESCE("jsonb_typeof"(("selection_context" -> 'basincPa'::"text")), 'null'::"text") = 'null'::"text"))
    WHEN 'girilmedi'::"text" THEN ((COALESCE("jsonb_typeof"(("selection_context" -> 'debiM3h'::"text")), 'null'::"text") = 'null'::"text") AND (COALESCE("jsonb_typeof"(("selection_context" -> 'basincPa'::"text")), 'null'::"text") = 'null'::"text") AND (COALESCE("jsonb_typeof"(("selection_context" -> 'calismaNoktasi'::"text")), 'null'::"text") = 'null'::"text") AND (COALESCE("jsonb_typeof"(("selection_context" -> 'hat'::"text")), 'null'::"text") = 'null'::"text") AND (COALESCE("jsonb_typeof"(("selection_context" -> 'hukum'::"text")), 'null'::"text") = 'null'::"text"))
    ELSE false
END), false))),
    CONSTRAINT "venthub_quote_items_unit_price_check" CHECK ((("unit_price" IS NULL) OR ("unit_price" >= (0)::numeric)))
);


ALTER TABLE "public"."venthub_quote_items" OWNER TO "postgres";


COMMENT ON TABLE "public"."venthub_quote_items" IS 'Teklif kalemi — talep anındaki SNAPSHOT (product_name/qty içerik kopyası; project_items satır IDleri kopyalanmaz). unit_price/currency/valid_until yalnız admin yazar (kolon grant).';



COMMENT ON COLUMN "public"."venthub_quote_items"."selection_context" IS 'Teklif kalemi seçim bağlamı (sürüm 1): yöntem, debi, basınç, kademe, çalışma noktası, hat, hüküm. NULL = kayıt yok. Yazım yalnız Edge (service_role); istemci beyanıdır, kanıt ya da fiyat girdisi değildir. Cetvel: quote-standard.md 3.2.1. STS-3.';



CREATE TABLE IF NOT EXISTS "public"."venthub_quotes" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid",
    "source" "text" NOT NULL,
    "source_project_id" "uuid",
    "status" "text" DEFAULT 'requested'::"text" NOT NULL,
    "tenant_id" "uuid" DEFAULT 'd3b07384-d113-495f-a558-8c38634e0000'::"uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "request_email_sent_at" timestamp with time zone,
    "quote_no" "text",
    "revision_no" integer DEFAULT 1 NOT NULL,
    "amended_from" "uuid",
    "root_quote_id" "uuid",
    "superseded_by" "uuid",
    "valid_until" timestamp with time zone,
    "currency" character(3),
    "total_amount" numeric(12,2),
    "contact_name" "text" NOT NULL,
    "contact_email" "text" NOT NULL,
    "contact_phone" "text" NOT NULL,
    "sales_project_id" "uuid",
    "party_role" "text",
    "sent_at" timestamp with time zone,
    "accepted_at" timestamp with time zone,
    "accept_channel" "text",
    "accept_ip" "inet",
    "accept_declaration_version" "text",
    "accept_evidence_ref" "text",
    "accept_recorded_by" "uuid",
    "accepted_revision_no" integer,
    "accept_confirmed_at" timestamp with time zone,
    "accept_confirmed_by" "uuid",
    "cancelled_at" timestamp with time zone,
    "cancel_reason" "text",
    "converted_order_id" "uuid",
    "published_email_sent_at" timestamp with time zone,
    "buyer_kind" "text",
    CONSTRAINT "venthub_quotes_accept_channel_check" CHECK ((("accept_channel" IS NULL) OR ("accept_channel" = ANY (ARRAY['site'::"text", 'email'::"text", 'phone'::"text", 'link_code'::"text"])))),
    CONSTRAINT "venthub_quotes_buyer_kind_ck" CHECK ((("buyer_kind" IS NULL) OR ("buyer_kind" = ANY (ARRAY['tuketici'::"text", 'ticari'::"text"])))),
    CONSTRAINT "venthub_quotes_currency_check" CHECK ((("currency" IS NULL) OR ("currency" ~ '^[A-Z]{3}$'::"text"))),
    CONSTRAINT "venthub_quotes_source_check" CHECK (("source" = ANY (ARRAY['pdp'::"text", 'cart'::"text", 'project'::"text"]))),
    CONSTRAINT "venthub_quotes_status_check" CHECK (("status" = ANY (ARRAY['draft'::"text", 'requested'::"text", 'quoted'::"text", 'accepted'::"text", 'rejected'::"text", 'expired'::"text", 'cancelled'::"text", 'superseded'::"text", 'converted'::"text"])))
);


ALTER TABLE "public"."venthub_quotes" OWNER TO "postgres";


COMMENT ON TABLE "public"."venthub_quotes" IS 'Teklif (RFQ) başlığı — T067-VH. Durum makinesi: requested->quoted->accepted/rejected/expired; terminaller soğurucu. SSOT: src/lib/quotes/quoteStatusMachine.ts + docs/standards/quote-standard.md.';



COMMENT ON COLUMN "public"."venthub_quotes"."request_email_sent_at" IS 'Teklif talebi alındı e-postasının GÖNDERİLDİĞİ an (T068-VH). NULL = henüz gönderilmedi. Damga yalnız gönderim BAŞARILI olduktan sonra atılır; idempotency kaynağıdır.';



COMMENT ON COLUMN "public"."venthub_quotes"."published_email_sent_at" IS 'REC-384: yayim e-postasinin GERCEKTEN gonderildigi an (Edge yazar). sent_at = yayim ani (cetvel §12).';



COMMENT ON COLUMN "public"."venthub_quotes"."buyer_kind" IS 'STS-61: alıcı türü (tuketici/ticari). NULLABLE: şart yayıma DEĞİL hesapsız kabule konur (NULL ise kabul reddedilir); yayım şartı ayrı migration.';



CREATE TABLE IF NOT EXISTS "public"."venthub_returns" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "order_id" "uuid" NOT NULL,
    "status" "text" DEFAULT 'requested'::"text" NOT NULL,
    "reason" "text" NOT NULL,
    "description" "text",
    "refund_amount" numeric(10,2),
    "admin_notes" "text",
    "requested_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "approved_at" timestamp with time zone,
    "processed_at" timestamp with time zone,
    "completed_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "tenant_id" "uuid" DEFAULT 'd3b07384-d113-495f-a558-8c38634e0000'::"uuid" NOT NULL,
    CONSTRAINT "venthub_returns_status_check" CHECK (("status" = ANY (ARRAY['requested'::"text", 'approved'::"text", 'rejected'::"text", 'in_transit'::"text", 'received'::"text", 'refunded'::"text", 'cancelled'::"text"])))
);


ALTER TABLE "public"."venthub_returns" OWNER TO "postgres";


COMMENT ON TABLE "public"."venthub_returns" IS '@graphql({"disabled": true})';



CREATE OR REPLACE VIEW "public"."view_admin_orders" WITH ("security_invoker"='true') AS
 SELECT "o"."id",
    "o"."order_number",
    "o"."user_id",
    "o"."status",
    "o"."total_amount",
    "o"."shipping_method",
    "o"."shipping_address",
    "o"."billing_address",
    "o"."invoice_profile",
    "o"."payment_method",
    "o"."payment_status",
    "o"."conversation_id",
    "o"."shipping_carrier",
    "o"."shipping_tracking_number",
    "o"."shipped_at",
    "o"."delivered_at",
    "o"."created_at",
    "o"."updated_at",
    "o"."customer_name",
    "o"."customer_email",
    "o"."carrier",
    "o"."tracking_url",
    "o"."subtotal_snapshot",
    "o"."legal_consents",
    "o"."invoice_type",
    "o"."invoice_info",
    "o"."customer_phone",
    "o"."tracking_number",
    "o"."coupon_code",
    "o"."coupon_discount",
    "o"."locale",
    "o"."tenant_id",
    ("o"."id")::"text" AS "id_text",
    "o"."conversation_id" AS "conversation_id_text",
    ((((((((((((((((((COALESCE(("o"."id")::"text", ''::"text") || ' '::"text") || COALESCE("o"."conversation_id", ''::"text")) || ' '::"text") || COALESCE("o"."order_number", ''::"text")) || ' '::"text") || COALESCE("o"."customer_email", ''::"text")) || ' '::"text") || COALESCE("o"."customer_name", ''::"text")) || ' '::"text") || COALESCE("o"."customer_phone", ''::"text")) || ' '::"text") || COALESCE(("o"."invoice_info")::"text", ''::"text")) || ' '::"text") || COALESCE(("o"."billing_address")::"text", ''::"text")) || ' '::"text") || COALESCE(("o"."shipping_address")::"text", ''::"text")) || ' '::"text") || COALESCE("p"."full_name", ''::"text")) AS "search_text"
   FROM ("public"."venthub_orders" "o"
     LEFT JOIN "public"."user_profiles" "p" ON (("o"."user_id" = "p"."id")));


ALTER VIEW "public"."view_admin_orders" OWNER TO "postgres";


COMMENT ON VIEW "public"."view_admin_orders" IS 'Admin siparis listesinin okuma yuzeyi. security_invoker=true: RLS cagirana gore uygulanir. payment_token ve payment_debug kolonlari bilerek YOK (authenticated icin okunamaz, ALT-419). Yazma yolu DEGIL.';



CREATE OR REPLACE VIEW "public"."view_admin_returns" WITH ("security_invoker"='false', "security_barrier"='true') AS
 SELECT "r"."id",
    "r"."user_id",
    "r"."order_id",
    "r"."status",
    "r"."reason",
    "r"."description",
    "r"."refund_amount",
    "r"."admin_notes",
    "r"."requested_at",
    "r"."approved_at",
    "r"."processed_at",
    "r"."completed_at",
    "r"."created_at",
    "r"."updated_at",
    "r"."tenant_id",
    "o"."order_number",
    "o"."customer_name",
    "o"."customer_email",
    "o"."total_amount",
    ((((((((COALESCE("r"."reason", ''::"text") || ' '::"text") || COALESCE("r"."description", ''::"text")) || ' '::"text") || COALESCE("o"."order_number", ''::"text")) || ' '::"text") || COALESCE("o"."customer_name", ''::"text")) || ' '::"text") || COALESCE("o"."customer_email", ''::"text")) AS "search_text"
   FROM ("public"."venthub_returns" "r"
     LEFT JOIN "public"."venthub_orders" "o" ON ((("o"."id" = "r"."order_id") AND ("o"."tenant_id" = "r"."tenant_id"))))
  WHERE (("r"."tenant_id" = "public"."jwt_tenant_id"()) AND ( SELECT "public"."is_admin_user"() AS "is_admin_user"));


ALTER VIEW "public"."view_admin_returns" OWNER TO "postgres";


COMMENT ON VIEW "public"."view_admin_returns" IS 'Admin iade listesinin okuma yüzeyi. Sahibin yetkisiyle okur (security_invoker=false, RLS atlanır): kiracı süzgeci (jwt_tenant_id) ve is_admin_user() kapısı GÖRÜNÜMÜN İÇİNDEDİR, security_barrier=true. Yazma yolu DEĞİL: statü güncellemeleri public.venthub_returns üzerinde yapılır. ALT-409.';



CREATE OR REPLACE VIEW "public"."view_admin_uninvoiced_orders" WITH ("security_invoker"='true') AS
 SELECT "id",
    "order_number",
    "created_at",
    "total_amount",
    "customer_name",
    "customer_email",
    "invoice_type",
    "invoice_info"
   FROM "public"."venthub_orders" "o"
  WHERE (("payment_status" = 'paid'::"text") AND "public"."is_admin_user"() AND (NOT (EXISTS ( SELECT 1
           FROM "public"."order_invoices" "i"
          WHERE ("i"."order_id" = "o"."id")))));


ALTER VIEW "public"."view_admin_uninvoiced_orders" OWNER TO "postgres";


COMMENT ON VIEW "public"."view_admin_uninvoiced_orders" IS 'Odemesi tamamlanmis ama fatura defterinde satiri olmayan siparisler. security_invoker=true; satir kapisi is_admin_user() ile view govdesinde.';



CREATE TABLE IF NOT EXISTS "public"."vitrin_ayari" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "garanti_yil" smallint,
    "stok_gosterimi" "text" DEFAULT 'gizle'::"text" NOT NULL,
    "sirket" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "yasal_deger" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "satis_kipi" "text",
    "durum" "text" DEFAULT 'taslak'::"text" NOT NULL,
    "kaynak" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "sosyal" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    CONSTRAINT "vitrin_ayari_durum_ck" CHECK (("durum" = ANY (ARRAY['taslak'::"text", 'yayinda'::"text", 'arsiv'::"text"]))),
    CONSTRAINT "vitrin_ayari_garanti_yil_ck" CHECK ((("garanti_yil" IS NULL) OR (("garanti_yil" >= 0) AND ("garanti_yil" <= 10)))),
    CONSTRAINT "vitrin_ayari_jsonb_nesne_ck" CHECK ((("jsonb_typeof"("sirket") = 'object'::"text") AND ("jsonb_typeof"("yasal_deger") = 'object'::"text"))),
    CONSTRAINT "vitrin_ayari_sosyal_ck" CHECK (
CASE
    WHEN ("jsonb_typeof"("sosyal") = 'array'::"text") THEN (("jsonb_array_length"("sosyal") <= 12) AND (NOT "jsonb_path_exists"("sosyal", 'strict $[*]?(@.type() != "object")'::"jsonpath")) AND (NOT "jsonb_path_exists"("sosyal", '$[*]?(((((((@.type() != "object" || !(@."ad".type() == "string")) || !(@."url".type() == "string")) || exists (@.keyvalue()?(@."key" != "ad" && @."key" != "url"))) || !(@."ad" like_regex "^[A-Za-z0-9ÇçĞğİıÖöŞşÜü ._+()&-]{1,40}$")) || !(@."url" like_regex "^.{1,255}$")) || !(@."url" like_regex "^[ -~]*$")) || !(@."url" like_regex "^https://[^/@?#[:space:][:cntrl:]]+([/?#][^[:space:][:cntrl:]]*)?$"))'::"jsonpath")) AND (("sosyal")::"text" !~ '[<>\\'']'::"text"))
    ELSE false
END),
    CONSTRAINT "vitrin_ayari_stok_gosterimi_ck" CHECK (("stok_gosterimi" = ANY (ARRAY['sor'::"text", 'goster'::"text", 'gizle'::"text"])))
);


ALTER TABLE "public"."vitrin_ayari" OWNER TO "postgres";


COMMENT ON TABLE "public"."vitrin_ayari" IS 'Kiracı başına tek satır vitrin ayarı. satis_kipi yalnız yer tutucudur, varsayılansız ve kısıtsızdır; tek kaynak satis-kipi-gecis-standard ayarıdır, bu kolon ikinci kaynak değildir: hiçbir yazıcı kümesine girmez, hiçbir okuma yolu ona bakmaz. ALT-245 M1.';



COMMENT ON COLUMN "public"."vitrin_ayari"."sosyal" IS 'Sosyal hesap bağlantıları (KTL-151): en çok 12 öğelik dizi, sıra dizi sırasıdır; öğe {"ad": görünen platform adı (1-40 karakter, harf rakam boşluk . _ + ( ) & -), "url": https:// ile başlayan ASCII adres, en çok 255 karakter, kullanıcı:parola@ yok} (CHECK). Anon okuyabilir (kolon düzeyi SELECT); yazıcı panel (Mağaza > Site bilgileri).';



CREATE TABLE IF NOT EXISTS "public"."webhook_olaylari" (
    "olay_kimligi" "uuid" NOT NULL,
    "alindi" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."webhook_olaylari" OWNER TO "postgres";


COMMENT ON TABLE "public"."webhook_olaylari" IS 'ALT-76: /api/webhook/supabase tekrar koruması. Yalnız webhook_olay_tuket() yazar; 1 saatten eski satırlar aynı fonksiyonda silinir.';



CREATE TABLE IF NOT EXISTS "public"."wizard_selections" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid",
    "session_id" "text" NOT NULL,
    "door_width_cm" integer NOT NULL,
    "door_height_cm" integer NOT NULL,
    "usage_location" "text",
    "sector" "text",
    "wind_condition" "text",
    "traffic_intensity" "text",
    "heating_needed" "text",
    "climate_zone" "text",
    "calculated_airflow_m3h" integer,
    "calculated_nozzle_velocity" numeric(5,2),
    "calculated_power_w" integer,
    "recommended_series" "text",
    "recommended_product_ids" "uuid"[],
    "selected_product_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "ip_address" "inet",
    "user_agent" "text",
    "order_id" "uuid",
    "tenant_id" "uuid" DEFAULT 'd3b07384-d113-495f-a558-8c38634e0000'::"uuid" NOT NULL
);


ALTER TABLE "public"."wizard_selections" OWNER TO "postgres";


COMMENT ON TABLE "public"."wizard_selections" IS 'Hava perdesi seçim wizard kaydları - hukuki koruma amaçlı | @graphql({"disabled": true})';



COMMENT ON COLUMN "public"."wizard_selections"."session_id" IS 'Anonim kullanıcılar için oturum tanımlayıcı';



COMMENT ON COLUMN "public"."wizard_selections"."calculated_airflow_m3h" IS 'Formül ile hesaplanan gerekli debi (m³/h)';



COMMENT ON COLUMN "public"."wizard_selections"."order_id" IS 'Bu seçimle ilişkilendirilen sipariş (varsa)';



CREATE TABLE IF NOT EXISTS "public"."yer" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tenant_id" "uuid" NOT NULL,
    "kod" "text" NOT NULL,
    "ad" "text" NOT NULL,
    "tur" "text" DEFAULT 'diger'::"text" NOT NULL,
    "ust_id" "uuid",
    "il" "text",
    "ilce" "text",
    "adres" "text",
    "aciklama" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "yer_ad_ck" CHECK ((("btrim"("ad") <> ''::"text") AND ("char_length"("ad") <= 200))),
    CONSTRAINT "yer_kod_ck" CHECK (("kod" ~ '^Y-[0-9]{4,9}$'::"text")),
    CONSTRAINT "yer_metin_ck" CHECK (((("il" IS NULL) OR (("btrim"("il") <> ''::"text") AND ("char_length"("il") <= 200))) AND (("ilce" IS NULL) OR (("btrim"("ilce") <> ''::"text") AND ("char_length"("ilce") <= 200))) AND (("adres" IS NULL) OR (("btrim"("adres") <> ''::"text") AND ("char_length"("adres") <= 2000))) AND (("aciklama" IS NULL) OR (("btrim"("aciklama") <> ''::"text") AND ("char_length"("aciklama") <= 2000))))),
    CONSTRAINT "yer_tur_ck" CHECK (("tur" = ANY (ARRAY['avm'::"text", 'otel'::"text", 'restoran'::"text", 'ofis'::"text", 'hastane'::"text", 'fabrika'::"text", 'konut'::"text", 'okul'::"text", 'diger'::"text"]))),
    CONSTRAINT "yer_ust_ck" CHECK (("ust_id" <> "id"))
);


ALTER TABLE "public"."yer" OWNER TO "postgres";


COMMENT ON TABLE "public"."yer" IS 'Yer (AVM, otel, hastane...): ağaç yapılı (ust_id), kod yalnız tetikle (Y-0001). İçinde yer ya da projesi olan yer silinmez (FK RESTRICT). Satış modülü yetkisinde. ALT-307 ERP-1b.';



ALTER TABLE ONLY "public"."returns_webhook_events" ALTER COLUMN "id" SET DEFAULT "nextval"('"public"."returns_webhook_events_id_seq"'::"regclass");



ALTER TABLE ONLY "public"."search_reindex_queue" ALTER COLUMN "id" SET DEFAULT "nextval"('"public"."search_reindex_queue_id_seq"'::"regclass");



ALTER TABLE ONLY "public"."shipping_webhook_events" ALTER COLUMN "id" SET DEFAULT "nextval"('"public"."shipping_webhook_events_id_seq"'::"regclass");



ALTER TABLE ONLY "public"."_migration_ledger"
    ADD CONSTRAINT "_migration_ledger_pkey" PRIMARY KEY ("name");



ALTER TABLE "public"."admin_audit_log"
    ADD CONSTRAINT "admin_audit_log_cagiran_kaynak_ck" CHECK ((("cagiran_kaynak" IS NULL) OR ("cagiran_kaynak" = ANY (ARRAY['panel'::"text", 'katalog_betigi'::"text", 'unopim_paketi'::"text"])))) NOT VALID;



ALTER TABLE ONLY "public"."admin_audit_log"
    ADD CONSTRAINT "admin_audit_log_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."brands"
    ADD CONSTRAINT "brands_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."brands"
    ADD CONSTRAINT "brands_tenant_id_slug_key" UNIQUE ("tenant_id", "slug");



ALTER TABLE ONLY "public"."cari_adres"
    ADD CONSTRAINT "cari_adres_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."cari_adres"
    ADD CONSTRAINT "cari_adres_tenant_id_uq" UNIQUE ("tenant_id", "id");



ALTER TABLE ONLY "public"."cari_banka"
    ADD CONSTRAINT "cari_banka_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."cari_banka"
    ADD CONSTRAINT "cari_banka_tenant_id_uq" UNIQUE ("tenant_id", "id");



ALTER TABLE ONLY "public"."cari_finans"
    ADD CONSTRAINT "cari_finans_cari_uq" UNIQUE ("tenant_id", "cari_id");



ALTER TABLE ONLY "public"."cari_finans"
    ADD CONSTRAINT "cari_finans_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."cari_finans"
    ADD CONSTRAINT "cari_finans_tenant_id_uq" UNIQUE ("tenant_id", "id");



ALTER TABLE ONLY "public"."cari"
    ADD CONSTRAINT "cari_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."cari_teminat"
    ADD CONSTRAINT "cari_teminat_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."cari_teminat"
    ADD CONSTRAINT "cari_teminat_tenant_id_uq" UNIQUE ("tenant_id", "id");



ALTER TABLE ONLY "public"."cari"
    ADD CONSTRAINT "cari_tenant_id_uq" UNIQUE ("tenant_id", "id");



ALTER TABLE ONLY "public"."cari"
    ADD CONSTRAINT "cari_tenant_kod_uq" UNIQUE ("tenant_id", "kod");



ALTER TABLE ONLY "public"."cari_yetkili"
    ADD CONSTRAINT "cari_yetkili_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."cari_yetkili"
    ADD CONSTRAINT "cari_yetkili_tenant_id_uq" UNIQUE ("tenant_id", "id");



ALTER TABLE ONLY "public"."cart_items"
    ADD CONSTRAINT "cart_items_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."categories"
    ADD CONSTRAINT "categories_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."categories"
    ADD CONSTRAINT "categories_slug_key" UNIQUE ("slug");



ALTER TABLE ONLY "public"."category_mapping_rules"
    ADD CONSTRAINT "category_mapping_rules_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."client_errors"
    ADD CONSTRAINT "client_errors_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."contact_messages"
    ADD CONSTRAINT "contact_messages_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."coupons"
    ADD CONSTRAINT "coupons_code_key" UNIQUE ("code");



ALTER TABLE ONLY "public"."coupons"
    ADD CONSTRAINT "coupons_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."currency_rates"
    ADD CONSTRAINT "currency_rates_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."data_subject_requests"
    ADD CONSTRAINT "data_subject_requests_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."erp_sayac"
    ADD CONSTRAINT "erp_sayac_pkey" PRIMARY KEY ("tenant_id", "tur");



ALTER TABLE ONLY "public"."error_groups"
    ADD CONSTRAINT "error_groups_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."error_groups"
    ADD CONSTRAINT "error_groups_signature_key" UNIQUE ("signature");



ALTER TABLE ONLY "public"."firma_ayar"
    ADD CONSTRAINT "firma_ayar_pkey" PRIMARY KEY ("tenant_id", "alan");



ALTER TABLE ONLY "public"."goods_receipts"
    ADD CONSTRAINT "goods_receipts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."goods_receipts"
    ADD CONSTRAINT "goods_receipts_po_document_uniq" UNIQUE ("po_id", "document_no");



ALTER TABLE ONLY "public"."icerik_yasal"
    ADD CONSTRAINT "icerik_yasal_kod_surum_uq" UNIQUE ("tenant_id", "kod", "surum");



ALTER TABLE ONLY "public"."icerik_yasal"
    ADD CONSTRAINT "icerik_yasal_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."icerik_yasal"
    ADD CONSTRAINT "icerik_yasal_tenant_id_uq" UNIQUE ("tenant_id", "id");



ALTER TABLE ONLY "public"."icerik_yazi_aile"
    ADD CONSTRAINT "icerik_yazi_aile_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."icerik_yazi_aile"
    ADD CONSTRAINT "icerik_yazi_aile_tenant_id_uq" UNIQUE ("tenant_id", "id");



ALTER TABLE ONLY "public"."icerik_yazi_aile"
    ADD CONSTRAINT "icerik_yazi_aile_yazi_aile_uq" UNIQUE ("tenant_id", "yazi_id", "aile_id");



ALTER TABLE ONLY "public"."icerik_yazi"
    ADD CONSTRAINT "icerik_yazi_kod_uq" UNIQUE ("tenant_id", "kod");



ALTER TABLE ONLY "public"."icerik_yazi"
    ADD CONSTRAINT "icerik_yazi_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."icerik_yazi"
    ADD CONSTRAINT "icerik_yazi_slug_en_uq" UNIQUE ("tenant_id", "slug_en");



ALTER TABLE ONLY "public"."icerik_yazi"
    ADD CONSTRAINT "icerik_yazi_slug_tr_uq" UNIQUE ("tenant_id", "slug_tr");



ALTER TABLE ONLY "public"."icerik_yazi"
    ADD CONSTRAINT "icerik_yazi_tenant_id_uq" UNIQUE ("tenant_id", "id");



ALTER TABLE ONLY "public"."inventory_movements"
    ADD CONSTRAINT "inventory_movements_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."inventory_settings"
    ADD CONSTRAINT "inventory_settings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."katalog_aile"
    ADD CONSTRAINT "katalog_aile_kod_uq" UNIQUE ("tenant_id", "kod");



ALTER TABLE ONLY "public"."katalog_aile"
    ADD CONSTRAINT "katalog_aile_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."katalog_aile"
    ADD CONSTRAINT "katalog_aile_slug_en_uq" UNIQUE ("tenant_id", "slug_en");



ALTER TABLE ONLY "public"."katalog_aile"
    ADD CONSTRAINT "katalog_aile_slug_tr_uq" UNIQUE ("tenant_id", "slug_tr");



ALTER TABLE ONLY "public"."katalog_aile"
    ADD CONSTRAINT "katalog_aile_tenant_id_uq" UNIQUE ("tenant_id", "id");



ALTER TABLE ONLY "public"."katalog_aile_uygulama"
    ADD CONSTRAINT "katalog_aile_uygulama_aile_alan_uq" UNIQUE ("tenant_id", "aile_id", "alan_id");



ALTER TABLE ONLY "public"."katalog_aile_uygulama"
    ADD CONSTRAINT "katalog_aile_uygulama_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."katalog_aile_uygulama"
    ADD CONSTRAINT "katalog_aile_uygulama_tenant_id_uq" UNIQUE ("tenant_id", "id");



ALTER TABLE ONLY "public"."katalog_fiyat_listesi"
    ADD CONSTRAINT "katalog_fiyat_listesi_id_para_uq" UNIQUE ("tenant_id", "id", "para_birimi");



ALTER TABLE ONLY "public"."katalog_fiyat_listesi"
    ADD CONSTRAINT "katalog_fiyat_listesi_kod_segment_para_uq" UNIQUE NULLS NOT DISTINCT ("tenant_id", "kod", "segment", "para_birimi");



ALTER TABLE ONLY "public"."katalog_fiyat_listesi"
    ADD CONSTRAINT "katalog_fiyat_listesi_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."katalog_fiyat_listesi"
    ADD CONSTRAINT "katalog_fiyat_listesi_tenant_id_uq" UNIQUE ("tenant_id", "id");



ALTER TABLE ONLY "public"."katalog_kategori_aile_baglanti"
    ADD CONSTRAINT "katalog_kategori_aile_baglanti_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."katalog_kategori_aile_baglanti"
    ADD CONSTRAINT "katalog_kategori_aile_baglanti_tenant_id_uq" UNIQUE ("tenant_id", "id");



ALTER TABLE ONLY "public"."katalog_kategori_aile_baglanti"
    ADD CONSTRAINT "katalog_kategori_aile_baglanti_uq" UNIQUE ("tenant_id", "kategori_id", "aile_id");



ALTER TABLE ONLY "public"."katalog_kategori_baglanti"
    ADD CONSTRAINT "katalog_kategori_baglanti_cift_uq" UNIQUE ("tenant_id", "kategori_id", "ebeveyn_id");



ALTER TABLE ONLY "public"."katalog_kategori_baglanti"
    ADD CONSTRAINT "katalog_kategori_baglanti_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."katalog_kategori_baglanti"
    ADD CONSTRAINT "katalog_kategori_baglanti_tenant_id_uq" UNIQUE ("tenant_id", "id");



ALTER TABLE ONLY "public"."katalog_kategori"
    ADD CONSTRAINT "katalog_kategori_kod_uq" UNIQUE ("tenant_id", "kod");



ALTER TABLE ONLY "public"."katalog_kategori"
    ADD CONSTRAINT "katalog_kategori_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."katalog_kategori"
    ADD CONSTRAINT "katalog_kategori_slug_en_uq" UNIQUE ("tenant_id", "slug_en");



ALTER TABLE ONLY "public"."katalog_kategori"
    ADD CONSTRAINT "katalog_kategori_slug_tr_uq" UNIQUE ("tenant_id", "slug_tr");



ALTER TABLE ONLY "public"."katalog_kategori_sss"
    ADD CONSTRAINT "katalog_kategori_sss_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."katalog_kategori_sss"
    ADD CONSTRAINT "katalog_kategori_sss_sira_uq" UNIQUE ("tenant_id", "kategori_id", "sira");



ALTER TABLE ONLY "public"."katalog_kategori_sss"
    ADD CONSTRAINT "katalog_kategori_sss_tenant_id_uq" UNIQUE ("tenant_id", "id");



ALTER TABLE ONLY "public"."katalog_kategori"
    ADD CONSTRAINT "katalog_kategori_tenant_id_uq" UNIQUE ("tenant_id", "id");



ALTER TABLE ONLY "public"."katalog_marka"
    ADD CONSTRAINT "katalog_marka_kod_uq" UNIQUE ("tenant_id", "kod");



ALTER TABLE ONLY "public"."katalog_marka"
    ADD CONSTRAINT "katalog_marka_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."katalog_marka"
    ADD CONSTRAINT "katalog_marka_slug_uq" UNIQUE ("tenant_id", "slug");



ALTER TABLE ONLY "public"."katalog_marka"
    ADD CONSTRAINT "katalog_marka_tenant_id_uq" UNIQUE ("tenant_id", "id");



ALTER TABLE ONLY "public"."katalog_model_fiyat"
    ADD CONSTRAINT "katalog_model_fiyat_model_liste_para_bas_uq" UNIQUE ("tenant_id", "model_id", "liste_id", "para_birimi", "gecerli_bas");



ALTER TABLE ONLY "public"."katalog_model_fiyat"
    ADD CONSTRAINT "katalog_model_fiyat_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."katalog_model_fiyat"
    ADD CONSTRAINT "katalog_model_fiyat_tenant_id_uq" UNIQUE ("tenant_id", "id");



ALTER TABLE ONLY "public"."katalog_model_gorsel"
    ADD CONSTRAINT "katalog_model_gorsel_model_yol_uq" UNIQUE ("tenant_id", "model_id", "yol");



ALTER TABLE ONLY "public"."katalog_model_gorsel"
    ADD CONSTRAINT "katalog_model_gorsel_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."katalog_model_gorsel"
    ADD CONSTRAINT "katalog_model_gorsel_tenant_id_uq" UNIQUE ("tenant_id", "id");



ALTER TABLE ONLY "public"."katalog_model_kademe"
    ADD CONSTRAINT "katalog_model_kademe_model_kademe_uq" UNIQUE ("tenant_id", "model_id", "kademe_no");



ALTER TABLE ONLY "public"."katalog_model_kademe"
    ADD CONSTRAINT "katalog_model_kademe_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."katalog_model_kademe"
    ADD CONSTRAINT "katalog_model_kademe_tenant_id_uq" UNIQUE ("tenant_id", "id");



ALTER TABLE ONLY "public"."katalog_model"
    ADD CONSTRAINT "katalog_model_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."katalog_model"
    ADD CONSTRAINT "katalog_model_sku_uq" UNIQUE ("tenant_id", "sku");



ALTER TABLE ONLY "public"."katalog_model_stok"
    ADD CONSTRAINT "katalog_model_stok_pkey" PRIMARY KEY ("model_id");



ALTER TABLE ONLY "public"."katalog_model"
    ADD CONSTRAINT "katalog_model_tenant_id_uq" UNIQUE ("tenant_id", "id");



ALTER TABLE ONLY "public"."katalog_ozellik"
    ADD CONSTRAINT "katalog_ozellik_anahtar_uq" UNIQUE ("tenant_id", "anahtar");



ALTER TABLE ONLY "public"."katalog_ozellik_deger"
    ADD CONSTRAINT "katalog_ozellik_deger_ozellik_kod_uq" UNIQUE ("tenant_id", "ozellik_id", "kod");



ALTER TABLE ONLY "public"."katalog_ozellik_deger"
    ADD CONSTRAINT "katalog_ozellik_deger_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."katalog_ozellik_deger"
    ADD CONSTRAINT "katalog_ozellik_deger_tenant_id_uq" UNIQUE ("tenant_id", "id");



ALTER TABLE ONLY "public"."katalog_ozellik_grup"
    ADD CONSTRAINT "katalog_ozellik_grup_kod_uq" UNIQUE ("tenant_id", "kod");



ALTER TABLE ONLY "public"."katalog_ozellik_grup"
    ADD CONSTRAINT "katalog_ozellik_grup_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."katalog_ozellik_grup"
    ADD CONSTRAINT "katalog_ozellik_grup_tenant_id_uq" UNIQUE ("tenant_id", "id");



ALTER TABLE ONLY "public"."katalog_ozellik"
    ADD CONSTRAINT "katalog_ozellik_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."katalog_ozellik"
    ADD CONSTRAINT "katalog_ozellik_tenant_id_uq" UNIQUE ("tenant_id", "id");



ALTER TABLE ONLY "public"."katalog_tazeleme_kuyrugu"
    ADD CONSTRAINT "katalog_tazeleme_kuyrugu_anahtar_uq" UNIQUE ("tenant_id", "tablo", "kayit_id");



ALTER TABLE ONLY "public"."katalog_tazeleme_kuyrugu"
    ADD CONSTRAINT "katalog_tazeleme_kuyrugu_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."katalog_ust_aile"
    ADD CONSTRAINT "katalog_ust_aile_kod_uq" UNIQUE ("tenant_id", "kod");



ALTER TABLE ONLY "public"."katalog_ust_aile"
    ADD CONSTRAINT "katalog_ust_aile_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."katalog_ust_aile"
    ADD CONSTRAINT "katalog_ust_aile_slug_en_uq" UNIQUE ("tenant_id", "slug_en");



ALTER TABLE ONLY "public"."katalog_ust_aile"
    ADD CONSTRAINT "katalog_ust_aile_slug_tr_uq" UNIQUE ("tenant_id", "slug_tr");



ALTER TABLE ONLY "public"."katalog_ust_aile"
    ADD CONSTRAINT "katalog_ust_aile_tenant_id_uq" UNIQUE ("tenant_id", "id");



ALTER TABLE ONLY "public"."katalog_ust_aile"
    ADD CONSTRAINT "katalog_ust_aile_tenant_marka_id_uq" UNIQUE ("tenant_id", "marka_id", "id");



ALTER TABLE ONLY "public"."kullanici_riza"
    ADD CONSTRAINT "kullanici_riza_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."kullanici_rol"
    ADD CONSTRAINT "kullanici_rol_pkey" PRIMARY KEY ("tenant_id", "kullanici_id");



ALTER TABLE ONLY "public"."kullanici_tercih"
    ADD CONSTRAINT "kullanici_tercih_pkey" PRIMARY KEY ("tenant_id", "kullanici_id", "anahtar");



ALTER TABLE ONLY "public"."misafir_sepet"
    ADD CONSTRAINT "misafir_sepet_belirtec_ozeti_uq" UNIQUE ("tenant_id", "belirtec_ozeti");



ALTER TABLE ONLY "public"."misafir_sepet"
    ADD CONSTRAINT "misafir_sepet_istek_anahtari_uq" UNIQUE ("tenant_id", "istek_anahtari");



ALTER TABLE ONLY "public"."misafir_sepet"
    ADD CONSTRAINT "misafir_sepet_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."misafir_sepet"
    ADD CONSTRAINT "misafir_sepet_tenant_id_id_uq" UNIQUE ("tenant_id", "id");



ALTER TABLE ONLY "public"."order_attachments"
    ADD CONSTRAINT "order_attachments_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."order_email_events"
    ADD CONSTRAINT "order_email_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."order_invoices"
    ADD CONSTRAINT "order_invoices_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."order_notes"
    ADD CONSTRAINT "order_notes_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."order_number_counters"
    ADD CONSTRAINT "order_number_counters_pkey" PRIMARY KEY ("gun");



ALTER TABLE ONLY "public"."order_refund_events"
    ADD CONSTRAINT "order_refund_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."organizations"
    ADD CONSTRAINT "organizations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."payment_transactions"
    ADD CONSTRAINT "payment_transactions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."payment_transactions"
    ADD CONSTRAINT "payment_transactions_transaction_id_key" UNIQUE ("transaction_id");



ALTER TABLE ONLY "public"."price_lists"
    ADD CONSTRAINT "price_lists_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."pricing_policy"
    ADD CONSTRAINT "pricing_policy_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."pricing_rule"
    ADD CONSTRAINT "pricing_rule_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."product_authorities"
    ADD CONSTRAINT "product_authorities_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."product_costs"
    ADD CONSTRAINT "product_costs_id_key" UNIQUE ("id");



ALTER TABLE ONLY "public"."product_costs"
    ADD CONSTRAINT "product_costs_pkey" PRIMARY KEY ("product_id");



ALTER TABLE ONLY "public"."product_costs"
    ADD CONSTRAINT "product_costs_product_tenant_uk" UNIQUE ("product_id", "tenant_id");



ALTER TABLE ONLY "public"."product_families"
    ADD CONSTRAINT "product_families_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."product_families"
    ADD CONSTRAINT "product_families_tenant_id_slug_key" UNIQUE ("tenant_id", "slug");



ALTER TABLE ONLY "public"."product_images"
    ADD CONSTRAINT "product_images_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."product_prices"
    ADD CONSTRAINT "product_prices_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."product_prices"
    ADD CONSTRAINT "product_prices_unique" UNIQUE ("product_id", "price_list_id", "currency", "valid_from");



COMMENT ON CONSTRAINT "product_prices_unique" ON "public"."product_prices" IS 'Cache tekil anahtarı: (ürün, fiyat listesi, PARA BİRİMİ, geçerlilik başlangıcı) — cetvel §8.1.';



ALTER TABLE ONLY "public"."product_search_index"
    ADD CONSTRAINT "product_search_index_pkey" PRIMARY KEY ("product_id");



ALTER TABLE ONLY "public"."products"
    ADD CONSTRAINT "products_id_tenant_uk" UNIQUE ("id", "tenant_id");



ALTER TABLE ONLY "public"."products"
    ADD CONSTRAINT "products_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."products"
    ADD CONSTRAINT "products_sku_key" UNIQUE ("sku");



ALTER TABLE ONLY "public"."proje"
    ADD CONSTRAINT "proje_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."proje"
    ADD CONSTRAINT "proje_tenant_id_uq" UNIQUE ("tenant_id", "id");



ALTER TABLE ONLY "public"."proje"
    ADD CONSTRAINT "proje_tenant_kod_uq" UNIQUE ("tenant_id", "kod");



ALTER TABLE ONLY "public"."proje_yer"
    ADD CONSTRAINT "proje_yer_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."proje_yer"
    ADD CONSTRAINT "proje_yer_tenant_id_uq" UNIQUE ("tenant_id", "id");



ALTER TABLE ONLY "public"."proje_yer"
    ADD CONSTRAINT "proje_yer_uq" UNIQUE ("tenant_id", "proje_id", "yer_id");



ALTER TABLE ONLY "public"."project_items"
    ADD CONSTRAINT "project_items_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."project_items"
    ADD CONSTRAINT "project_items_project_id_product_id_key" UNIQUE ("project_id", "product_id");



ALTER TABLE ONLY "public"."purchase_order_items"
    ADD CONSTRAINT "purchase_order_items_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."purchase_order_items"
    ADD CONSTRAINT "purchase_order_items_po_product_uniq" UNIQUE ("po_id", "product_id");



ALTER TABLE ONLY "public"."purchase_orders"
    ADD CONSTRAINT "purchase_orders_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."quote_email_events"
    ADD CONSTRAINT "quote_email_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."quote_number_counters"
    ADD CONSTRAINT "quote_number_counters_pkey" PRIMARY KEY ("tenant_id", "gun");



ALTER TABLE ONLY "public"."rate_limits"
    ADD CONSTRAINT "rate_limits_pkey" PRIMARY KEY ("key", "bucket");



ALTER TABLE ONLY "public"."refund_attempts"
    ADD CONSTRAINT "refund_attempts_key_uniq" UNIQUE ("order_id", "idempotency_key");



ALTER TABLE ONLY "public"."refund_attempts"
    ADD CONSTRAINT "refund_attempts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."returns_webhook_events"
    ADD CONSTRAINT "returns_webhook_events_event_id_key" UNIQUE ("event_id");



ALTER TABLE ONLY "public"."returns_webhook_events"
    ADD CONSTRAINT "returns_webhook_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."role_permissions"
    ADD CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("tenant_id", "rol_id", "alan");



ALTER TABLE ONLY "public"."satis_talep_imha_gunlugu"
    ADD CONSTRAINT "satis_talep_imha_gunlugu_kosum_kiraci_uq" UNIQUE ("kosum_id", "tenant_id");



ALTER TABLE ONLY "public"."satis_talep_imha_gunlugu"
    ADD CONSTRAINT "satis_talep_imha_gunlugu_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."satis_talep"
    ADD CONSTRAINT "satis_talep_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."satis_talep_silme_gunlugu"
    ADD CONSTRAINT "satis_talep_silme_gunlugu_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."search_reindex_queue"
    ADD CONSTRAINT "search_reindex_queue_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."shipping_email_events"
    ADD CONSTRAINT "shipping_email_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."shipping_idempotency"
    ADD CONSTRAINT "shipping_idempotency_pkey" PRIMARY KEY ("key");



ALTER TABLE ONLY "public"."shipping_webhook_events"
    ADD CONSTRAINT "shipping_webhook_events_event_id_key" UNIQUE ("event_id");



ALTER TABLE ONLY "public"."shipping_webhook_events"
    ADD CONSTRAINT "shipping_webhook_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."shopping_carts"
    ADD CONSTRAINT "shopping_carts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."site_settings"
    ADD CONSTRAINT "site_settings_key_key" UNIQUE ("key");



ALTER TABLE ONLY "public"."site_settings"
    ADD CONSTRAINT "site_settings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."suppliers"
    ADD CONSTRAINT "suppliers_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."suppliers"
    ADD CONSTRAINT "suppliers_tenant_name_uniq" UNIQUE ("tenant_id", "name");



ALTER TABLE ONLY "public"."teklif_kabul_belirteci"
    ADD CONSTRAINT "teklif_kabul_belirteci_bilesik_uq" UNIQUE ("id", "tenant_id", "quote_id", "revision_no");



ALTER TABLE ONLY "public"."teklif_kabul_belirteci"
    ADD CONSTRAINT "teklif_kabul_belirteci_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."teklif_kabul_kaniti"
    ADD CONSTRAINT "teklif_kabul_kaniti_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."teklif_kabul_kod"
    ADD CONSTRAINT "teklif_kabul_kod_amac_uq" UNIQUE ("belirtec_id", "amac");



ALTER TABLE ONLY "public"."teklif_kabul_kod"
    ADD CONSTRAINT "teklif_kabul_kod_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."tenant_modules"
    ADD CONSTRAINT "tenant_modules_pkey" PRIMARY KEY ("tenant_id", "modul");



ALTER TABLE ONLY "public"."tenant_roles"
    ADD CONSTRAINT "tenant_roles_kod_uq" UNIQUE ("tenant_id", "kod");



ALTER TABLE ONLY "public"."tenant_roles"
    ADD CONSTRAINT "tenant_roles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."tenant_roles"
    ADD CONSTRAINT "tenant_roles_tenant_id_sistem_uq" UNIQUE ("tenant_id", "id", "sistem");



ALTER TABLE ONLY "public"."tenant_roles"
    ADD CONSTRAINT "tenant_roles_tenant_id_uq" UNIQUE ("tenant_id", "id");



ALTER TABLE ONLY "public"."tenants"
    ADD CONSTRAINT "tenants_custom_domain_key" UNIQUE ("custom_domain");



ALTER TABLE ONLY "public"."tenants"
    ADD CONSTRAINT "tenants_name_key" UNIQUE ("name");



ALTER TABLE ONLY "public"."tenants"
    ADD CONSTRAINT "tenants_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."tenants"
    ADD CONSTRAINT "tenants_subdomain_key" UNIQUE ("subdomain");



ALTER TABLE ONLY "public"."url_takma_adlari"
    ADD CONSTRAINT "url_takma_adlari_pkey" PRIMARY KEY ("tenant_id", "tur", "dil", "eski_slug");



ALTER TABLE ONLY "public"."user_addresses"
    ADD CONSTRAINT "user_addresses_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."user_invoice_profiles"
    ADD CONSTRAINT "user_invoice_profiles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."user_profiles"
    ADD CONSTRAINT "user_profiles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."user_projects"
    ADD CONSTRAINT "user_projects_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."uygulama_alani"
    ADD CONSTRAINT "uygulama_alani_kod_uq" UNIQUE ("tenant_id", "kod");



ALTER TABLE ONLY "public"."uygulama_alani"
    ADD CONSTRAINT "uygulama_alani_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."uygulama_alani"
    ADD CONSTRAINT "uygulama_alani_tenant_id_uq" UNIQUE ("tenant_id", "id");



ALTER TABLE ONLY "public"."uygulama_bolum_kalemi"
    ADD CONSTRAINT "uygulama_bolum_kalemi_bolum_aile_uq" UNIQUE ("tenant_id", "bolum_id", "aile_id");



ALTER TABLE ONLY "public"."uygulama_bolum_kalemi"
    ADD CONSTRAINT "uygulama_bolum_kalemi_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."uygulama_bolum_kalemi"
    ADD CONSTRAINT "uygulama_bolum_kalemi_tenant_id_uq" UNIQUE ("tenant_id", "id");



ALTER TABLE ONLY "public"."uygulama_bolumu"
    ADD CONSTRAINT "uygulama_bolumu_alan_kod_uq" UNIQUE ("tenant_id", "alan_id", "kod");



ALTER TABLE ONLY "public"."uygulama_bolumu"
    ADD CONSTRAINT "uygulama_bolumu_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."uygulama_bolumu"
    ADD CONSTRAINT "uygulama_bolumu_tenant_id_uq" UNIQUE ("tenant_id", "id");



ALTER TABLE ONLY "public"."uygulama_kumesi"
    ADD CONSTRAINT "uygulama_kumesi_kod_uq" UNIQUE ("tenant_id", "kod");



ALTER TABLE ONLY "public"."uygulama_kumesi"
    ADD CONSTRAINT "uygulama_kumesi_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."uygulama_kumesi"
    ADD CONSTRAINT "uygulama_kumesi_tenant_id_uq" UNIQUE ("tenant_id", "id");



ALTER TABLE ONLY "public"."uygulama_mahal"
    ADD CONSTRAINT "uygulama_mahal_kod_uq" UNIQUE ("tenant_id", "kod");



ALTER TABLE ONLY "public"."uygulama_mahal_parca"
    ADD CONSTRAINT "uygulama_mahal_parca_mahal_bolum_uq" UNIQUE ("tenant_id", "mahal_id", "bolum_id");



ALTER TABLE ONLY "public"."uygulama_mahal_parca"
    ADD CONSTRAINT "uygulama_mahal_parca_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."uygulama_mahal_parca"
    ADD CONSTRAINT "uygulama_mahal_parca_tenant_id_uq" UNIQUE ("tenant_id", "id");



ALTER TABLE ONLY "public"."uygulama_mahal"
    ADD CONSTRAINT "uygulama_mahal_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."uygulama_mahal"
    ADD CONSTRAINT "uygulama_mahal_tenant_id_uq" UNIQUE ("tenant_id", "id");



ALTER TABLE ONLY "public"."venthub_order_items"
    ADD CONSTRAINT "venthub_order_items_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."venthub_orders"
    ADD CONSTRAINT "venthub_orders_order_number_key" UNIQUE ("order_number");



ALTER TABLE ONLY "public"."venthub_orders"
    ADD CONSTRAINT "venthub_orders_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."venthub_quote_items"
    ADD CONSTRAINT "venthub_quote_items_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."venthub_quotes"
    ADD CONSTRAINT "venthub_quotes_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."venthub_quotes"
    ADD CONSTRAINT "venthub_quotes_tenant_id_id_uq" UNIQUE ("tenant_id", "id");



ALTER TABLE ONLY "public"."venthub_returns"
    ADD CONSTRAINT "venthub_returns_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."vitrin_ayari"
    ADD CONSTRAINT "vitrin_ayari_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."vitrin_ayari"
    ADD CONSTRAINT "vitrin_ayari_tenant_id_uq" UNIQUE ("tenant_id", "id");



ALTER TABLE ONLY "public"."vitrin_ayari"
    ADD CONSTRAINT "vitrin_ayari_tenant_tek_uq" UNIQUE ("tenant_id");



ALTER TABLE ONLY "public"."webhook_olaylari"
    ADD CONSTRAINT "webhook_olaylari_pkey" PRIMARY KEY ("olay_kimligi");



ALTER TABLE ONLY "public"."wizard_selections"
    ADD CONSTRAINT "wizard_selections_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."yer"
    ADD CONSTRAINT "yer_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."yer"
    ADD CONSTRAINT "yer_tenant_id_uq" UNIQUE ("tenant_id", "id");



ALTER TABLE ONLY "public"."yer"
    ADD CONSTRAINT "yer_tenant_kod_uq" UNIQUE ("tenant_id", "kod");



CREATE INDEX "brands_tenant_id_idx" ON "public"."brands" USING "btree" ("tenant_id");



CREATE UNIQUE INDEX "cari_adres_birincil_uq" ON "public"."cari_adres" USING "btree" ("tenant_id", "cari_id") WHERE "birincil";



CREATE INDEX "cari_adres_cari_idx" ON "public"."cari_adres" USING "btree" ("tenant_id", "cari_id");



CREATE INDEX "cari_ana_cari_idx" ON "public"."cari" USING "btree" ("tenant_id", "ana_cari_id") WHERE ("ana_cari_id" IS NOT NULL);



CREATE UNIQUE INDEX "cari_banka_birincil_uq" ON "public"."cari_banka" USING "btree" ("tenant_id", "cari_id") WHERE "birincil";



CREATE INDEX "cari_banka_cari_idx" ON "public"."cari_banka" USING "btree" ("tenant_id", "cari_id");



CREATE INDEX "cari_kullanici_idx" ON "public"."cari" USING "btree" ("kullanici_id") WHERE ("kullanici_id" IS NOT NULL);



CREATE INDEX "cari_sorumlu_idx" ON "public"."cari" USING "btree" ("sorumlu_id") WHERE ("sorumlu_id" IS NOT NULL);



CREATE INDEX "cari_teminat_cari_idx" ON "public"."cari_teminat" USING "btree" ("tenant_id", "cari_id");



CREATE UNIQUE INDEX "cari_tenant_kullanici_uq" ON "public"."cari" USING "btree" ("tenant_id", "kullanici_id") WHERE ("kullanici_id" IS NOT NULL);



CREATE INDEX "cari_vergi_no_idx" ON "public"."cari" USING "btree" ("tenant_id", "vergi_no") WHERE ("vergi_no" IS NOT NULL);



CREATE UNIQUE INDEX "cari_yetkili_birincil_uq" ON "public"."cari_yetkili" USING "btree" ("tenant_id", "cari_id") WHERE "birincil";



CREATE INDEX "cari_yetkili_cari_idx" ON "public"."cari_yetkili" USING "btree" ("tenant_id", "cari_id");



CREATE UNIQUE INDEX "cart_items_cart_product_unique" ON "public"."cart_items" USING "btree" ("cart_id", "product_id");



CREATE UNIQUE INDEX "categories_en_slug_tenant_uq" ON "public"."categories" USING "btree" ("tenant_id", "lower"(COALESCE(NULLIF((("metadata" -> 'slug'::"text") ->> 'en'::"text"), ''::"text"), "slug")));



COMMENT ON INDEX "public"."categories_en_slug_tenant_uq" IS 'URN-85: kiracı içinde EN gorunen kategori slug''i tekil (metadata.slug.en, bossa kanonik slug; kucuk harf). Ihlal = 23505. Diller arasi golgeleme ENGELLENMEZ.';



CREATE INDEX "categories_tenant_id_idx" ON "public"."categories" USING "btree" ("tenant_id");



CREATE UNIQUE INDEX "categories_tr_slug_tenant_uq" ON "public"."categories" USING "btree" ("tenant_id", "lower"(COALESCE(NULLIF((("metadata" -> 'slug'::"text") ->> 'tr'::"text"), ''::"text"), "slug")));



COMMENT ON INDEX "public"."categories_tr_slug_tenant_uq" IS 'URN-85: kiracı içinde TR gorunen kategori slug''i tekil (metadata.slug.tr, bossa kanonik slug; kucuk harf). Ihlal = 23505. Diller arasi golgeleme ENGELLENMEZ.';



CREATE INDEX "currency_rates_latest_idx" ON "public"."currency_rates" USING "btree" ("tenant_id", "quote_ccy", "effective_date" DESC, "fetched_at" DESC);



CREATE UNIQUE INDEX "currency_rates_tcmb_daily_uq" ON "public"."currency_rates" USING "btree" ("tenant_id", "quote_ccy", "effective_date") WHERE ("source" = 'tcmb'::"text");



CREATE INDEX "goods_receipts_po_idx" ON "public"."goods_receipts" USING "btree" ("po_id");



CREATE INDEX "icerik_yazi_aile_aile_idx" ON "public"."icerik_yazi_aile" USING "btree" ("tenant_id", "aile_id");



CREATE INDEX "icerik_yazi_aile_yazi_idx" ON "public"."icerik_yazi_aile" USING "btree" ("tenant_id", "yazi_id", "sira");



CREATE INDEX "idx_admin_audit_log_tenant_id" ON "public"."admin_audit_log" USING "btree" ("tenant_id");



CREATE INDEX "idx_cart_items_price_list_id" ON "public"."cart_items" USING "btree" ("price_list_id");



CREATE INDEX "idx_cart_items_product_id" ON "public"."cart_items" USING "btree" ("product_id");



CREATE INDEX "idx_cart_items_tenant_id" ON "public"."cart_items" USING "btree" ("tenant_id");



CREATE INDEX "idx_categories_menu_label" ON "public"."categories" USING "btree" ("menu_label");



CREATE INDEX "idx_categories_parent_id" ON "public"."categories" USING "btree" ("parent_id");



CREATE INDEX "idx_category_mapping_rules_target_subcategory" ON "public"."category_mapping_rules" USING "btree" ("target_subcategory_id");



CREATE INDEX "idx_client_errors_at" ON "public"."client_errors" USING "btree" ("at");



CREATE INDEX "idx_client_errors_group_id" ON "public"."client_errors" USING "btree" ("group_id");



CREATE INDEX "idx_coupons_active_valid" ON "public"."coupons" USING "btree" ("is_active", "valid_from", "valid_until") WHERE ("is_active" = true);



CREATE INDEX "idx_coupons_code" ON "public"."coupons" USING "btree" ("code");



CREATE INDEX "idx_coupons_created_by" ON "public"."coupons" USING "btree" ("created_by");



CREATE INDEX "idx_coupons_tenant_id" ON "public"."coupons" USING "btree" ("tenant_id");



CREATE INDEX "idx_data_subject_requests_handled_by" ON "public"."data_subject_requests" USING "btree" ("handled_by");



CREATE INDEX "idx_dsr_status_due" ON "public"."data_subject_requests" USING "btree" ("status", "due_at");



CREATE INDEX "idx_dsr_user" ON "public"."data_subject_requests" USING "btree" ("user_id");



CREATE INDEX "idx_error_groups_assigned_to" ON "public"."error_groups" USING "btree" ("assigned_to");



CREATE INDEX "idx_goods_receipts_tenant_id" ON "public"."goods_receipts" USING "btree" ("tenant_id");



CREATE INDEX "idx_inventory_movements_batch_id" ON "public"."inventory_movements" USING "btree" ("batch_id");



CREATE INDEX "idx_inventory_movements_original_id" ON "public"."inventory_movements" USING "btree" ("original_movement_id");



CREATE INDEX "idx_inventory_movements_product_id" ON "public"."inventory_movements" USING "btree" ("product_id");



CREATE INDEX "idx_inventory_movements_reversed_by" ON "public"."inventory_movements" USING "btree" ("reversed_by_movement_id");



CREATE INDEX "idx_inventory_movements_tenant_id" ON "public"."inventory_movements" USING "btree" ("tenant_id");



CREATE INDEX "idx_inventory_settings_tenant_id" ON "public"."inventory_settings" USING "btree" ("tenant_id");



CREATE INDEX "idx_order_attachments_created_by" ON "public"."order_attachments" USING "btree" ("created_by");



CREATE INDEX "idx_order_attachments_order_id" ON "public"."order_attachments" USING "btree" ("order_id");



CREATE INDEX "idx_order_attachments_tenant_id" ON "public"."order_attachments" USING "btree" ("tenant_id");



CREATE INDEX "idx_order_email_events_order_id" ON "public"."order_email_events" USING "btree" ("order_id");



CREATE INDEX "idx_order_email_events_order_kind" ON "public"."order_email_events" USING "btree" ("order_id", "kind", "created_at" DESC);



CREATE INDEX "idx_order_invoices_issued_by" ON "public"."order_invoices" USING "btree" ("issued_by");



CREATE INDEX "idx_order_notes_order_id" ON "public"."order_notes" USING "btree" ("order_id");



CREATE INDEX "idx_order_notes_tenant_id" ON "public"."order_notes" USING "btree" ("tenant_id");



CREATE INDEX "idx_order_notes_user_id" ON "public"."order_notes" USING "btree" ("user_id");



CREATE INDEX "idx_order_refund_events_tenant_id" ON "public"."order_refund_events" USING "btree" ("tenant_id");



CREATE INDEX "idx_payment_transactions_order_id" ON "public"."payment_transactions" USING "btree" ("order_id");



CREATE INDEX "idx_payment_transactions_user_id" ON "public"."payment_transactions" USING "btree" ("user_id");



CREATE INDEX "idx_price_lists_tenant_id" ON "public"."price_lists" USING "btree" ("tenant_id");



CREATE INDEX "idx_pricing_rule_price_book_id" ON "public"."pricing_rule" USING "btree" ("price_book_id");



CREATE INDEX "idx_product_authorities_product_id" ON "public"."product_authorities" USING "btree" ("product_id");



CREATE INDEX "idx_product_families_subcategory_id" ON "public"."product_families" USING "btree" ("subcategory_id");



CREATE INDEX "idx_product_images_product_id" ON "public"."product_images" USING "btree" ("product_id");



CREATE INDEX "idx_product_prices_price_list_id" ON "public"."product_prices" USING "btree" ("price_list_id");



CREATE INDEX "idx_product_prices_tenant_id" ON "public"."product_prices" USING "btree" ("tenant_id");



CREATE INDEX "idx_products_brand_trgm" ON "public"."products" USING "gin" ("brand" "extensions"."gin_trgm_ops");



CREATE INDEX "idx_products_category_id" ON "public"."products" USING "btree" ("category_id");



CREATE INDEX "idx_products_featured" ON "public"."products" USING "btree" ("is_featured") WHERE ("status" = 'active'::"text");



CREATE INDEX "idx_products_name_trgm" ON "public"."products" USING "gin" ("name" "extensions"."gin_trgm_ops");



CREATE INDEX "idx_products_slug" ON "public"."products" USING "btree" ("slug");



CREATE INDEX "idx_products_subcategory_id" ON "public"."products" USING "btree" ("subcategory_id");



CREATE INDEX "idx_project_items_product_id" ON "public"."project_items" USING "btree" ("product_id");



CREATE INDEX "idx_purchase_order_items_tenant_id" ON "public"."purchase_order_items" USING "btree" ("tenant_id");



CREATE INDEX "idx_quote_email_events_quote" ON "public"."quote_email_events" USING "btree" ("quote_id", "created_at" DESC);



CREATE INDEX "idx_refund_attempts_tenant_id" ON "public"."refund_attempts" USING "btree" ("tenant_id");



CREATE INDEX "idx_returns_webhook_events_tenant_id" ON "public"."returns_webhook_events" USING "btree" ("tenant_id");



CREATE INDEX "idx_shipping_email_events_order_id" ON "public"."shipping_email_events" USING "btree" ("order_id");



CREATE INDEX "idx_shipping_email_events_tenant_id" ON "public"."shipping_email_events" USING "btree" ("tenant_id");



CREATE INDEX "idx_shipping_webhook_events_tenant_id" ON "public"."shipping_webhook_events" USING "btree" ("tenant_id");



CREATE INDEX "idx_shopping_carts_tenant_id" ON "public"."shopping_carts" USING "btree" ("tenant_id");



CREATE UNIQUE INDEX "idx_shopping_carts_user_unique" ON "public"."shopping_carts" USING "btree" ("user_id");



CREATE INDEX "idx_site_settings_updated_by" ON "public"."site_settings" USING "btree" ("updated_by");



CREATE INDEX "idx_teklif_kabul_belirteci_teklif" ON "public"."teklif_kabul_belirteci" USING "btree" ("tenant_id", "quote_id");



CREATE INDEX "idx_teklif_kabul_kaniti_belirtec" ON "public"."teklif_kabul_kaniti" USING "btree" ("belirtec_id");



CREATE INDEX "idx_teklif_kabul_kaniti_teklif" ON "public"."teklif_kabul_kaniti" USING "btree" ("tenant_id", "quote_id");



CREATE INDEX "idx_user_addresses_tenant_id" ON "public"."user_addresses" USING "btree" ("tenant_id");



CREATE INDEX "idx_user_addresses_user_id" ON "public"."user_addresses" USING "btree" ("user_id");



COMMENT ON INDEX "public"."idx_user_addresses_user_id" IS 'ALT-299: user_id ile süzme (adres tavanı tetiği count(*), adres listesi, RLS) ve auth.users FK''si için. 20250910 perf migration''ı düşürmüştü; geri eklendi.';



CREATE INDEX "idx_user_invoice_profiles_tenant_id" ON "public"."user_invoice_profiles" USING "btree" ("tenant_id");



CREATE INDEX "idx_user_invoice_profiles_user_id" ON "public"."user_invoice_profiles" USING "btree" ("user_id");



CREATE INDEX "idx_user_profiles_tenant_id" ON "public"."user_profiles" USING "btree" ("tenant_id");



CREATE INDEX "idx_user_projects_user_id" ON "public"."user_projects" USING "btree" ("user_id");



CREATE INDEX "idx_venthub_order_items_order_id" ON "public"."venthub_order_items" USING "btree" ("order_id");



CREATE INDEX "idx_venthub_order_items_product_id" ON "public"."venthub_order_items" USING "btree" ("product_id");



CREATE INDEX "idx_venthub_order_items_tenant_id" ON "public"."venthub_order_items" USING "btree" ("tenant_id");



CREATE INDEX "idx_venthub_orders_tenant_id" ON "public"."venthub_orders" USING "btree" ("tenant_id");



CREATE INDEX "idx_venthub_orders_user_id" ON "public"."venthub_orders" USING "btree" ("user_id");



CREATE INDEX "idx_venthub_quote_items_product_id" ON "public"."venthub_quote_items" USING "btree" ("product_id");



CREATE INDEX "idx_venthub_quote_items_quote" ON "public"."venthub_quote_items" USING "btree" ("quote_id");



CREATE INDEX "idx_venthub_quote_items_tenant_id" ON "public"."venthub_quote_items" USING "btree" ("tenant_id");



CREATE INDEX "idx_venthub_quotes_accept_confirmed_by" ON "public"."venthub_quotes" USING "btree" ("accept_confirmed_by");



CREATE INDEX "idx_venthub_quotes_accept_recorded_by" ON "public"."venthub_quotes" USING "btree" ("accept_recorded_by");



CREATE INDEX "idx_venthub_quotes_amended_from" ON "public"."venthub_quotes" USING "btree" ("amended_from");



CREATE INDEX "idx_venthub_quotes_created" ON "public"."venthub_quotes" USING "btree" ("created_at");



CREATE INDEX "idx_venthub_quotes_root" ON "public"."venthub_quotes" USING "btree" ("root_quote_id");



CREATE INDEX "idx_venthub_quotes_source_project_id" ON "public"."venthub_quotes" USING "btree" ("source_project_id");



CREATE INDEX "idx_venthub_quotes_status" ON "public"."venthub_quotes" USING "btree" ("status");



CREATE INDEX "idx_venthub_quotes_superseded_by" ON "public"."venthub_quotes" USING "btree" ("superseded_by");



CREATE INDEX "idx_venthub_quotes_user" ON "public"."venthub_quotes" USING "btree" ("user_id");



CREATE INDEX "idx_venthub_quotes_valid_until" ON "public"."venthub_quotes" USING "btree" ("valid_until");



CREATE INDEX "idx_venthub_returns_order_id" ON "public"."venthub_returns" USING "btree" ("order_id");



CREATE INDEX "idx_venthub_returns_tenant_id" ON "public"."venthub_returns" USING "btree" ("tenant_id");



CREATE INDEX "idx_venthub_returns_user_id" ON "public"."venthub_returns" USING "btree" ("user_id");



CREATE INDEX "idx_wizard_selections_created_at" ON "public"."wizard_selections" USING "btree" ("created_at");



CREATE INDEX "idx_wizard_selections_order_id" ON "public"."wizard_selections" USING "btree" ("order_id");



CREATE INDEX "idx_wizard_selections_selected_product_id" ON "public"."wizard_selections" USING "btree" ("selected_product_id");



CREATE INDEX "idx_wizard_selections_session_id" ON "public"."wizard_selections" USING "btree" ("session_id");



CREATE INDEX "idx_wizard_selections_tenant_id" ON "public"."wizard_selections" USING "btree" ("tenant_id");



CREATE INDEX "idx_wizard_selections_user_id" ON "public"."wizard_selections" USING "btree" ("user_id");



CREATE INDEX "inventory_movements_goods_receipt_idx" ON "public"."inventory_movements" USING "btree" ("goods_receipt_id") WHERE ("goods_receipt_id" IS NOT NULL);



CREATE UNIQUE INDEX "inventory_movements_order_product_reason_key" ON "public"."inventory_movements" USING "btree" ("order_id", "product_id", "reason") WHERE ("order_id" IS NOT NULL);



CREATE INDEX "katalog_aile_kategori_idx" ON "public"."katalog_aile" USING "btree" ("tenant_id", "kategori_id");



CREATE INDEX "katalog_aile_marka_seri_idx" ON "public"."katalog_aile" USING "btree" ("tenant_id", "marka_id", "seri_kodu");



CREATE INDEX "katalog_aile_ust_aile_idx" ON "public"."katalog_aile" USING "btree" ("tenant_id", "ust_aile_id");



CREATE INDEX "katalog_aile_uygulama_alan_idx" ON "public"."katalog_aile_uygulama" USING "btree" ("tenant_id", "alan_id");



CREATE INDEX "katalog_kategori_aile_baglanti_aile_idx" ON "public"."katalog_kategori_aile_baglanti" USING "btree" ("tenant_id", "aile_id");



CREATE INDEX "katalog_kategori_aile_baglanti_kategori_idx" ON "public"."katalog_kategori_aile_baglanti" USING "btree" ("tenant_id", "kategori_id", "sira");



CREATE INDEX "katalog_kategori_baglanti_ebeveyn_idx" ON "public"."katalog_kategori_baglanti" USING "btree" ("tenant_id", "ebeveyn_id", "sira");



CREATE INDEX "katalog_kategori_sss_kategori_idx" ON "public"."katalog_kategori_sss" USING "btree" ("tenant_id", "kategori_id", "sira");



CREATE INDEX "katalog_kategori_ust_idx" ON "public"."katalog_kategori" USING "btree" ("tenant_id", "ust_id");



CREATE UNIQUE INDEX "katalog_model_adres_en_uq" ON "public"."katalog_model" USING "btree" ("tenant_id", ((("slug_en" || '-p-'::"text") || "lower"("sku"))));



CREATE UNIQUE INDEX "katalog_model_adres_tr_uq" ON "public"."katalog_model" USING "btree" ("tenant_id", ((("slug_tr" || '-p-'::"text") || "lower"("sku"))));



CREATE INDEX "katalog_model_aile_idx" ON "public"."katalog_model" USING "btree" ("tenant_id", "aile_id");



CREATE INDEX "katalog_model_fiyat_liste_idx" ON "public"."katalog_model_fiyat" USING "btree" ("tenant_id", "liste_id");



CREATE INDEX "katalog_model_fiyat_model_idx" ON "public"."katalog_model_fiyat" USING "btree" ("tenant_id", "model_id");



CREATE INDEX "katalog_model_gorsel_model_idx" ON "public"."katalog_model_gorsel" USING "btree" ("tenant_id", "model_id", "sira");



CREATE INDEX "katalog_model_kademe_model_idx" ON "public"."katalog_model_kademe" USING "btree" ("tenant_id", "model_id");



CREATE INDEX "katalog_model_slug_en_idx" ON "public"."katalog_model" USING "btree" ("tenant_id", "slug_en");



CREATE INDEX "katalog_model_slug_tr_idx" ON "public"."katalog_model" USING "btree" ("tenant_id", "slug_tr");



CREATE INDEX "katalog_model_stok_tenant_idx" ON "public"."katalog_model_stok" USING "btree" ("tenant_id");



CREATE INDEX "katalog_ozellik_deger_ozellik_idx" ON "public"."katalog_ozellik_deger" USING "btree" ("tenant_id", "ozellik_id", "sira");



CREATE INDEX "katalog_ozellik_grup_idx" ON "public"."katalog_ozellik" USING "btree" ("tenant_id", "grup");



CREATE INDEX "katalog_tazeleme_kuyrugu_durum_idx" ON "public"."katalog_tazeleme_kuyrugu" USING "btree" ("durum", "id");



CREATE INDEX "katalog_ust_aile_marka_idx" ON "public"."katalog_ust_aile" USING "btree" ("tenant_id", "marka_id");



CREATE INDEX "kullanici_riza_kullanici_tur_idx" ON "public"."kullanici_riza" USING "btree" ("user_id", "tur", "id" DESC);



CREATE INDEX "kullanici_rol_kullanici_idx" ON "public"."kullanici_rol" USING "btree" ("kullanici_id");



CREATE INDEX "kullanici_rol_rol_idx" ON "public"."kullanici_rol" USING "btree" ("tenant_id", "rol_id");



CREATE INDEX "kullanici_tercih_kullanici_idx" ON "public"."kullanici_tercih" USING "btree" ("kullanici_id");



CREATE INDEX "misafir_sepet_temizlenebilir_son_kullanma_idx" ON "public"."misafir_sepet" USING "btree" ("son_kullanma") WHERE ("durum" = ANY (ARRAY['hazir'::"text", 'iptal'::"text"]));



CREATE UNIQUE INDEX "order_invoices_invoice_no_uniq" ON "public"."order_invoices" USING "btree" ("lower"("btrim"("invoice_no")));



CREATE INDEX "order_invoices_order_id_idx" ON "public"."order_invoices" USING "btree" ("order_id");



CREATE INDEX "pricing_policy_brand_idx" ON "public"."pricing_policy" USING "btree" ("brand_id") WHERE ("brand_id" IS NOT NULL);



CREATE INDEX "pricing_policy_category_idx" ON "public"."pricing_policy" USING "btree" ("category_id") WHERE ("category_id" IS NOT NULL);



CREATE INDEX "pricing_policy_product_idx" ON "public"."pricing_policy" USING "btree" ("product_id") WHERE ("product_id" IS NOT NULL);



CREATE INDEX "pricing_policy_tenant_scope_idx" ON "public"."pricing_policy" USING "btree" ("tenant_id", "scope", "priority" DESC);



CREATE INDEX "pricing_rule_brand_idx" ON "public"."pricing_rule" USING "btree" ("brand_id") WHERE ("brand_id" IS NOT NULL);



CREATE INDEX "pricing_rule_category_idx" ON "public"."pricing_rule" USING "btree" ("category_id") WHERE ("category_id" IS NOT NULL);



CREATE INDEX "pricing_rule_product_idx" ON "public"."pricing_rule" USING "btree" ("product_id") WHERE ("product_id" IS NOT NULL);



CREATE INDEX "pricing_rule_tenant_scope_idx" ON "public"."pricing_rule" USING "btree" ("tenant_id", "scope", "priority" DESC);



CREATE UNIQUE INDEX "pricing_rule_urun_tek_sabit_uq" ON "public"."pricing_rule" USING "btree" ("tenant_id", "product_id") WHERE (("scope" = 1) AND ("method" = 'fixed'::"text") AND ("price_book_id" IS NULL) AND ("min_quantity" = (1)::numeric) AND ("currency" IS NULL) AND ("valid_from" IS NULL) AND ("valid_to" IS NULL));



COMMENT ON INDEX "public"."pricing_rule_urun_tek_sabit_uq" IS 'REC-412: urun basina TEK sabit fiyat kurali (scope 1, fixed, tum kitaplar, adet 1, para birimi ve gecerlilik penceresi bos). Ihlal = 23505; setProductFixedPrice ekleme dalinda yakalayip gunceller.';



CREATE INDEX "product_authorities_tenant_id_idx" ON "public"."product_authorities" USING "btree" ("tenant_id");



CREATE INDEX "product_families_brand_id_idx" ON "public"."product_families" USING "btree" ("brand_id");



CREATE INDEX "product_families_category_idx" ON "public"."product_families" USING "btree" ("category_id", "subcategory_id");



CREATE INDEX "product_families_name_i18n_gin" ON "public"."product_families" USING "gin" ("name_i18n" "jsonb_path_ops");



CREATE INDEX "product_families_parent_idx" ON "public"."product_families" USING "btree" ("parent_family_id") WHERE ("parent_family_id" IS NOT NULL);



CREATE INDEX "product_families_tenant_id_idx" ON "public"."product_families" USING "btree" ("tenant_id");



CREATE INDEX "product_images_tenant_id_idx" ON "public"."product_images" USING "btree" ("tenant_id");



CREATE INDEX "product_search_index_arama_ek_pgroonga" ON "public"."product_search_index" USING "pgroonga" ("arama_ek") WITH ("tokenizer"='TokenBigramSplitSymbolAlphaDigit', "normalizer"='NormalizerAuto');



CREATE INDEX "product_search_index_arama_kelime_pgroonga" ON "public"."product_search_index" USING "pgroonga" ("arama_kelime");



CREATE INDEX "product_search_index_body_trgm" ON "public"."product_search_index" USING "gin" ("search_body" "extensions"."gin_trgm_ops");



CREATE INDEX "product_search_index_document_gin" ON "public"."product_search_index" USING "gin" ("search_document");



CREATE INDEX "product_search_index_tenant_idx" ON "public"."product_search_index" USING "btree" ("tenant_id");



CREATE INDEX "products_family_id_idx" ON "public"."products" USING "btree" ("family_id");



CREATE INDEX "products_technical_specs_gin" ON "public"."products" USING "gin" ("technical_specs" "jsonb_path_ops");



CREATE INDEX "products_tenant_id_idx" ON "public"."products" USING "btree" ("tenant_id");



CREATE INDEX "proje_durum_idx" ON "public"."proje" USING "btree" ("tenant_id", "durum");



CREATE INDEX "proje_sorumlu_idx" ON "public"."proje" USING "btree" ("sorumlu_id") WHERE ("sorumlu_id" IS NOT NULL);



CREATE INDEX "proje_yer_yer_idx" ON "public"."proje_yer" USING "btree" ("tenant_id", "yer_id");



CREATE INDEX "purchase_order_items_po_idx" ON "public"."purchase_order_items" USING "btree" ("po_id");



CREATE INDEX "purchase_order_items_product_idx" ON "public"."purchase_order_items" USING "btree" ("product_id");



CREATE INDEX "purchase_orders_supplier_idx" ON "public"."purchase_orders" USING "btree" ("supplier_id");



CREATE INDEX "purchase_orders_tenant_status_idx" ON "public"."purchase_orders" USING "btree" ("tenant_id", "status");



CREATE INDEX "rate_limits_bucket_idx" ON "public"."rate_limits" USING "btree" ("bucket");



CREATE INDEX "refund_attempts_created_idx" ON "public"."refund_attempts" USING "btree" ("created_at");



CREATE INDEX "refund_attempts_order_idx" ON "public"."refund_attempts" USING "btree" ("order_id");



CREATE INDEX "refund_attempts_state_idx" ON "public"."refund_attempts" USING "btree" ("state") WHERE ("state" = 'in_flight'::"text");



CREATE INDEX "returns_webhook_events_received_at_idx" ON "public"."returns_webhook_events" USING "btree" ("received_at" DESC);



CREATE INDEX "returns_webhook_events_return_id_idx" ON "public"."returns_webhook_events" USING "btree" ("return_id");



CREATE INDEX "satis_talep_imha_gunlugu_kiraci_zaman_idx" ON "public"."satis_talep_imha_gunlugu" USING "btree" ("tenant_id", "kosum_zamani" DESC);



CREATE INDEX "satis_talep_kiraci_zaman_idx" ON "public"."satis_talep" USING "btree" ("tenant_id", "created_at" DESC);



CREATE INDEX "satis_talep_kullanici_zaman_idx" ON "public"."satis_talep" USING "btree" ("kullanici_id", "created_at" DESC) WHERE ("kullanici_id" IS NOT NULL);



CREATE INDEX "satis_talep_saklama_bitis_idx" ON "public"."satis_talep" USING "btree" ("saklama_bitis");



CREATE INDEX "satis_talep_silme_gunlugu_kiraci_zaman_idx" ON "public"."satis_talep_silme_gunlugu" USING "btree" ("tenant_id", "zaman" DESC);



CREATE UNIQUE INDEX "search_reindex_queue_tekil" ON "public"."search_reindex_queue" USING "btree" ("kapsam", "ref_id");



CREATE INDEX "shipping_email_events_created_at_idx" ON "public"."shipping_email_events" USING "btree" ("created_at" DESC);



CREATE INDEX "shipping_idempotency_created_at_idx" ON "public"."shipping_idempotency" USING "btree" ("created_at");



CREATE UNIQUE INDEX "uq_order_email_events_sent_once" ON "public"."order_email_events" USING "btree" ("order_id", "kind") WHERE ("status" = 'sent'::"text");



CREATE UNIQUE INDEX "uq_products_slug_lower" ON "public"."products" USING "btree" ("lower"("slug"));



CREATE UNIQUE INDEX "uq_teklif_kabul_belirteci_aktif" ON "public"."teklif_kabul_belirteci" USING "btree" ("quote_id", "revision_no") WHERE ("iptal_at" IS NULL);



CREATE UNIQUE INDEX "uq_teklif_kabul_belirteci_ozet" ON "public"."teklif_kabul_belirteci" USING "btree" ("belirtec_ozeti");



CREATE UNIQUE INDEX "uq_teklif_kabul_kaniti_karar" ON "public"."teklif_kabul_kaniti" USING "btree" ("quote_id", "revision_no") WHERE ("eylem" = ANY (ARRAY['kabul'::"text", 'ret'::"text"]));



CREATE UNIQUE INDEX "uq_venthub_quotes_converted_order" ON "public"."venthub_quotes" USING "btree" ("converted_order_id") WHERE ("converted_order_id" IS NOT NULL);



CREATE UNIQUE INDEX "uq_venthub_quotes_tenant_quote_no" ON "public"."venthub_quotes" USING "btree" ("tenant_id", "quote_no") WHERE ("quote_no" IS NOT NULL);



CREATE INDEX "url_takma_adlari_hedef_idx" ON "public"."url_takma_adlari" USING "btree" ("tenant_id", "tur", "hedef_id");



CREATE UNIQUE INDEX "user_addresses_one_default_billing" ON "public"."user_addresses" USING "btree" ("user_id") WHERE "is_default_billing";



CREATE UNIQUE INDEX "user_addresses_one_default_shipping" ON "public"."user_addresses" USING "btree" ("user_id") WHERE "is_default_shipping";



CREATE INDEX "uygulama_alani_kume_idx" ON "public"."uygulama_alani" USING "btree" ("tenant_id", "kume_id");



CREATE INDEX "uygulama_bolum_kalemi_aile_idx" ON "public"."uygulama_bolum_kalemi" USING "btree" ("tenant_id", "aile_id");



CREATE INDEX "uygulama_bolum_kalemi_bolum_idx" ON "public"."uygulama_bolum_kalemi" USING "btree" ("tenant_id", "bolum_id", "sira");



CREATE INDEX "uygulama_bolumu_alan_idx" ON "public"."uygulama_bolumu" USING "btree" ("tenant_id", "alan_id", "sira");



CREATE INDEX "uygulama_mahal_parca_bolum_idx" ON "public"."uygulama_mahal_parca" USING "btree" ("tenant_id", "bolum_id");



CREATE INDEX "uygulama_mahal_parca_mahal_idx" ON "public"."uygulama_mahal_parca" USING "btree" ("tenant_id", "mahal_id", "sira");



CREATE INDEX "venthub_order_items_katalog_model_idx" ON "public"."venthub_order_items" USING "btree" ("tenant_id", "katalog_model_id") WHERE ("katalog_model_id" IS NOT NULL);



CREATE UNIQUE INDEX "venthub_orders_misafir_sepet_id_uq" ON "public"."venthub_orders" USING "btree" ("misafir_sepet_id");



CREATE INDEX "webhook_olaylari_alindi_idx" ON "public"."webhook_olaylari" USING "btree" ("alindi");



CREATE INDEX "yer_ust_idx" ON "public"."yer" USING "btree" ("tenant_id", "ust_id") WHERE ("ust_id" IS NOT NULL);



CREATE OR REPLACE TRIGGER "admin_audit_log_cagiran_kapisi_tg" BEFORE INSERT OR UPDATE ON "public"."admin_audit_log" FOR EACH ROW EXECUTE FUNCTION "public"."admin_audit_log_cagiran_kapisi"();



CREATE OR REPLACE TRIGGER "arama_aile_kuyrukla" AFTER UPDATE OF "name", "name_i18n" ON "public"."product_families" FOR EACH ROW WHEN ((("old"."name" IS DISTINCT FROM "new"."name") OR ("old"."name_i18n" IS DISTINCT FROM "new"."name_i18n"))) EXECUTE FUNCTION "public"."tg_arama_aile_kuyrukla"();



CREATE OR REPLACE TRIGGER "arama_kategori_kuyrukla" AFTER UPDATE OF "name" ON "public"."categories" FOR EACH ROW WHEN (("old"."name" IS DISTINCT FROM "new"."name")) EXECUTE FUNCTION "public"."tg_arama_kategori_kuyrukla"();



CREATE OR REPLACE TRIGGER "arama_metin_doldur" BEFORE INSERT OR UPDATE OF "search_body" ON "public"."product_search_index" FOR EACH ROW EXECUTE FUNCTION "public"."tg_arama_metin_doldur"();



CREATE OR REPLACE TRIGGER "arama_urun_tazele" AFTER INSERT OR UPDATE OF "name", "name_i18n", "model_code", "sku", "brand", "description_i18n", "technical_specs", "family_id", "category_id", "subcategory_id", "status", "deleted_at", "tenant_id" ON "public"."products" FOR EACH ROW EXECUTE FUNCTION "public"."tg_arama_urun_tazele"();



CREATE OR REPLACE TRIGGER "brands_set_updated_at" BEFORE UPDATE ON "public"."brands" FOR EACH ROW EXECUTE FUNCTION "public"."tg_set_updated_at"();



CREATE OR REPLACE TRIGGER "cari_adres_updated_at_tg" BEFORE UPDATE ON "public"."cari_adres" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "cari_agac_tg" BEFORE INSERT OR UPDATE OF "ana_cari_id" ON "public"."cari" FOR EACH ROW EXECUTE FUNCTION "public"."erp_agac_dongu_kapisi"();



CREATE OR REPLACE TRIGGER "cari_banka_updated_at_tg" BEFORE UPDATE ON "public"."cari_banka" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "cari_finans_tohumu_tg" AFTER INSERT ON "public"."cari" FOR EACH ROW EXECUTE FUNCTION "public"."erp_cari_finans_tohumu"();



CREATE OR REPLACE TRIGGER "cari_finans_updated_at_tg" BEFORE UPDATE ON "public"."cari_finans" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "cari_kod_tg" BEFORE INSERT OR UPDATE OF "kod" ON "public"."cari" FOR EACH ROW EXECUTE FUNCTION "public"."erp_kod_tetigi"('cari');



CREATE OR REPLACE TRIGGER "cari_kullanici_kiraci_tg" BEFORE INSERT OR UPDATE OF "tenant_id", "sorumlu_id", "kullanici_id" ON "public"."cari" FOR EACH ROW EXECUTE FUNCTION "public"."erp_kullanici_kiraci_kapisi"();



CREATE OR REPLACE TRIGGER "cari_teminat_updated_at_tg" BEFORE UPDATE ON "public"."cari_teminat" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "cari_updated_at_tg" BEFORE UPDATE ON "public"."cari" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "cari_yetkili_updated_at_tg" BEFORE UPDATE ON "public"."cari_yetkili" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "cart_items_updated_at" BEFORE UPDATE ON "public"."cart_items" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "categories_set_level" BEFORE INSERT OR UPDATE OF "parent_id" ON "public"."categories" FOR EACH ROW EXECUTE FUNCTION "public"."tg_categories_set_level"();



CREATE OR REPLACE TRIGGER "denetim_izi_brands" AFTER INSERT OR DELETE OR UPDATE ON "public"."brands" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"();



CREATE OR REPLACE TRIGGER "denetim_izi_cari" AFTER INSERT OR DELETE OR UPDATE ON "public"."cari" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_maskeli_yaz"('maske:vergi_no=son4');



CREATE OR REPLACE TRIGGER "denetim_izi_cari_adres" AFTER INSERT OR DELETE OR UPDATE ON "public"."cari_adres" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"();



CREATE OR REPLACE TRIGGER "denetim_izi_cari_banka" AFTER INSERT OR DELETE OR UPDATE ON "public"."cari_banka" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_maskeli_yaz"('acik:id', 'acik:tenant_id', 'acik:cari_id', 'acik:created_at', 'acik:updated_at', 'maske:iban=ilk4_son4');



CREATE OR REPLACE TRIGGER "denetim_izi_cari_finans" AFTER INSERT OR DELETE OR UPDATE ON "public"."cari_finans" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_maskeli_yaz"('acik:id', 'acik:tenant_id', 'acik:cari_id', 'acik:created_at', 'acik:updated_at');



CREATE OR REPLACE TRIGGER "denetim_izi_cari_teminat" AFTER INSERT OR DELETE OR UPDATE ON "public"."cari_teminat" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_maskeli_yaz"('acik:id', 'acik:tenant_id', 'acik:cari_id', 'acik:created_at', 'acik:updated_at');



CREATE OR REPLACE TRIGGER "denetim_izi_cari_yetkili" AFTER INSERT OR DELETE OR UPDATE ON "public"."cari_yetkili" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"();



CREATE OR REPLACE TRIGGER "denetim_izi_categories" AFTER INSERT OR DELETE OR UPDATE ON "public"."categories" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"();



CREATE OR REPLACE TRIGGER "denetim_izi_currency_rates_ins" AFTER INSERT ON "public"."currency_rates" FOR EACH ROW WHEN (("new"."source" IS DISTINCT FROM 'tcmb'::"text")) EXECUTE FUNCTION "public"."denetim_izi_yaz"('yontem:iste');



CREATE OR REPLACE TRIGGER "denetim_izi_currency_rates_upd" AFTER DELETE OR UPDATE ON "public"."currency_rates" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"('yontem:iste');



CREATE OR REPLACE TRIGGER "denetim_izi_firma_ayar" AFTER INSERT OR DELETE OR UPDATE ON "public"."firma_ayar" FOR EACH ROW EXECUTE FUNCTION "public"."firma_ayar_denetim_yaz"();



CREATE OR REPLACE TRIGGER "denetim_izi_icerik_yasal" AFTER INSERT OR DELETE OR UPDATE ON "public"."icerik_yasal" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"();



CREATE OR REPLACE TRIGGER "denetim_izi_icerik_yazi" AFTER INSERT OR DELETE OR UPDATE ON "public"."icerik_yazi" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"();



CREATE OR REPLACE TRIGGER "denetim_izi_icerik_yazi_aile" AFTER INSERT OR DELETE OR UPDATE ON "public"."icerik_yazi_aile" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"();



CREATE OR REPLACE TRIGGER "denetim_izi_katalog_aile" AFTER INSERT OR DELETE OR UPDATE ON "public"."katalog_aile" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"();



CREATE OR REPLACE TRIGGER "denetim_izi_katalog_aile_uygulama" AFTER INSERT OR DELETE OR UPDATE ON "public"."katalog_aile_uygulama" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"();



CREATE OR REPLACE TRIGGER "denetim_izi_katalog_fiyat_listesi" AFTER INSERT OR DELETE OR UPDATE ON "public"."katalog_fiyat_listesi" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"();



CREATE OR REPLACE TRIGGER "denetim_izi_katalog_kategori" AFTER INSERT OR DELETE OR UPDATE ON "public"."katalog_kategori" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"();



CREATE OR REPLACE TRIGGER "denetim_izi_katalog_kategori_aile_baglanti" AFTER INSERT OR DELETE OR UPDATE ON "public"."katalog_kategori_aile_baglanti" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"();



CREATE OR REPLACE TRIGGER "denetim_izi_katalog_kategori_baglanti" AFTER INSERT OR DELETE OR UPDATE ON "public"."katalog_kategori_baglanti" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"();



CREATE OR REPLACE TRIGGER "denetim_izi_katalog_kategori_sss" AFTER INSERT OR DELETE OR UPDATE ON "public"."katalog_kategori_sss" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"();



CREATE OR REPLACE TRIGGER "denetim_izi_katalog_marka" AFTER INSERT OR DELETE OR UPDATE ON "public"."katalog_marka" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"();



CREATE OR REPLACE TRIGGER "denetim_izi_katalog_model" AFTER INSERT OR DELETE OR UPDATE ON "public"."katalog_model" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"();



CREATE OR REPLACE TRIGGER "denetim_izi_katalog_model_fiyat" AFTER INSERT OR DELETE OR UPDATE ON "public"."katalog_model_fiyat" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"();



CREATE OR REPLACE TRIGGER "denetim_izi_katalog_model_gorsel" AFTER INSERT OR DELETE OR UPDATE ON "public"."katalog_model_gorsel" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"();



CREATE OR REPLACE TRIGGER "denetim_izi_katalog_model_kademe" AFTER INSERT OR DELETE OR UPDATE ON "public"."katalog_model_kademe" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"();



CREATE OR REPLACE TRIGGER "denetim_izi_katalog_model_stok" AFTER INSERT OR DELETE OR UPDATE ON "public"."katalog_model_stok" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"('atla:stok_adedi');



CREATE OR REPLACE TRIGGER "denetim_izi_katalog_ozellik" AFTER INSERT OR DELETE OR UPDATE ON "public"."katalog_ozellik" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"();



CREATE OR REPLACE TRIGGER "denetim_izi_katalog_ozellik_deger" AFTER INSERT OR DELETE OR UPDATE ON "public"."katalog_ozellik_deger" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"();



CREATE OR REPLACE TRIGGER "denetim_izi_katalog_ozellik_grup" AFTER INSERT OR DELETE OR UPDATE ON "public"."katalog_ozellik_grup" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"();



CREATE OR REPLACE TRIGGER "denetim_izi_katalog_ust_aile" AFTER INSERT OR DELETE OR UPDATE ON "public"."katalog_ust_aile" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"();



CREATE OR REPLACE TRIGGER "denetim_izi_maliyet_ozet" AFTER UPDATE ON "public"."products" REFERENCING OLD TABLE AS "eski_t" NEW TABLE AS "yeni_t" FOR EACH STATEMENT EXECUTE FUNCTION "public"."denetim_izi_maliyet_ozet"();



CREATE OR REPLACE TRIGGER "denetim_izi_ozet_del" AFTER DELETE ON "public"."product_prices" REFERENCING OLD TABLE AS "eski_t" FOR EACH STATEMENT EXECUTE FUNCTION "public"."denetim_izi_fiyat_ozet"();



CREATE OR REPLACE TRIGGER "denetim_izi_ozet_ins" AFTER INSERT ON "public"."product_prices" REFERENCING NEW TABLE AS "yeni_t" FOR EACH STATEMENT EXECUTE FUNCTION "public"."denetim_izi_fiyat_ozet"();



CREATE OR REPLACE TRIGGER "denetim_izi_ozet_upd" AFTER UPDATE ON "public"."product_prices" REFERENCING OLD TABLE AS "eski_t" NEW TABLE AS "yeni_t" FOR EACH STATEMENT EXECUTE FUNCTION "public"."denetim_izi_fiyat_ozet"();



CREATE OR REPLACE TRIGGER "denetim_izi_price_lists" AFTER INSERT OR DELETE OR UPDATE ON "public"."price_lists" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"('yontem:iste');



CREATE OR REPLACE TRIGGER "denetim_izi_pricing_policy" AFTER INSERT OR DELETE OR UPDATE ON "public"."pricing_policy" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"('yontem:iste');



CREATE OR REPLACE TRIGGER "denetim_izi_pricing_rule" AFTER INSERT OR DELETE OR UPDATE ON "public"."pricing_rule" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"('yontem:iste');



CREATE OR REPLACE TRIGGER "denetim_izi_product_families" AFTER INSERT OR DELETE OR UPDATE ON "public"."product_families" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"();



CREATE OR REPLACE TRIGGER "denetim_izi_product_images" AFTER INSERT OR DELETE OR UPDATE ON "public"."product_images" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"();



CREATE OR REPLACE TRIGGER "denetim_izi_product_prices_del" AFTER DELETE ON "public"."product_prices" FOR EACH ROW WHEN (("old"."is_derived" IS NOT TRUE)) EXECUTE FUNCTION "public"."denetim_izi_yaz"('yontem:iste', 'atla:computed_at');



CREATE OR REPLACE TRIGGER "denetim_izi_product_prices_ins" AFTER INSERT ON "public"."product_prices" FOR EACH ROW WHEN (("new"."is_derived" IS NOT TRUE)) EXECUTE FUNCTION "public"."denetim_izi_yaz"('yontem:iste', 'atla:computed_at');



CREATE OR REPLACE TRIGGER "denetim_izi_product_prices_upd" AFTER UPDATE ON "public"."product_prices" FOR EACH ROW WHEN ((("old"."is_derived" IS NOT TRUE) OR ("new"."is_derived" IS NOT TRUE))) EXECUTE FUNCTION "public"."denetim_izi_yaz"('yontem:iste', 'atla:computed_at');



CREATE OR REPLACE TRIGGER "denetim_izi_products" AFTER INSERT OR DELETE ON "public"."products" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"();



CREATE OR REPLACE TRIGGER "denetim_izi_products_upd" AFTER UPDATE OF "name", "name_i18n", "brand", "price", "sku", "category_id", "subcategory_id", "status", "is_featured", "technical_specs", "purchase_price", "purchase_currency", "slug", "model_code", "family_id", "barcode", "tax_rate", "is_taxable", "weight_kg", "width_mm", "height_mm", "depth_mm", "description_i18n", "deleted_at", "warehouse_location", "supplier_name", "tenant_id" ON "public"."products" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"();



CREATE OR REPLACE TRIGGER "denetim_izi_proje" AFTER INSERT OR DELETE OR UPDATE ON "public"."proje" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"();



CREATE OR REPLACE TRIGGER "denetim_izi_proje_yer" AFTER INSERT OR DELETE OR UPDATE ON "public"."proje_yer" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"();



CREATE OR REPLACE TRIGGER "denetim_izi_site_settings" AFTER INSERT OR DELETE OR UPDATE ON "public"."site_settings" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"();



CREATE OR REPLACE TRIGGER "denetim_izi_uygulama_alani" AFTER INSERT OR DELETE OR UPDATE ON "public"."uygulama_alani" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"();



CREATE OR REPLACE TRIGGER "denetim_izi_uygulama_bolum_kalemi" AFTER INSERT OR DELETE OR UPDATE ON "public"."uygulama_bolum_kalemi" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"();



CREATE OR REPLACE TRIGGER "denetim_izi_uygulama_bolumu" AFTER INSERT OR DELETE OR UPDATE ON "public"."uygulama_bolumu" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"();



CREATE OR REPLACE TRIGGER "denetim_izi_uygulama_kumesi" AFTER INSERT OR DELETE OR UPDATE ON "public"."uygulama_kumesi" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"();



CREATE OR REPLACE TRIGGER "denetim_izi_uygulama_mahal" AFTER INSERT OR DELETE OR UPDATE ON "public"."uygulama_mahal" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"();



CREATE OR REPLACE TRIGGER "denetim_izi_uygulama_mahal_parca" AFTER INSERT OR DELETE OR UPDATE ON "public"."uygulama_mahal_parca" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"();



CREATE OR REPLACE TRIGGER "denetim_izi_vitrin_ayari" AFTER INSERT OR DELETE OR UPDATE ON "public"."vitrin_ayari" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"();



CREATE OR REPLACE TRIGGER "denetim_izi_yer" AFTER INSERT OR DELETE OR UPDATE ON "public"."yer" FOR EACH ROW EXECUTE FUNCTION "public"."denetim_izi_yaz"();



CREATE OR REPLACE TRIGGER "erp_sayac_updated_at_tg" BEFORE UPDATE ON "public"."erp_sayac" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "firma_ayar_updated_at_tg" BEFORE UPDATE ON "public"."firma_ayar" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "iade_istemci_kayit_bekcisi" BEFORE INSERT OR UPDATE ON "public"."venthub_returns" FOR EACH ROW EXECUTE FUNCTION "public"."iade_istemci_kayit_bekcisi"();



CREATE OR REPLACE TRIGGER "icerik_yasal_silme_engeli_tg" BEFORE DELETE ON "public"."icerik_yasal" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_silme_engeli"();



CREATE OR REPLACE TRIGGER "icerik_yasal_updated_at_tg" BEFORE UPDATE ON "public"."icerik_yasal" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "icerik_yazi_aile_silme_engeli_tg" BEFORE DELETE ON "public"."icerik_yazi_aile" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_silme_engeli"();



CREATE OR REPLACE TRIGGER "icerik_yazi_aile_updated_at_tg" BEFORE UPDATE ON "public"."icerik_yazi_aile" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "icerik_yazi_silme_engeli_tg" BEFORE DELETE ON "public"."icerik_yazi" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_silme_engeli"();



CREATE OR REPLACE TRIGGER "icerik_yazi_updated_at_tg" BEFORE UPDATE ON "public"."icerik_yazi" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "katalog_aile_silme_engeli_tg" BEFORE DELETE ON "public"."katalog_aile" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_silme_engeli"();



CREATE OR REPLACE TRIGGER "katalog_aile_updated_at_tg" BEFORE UPDATE ON "public"."katalog_aile" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "katalog_aile_uygulama_silme_engeli_tg" BEFORE DELETE ON "public"."katalog_aile_uygulama" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_silme_engeli"();



CREATE OR REPLACE TRIGGER "katalog_aile_uygulama_updated_at_tg" BEFORE UPDATE ON "public"."katalog_aile_uygulama" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "katalog_fiyat_listesi_silme_engeli_tg" BEFORE DELETE ON "public"."katalog_fiyat_listesi" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_silme_engeli"();



CREATE OR REPLACE TRIGGER "katalog_fiyat_listesi_updated_at_tg" BEFORE UPDATE ON "public"."katalog_fiyat_listesi" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "katalog_kategori_aile_baglanti_silme_engeli_tg" BEFORE DELETE ON "public"."katalog_kategori_aile_baglanti" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_silme_engeli"();



CREATE OR REPLACE TRIGGER "katalog_kategori_aile_baglanti_updated_at_tg" BEFORE UPDATE ON "public"."katalog_kategori_aile_baglanti" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "katalog_kategori_baglanti_silme_engeli_tg" BEFORE DELETE ON "public"."katalog_kategori_baglanti" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_silme_engeli"();



CREATE OR REPLACE TRIGGER "katalog_kategori_baglanti_updated_at_tg" BEFORE UPDATE ON "public"."katalog_kategori_baglanti" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "katalog_kategori_silme_engeli_tg" BEFORE DELETE ON "public"."katalog_kategori" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_silme_engeli"();



CREATE OR REPLACE TRIGGER "katalog_kategori_sss_silme_engeli_tg" BEFORE DELETE ON "public"."katalog_kategori_sss" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_silme_engeli"();



CREATE OR REPLACE TRIGGER "katalog_kategori_sss_updated_at_tg" BEFORE UPDATE ON "public"."katalog_kategori_sss" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "katalog_kategori_updated_at_tg" BEFORE UPDATE ON "public"."katalog_kategori" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "katalog_marka_silme_engeli_tg" BEFORE DELETE ON "public"."katalog_marka" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_silme_engeli"();



CREATE OR REPLACE TRIGGER "katalog_marka_updated_at_tg" BEFORE UPDATE ON "public"."katalog_marka" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "katalog_model_fiyat_silme_engeli_tg" BEFORE DELETE ON "public"."katalog_model_fiyat" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_silme_engeli"();



CREATE OR REPLACE TRIGGER "katalog_model_fiyat_updated_at_tg" BEFORE UPDATE ON "public"."katalog_model_fiyat" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "katalog_model_gorsel_silme_engeli_tg" BEFORE DELETE ON "public"."katalog_model_gorsel" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_silme_engeli"();



CREATE OR REPLACE TRIGGER "katalog_model_gorsel_updated_at_tg" BEFORE UPDATE ON "public"."katalog_model_gorsel" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "katalog_model_kademe_silme_engeli_tg" BEFORE DELETE ON "public"."katalog_model_kademe" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_silme_engeli"();



CREATE OR REPLACE TRIGGER "katalog_model_kademe_updated_at_tg" BEFORE UPDATE ON "public"."katalog_model_kademe" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "katalog_model_silme_engeli_tg" BEFORE DELETE ON "public"."katalog_model" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_silme_engeli"();



CREATE OR REPLACE TRIGGER "katalog_model_stok_silme_engeli_tg" BEFORE DELETE ON "public"."katalog_model_stok" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_silme_engeli"();



CREATE OR REPLACE TRIGGER "katalog_model_stok_updated_at_tg" BEFORE UPDATE ON "public"."katalog_model_stok" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "katalog_model_updated_at_tg" BEFORE UPDATE ON "public"."katalog_model" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "katalog_ozellik_deger_silme_engeli_tg" BEFORE DELETE ON "public"."katalog_ozellik_deger" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_silme_engeli"();



CREATE OR REPLACE TRIGGER "katalog_ozellik_deger_updated_at_tg" BEFORE UPDATE ON "public"."katalog_ozellik_deger" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "katalog_ozellik_grup_silme_engeli_tg" BEFORE DELETE ON "public"."katalog_ozellik_grup" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_silme_engeli"();



CREATE OR REPLACE TRIGGER "katalog_ozellik_grup_updated_at_tg" BEFORE UPDATE ON "public"."katalog_ozellik_grup" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "katalog_ozellik_silme_engeli_tg" BEFORE DELETE ON "public"."katalog_ozellik" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_silme_engeli"();



CREATE OR REPLACE TRIGGER "katalog_ozellik_updated_at_tg" BEFORE UPDATE ON "public"."katalog_ozellik" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_ayar_sil_tg" AFTER DELETE ON "public"."site_settings" FOR EACH ROW WHEN (("old"."key" = 'satis_kipi'::"text")) EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_ekle_tg" AFTER INSERT ON "public"."icerik_yasal" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_ekle_tg" AFTER INSERT ON "public"."icerik_yazi" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_ekle_tg" AFTER INSERT ON "public"."icerik_yazi_aile" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_ekle_tg" AFTER INSERT ON "public"."katalog_aile" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_ekle_tg" AFTER INSERT ON "public"."katalog_aile_uygulama" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_ekle_tg" AFTER INSERT ON "public"."katalog_kategori" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_ekle_tg" AFTER INSERT ON "public"."katalog_kategori_aile_baglanti" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_ekle_tg" AFTER INSERT ON "public"."katalog_kategori_baglanti" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_ekle_tg" AFTER INSERT ON "public"."katalog_kategori_sss" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_ekle_tg" AFTER INSERT ON "public"."katalog_marka" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_ekle_tg" AFTER INSERT ON "public"."katalog_model" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_ekle_tg" AFTER INSERT ON "public"."katalog_model_gorsel" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_ekle_tg" AFTER INSERT ON "public"."katalog_model_kademe" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_ekle_tg" AFTER INSERT ON "public"."katalog_ozellik" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_ekle_tg" AFTER INSERT ON "public"."katalog_ozellik_deger" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_ekle_tg" AFTER INSERT ON "public"."katalog_ozellik_grup" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_ekle_tg" AFTER INSERT ON "public"."katalog_ust_aile" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_ekle_tg" AFTER INSERT ON "public"."site_settings" FOR EACH ROW WHEN (("new"."key" = 'satis_kipi'::"text")) EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_ekle_tg" AFTER INSERT ON "public"."uygulama_alani" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_ekle_tg" AFTER INSERT ON "public"."uygulama_bolum_kalemi" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_ekle_tg" AFTER INSERT ON "public"."uygulama_bolumu" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_ekle_tg" AFTER INSERT ON "public"."uygulama_kumesi" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_ekle_tg" AFTER INSERT ON "public"."uygulama_mahal" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_ekle_tg" AFTER INSERT ON "public"."uygulama_mahal_parca" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_ekle_tg" AFTER INSERT ON "public"."vitrin_ayari" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_guncelle_tg" AFTER UPDATE ON "public"."icerik_yasal" FOR EACH ROW WHEN ((("to_jsonb"("new".*) - 'updated_at'::"text") IS DISTINCT FROM ("to_jsonb"("old".*) - 'updated_at'::"text"))) EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_guncelle_tg" AFTER UPDATE ON "public"."icerik_yazi" FOR EACH ROW WHEN ((("to_jsonb"("new".*) - 'updated_at'::"text") IS DISTINCT FROM ("to_jsonb"("old".*) - 'updated_at'::"text"))) EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_guncelle_tg" AFTER UPDATE ON "public"."icerik_yazi_aile" FOR EACH ROW WHEN ((("to_jsonb"("new".*) - 'updated_at'::"text") IS DISTINCT FROM ("to_jsonb"("old".*) - 'updated_at'::"text"))) EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_guncelle_tg" AFTER UPDATE ON "public"."katalog_aile" FOR EACH ROW WHEN ((("to_jsonb"("new".*) - 'updated_at'::"text") IS DISTINCT FROM ("to_jsonb"("old".*) - 'updated_at'::"text"))) EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_guncelle_tg" AFTER UPDATE ON "public"."katalog_aile_uygulama" FOR EACH ROW WHEN ((("to_jsonb"("new".*) - 'updated_at'::"text") IS DISTINCT FROM ("to_jsonb"("old".*) - 'updated_at'::"text"))) EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_guncelle_tg" AFTER UPDATE ON "public"."katalog_kategori" FOR EACH ROW WHEN ((("to_jsonb"("new".*) - 'updated_at'::"text") IS DISTINCT FROM ("to_jsonb"("old".*) - 'updated_at'::"text"))) EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_guncelle_tg" AFTER UPDATE ON "public"."katalog_kategori_aile_baglanti" FOR EACH ROW WHEN ((("to_jsonb"("new".*) - 'updated_at'::"text") IS DISTINCT FROM ("to_jsonb"("old".*) - 'updated_at'::"text"))) EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_guncelle_tg" AFTER UPDATE ON "public"."katalog_kategori_baglanti" FOR EACH ROW WHEN ((("to_jsonb"("new".*) - 'updated_at'::"text") IS DISTINCT FROM ("to_jsonb"("old".*) - 'updated_at'::"text"))) EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_guncelle_tg" AFTER UPDATE ON "public"."katalog_kategori_sss" FOR EACH ROW WHEN ((("to_jsonb"("new".*) - 'updated_at'::"text") IS DISTINCT FROM ("to_jsonb"("old".*) - 'updated_at'::"text"))) EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_guncelle_tg" AFTER UPDATE ON "public"."katalog_marka" FOR EACH ROW WHEN ((("to_jsonb"("new".*) - 'updated_at'::"text") IS DISTINCT FROM ("to_jsonb"("old".*) - 'updated_at'::"text"))) EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_guncelle_tg" AFTER UPDATE ON "public"."katalog_model" FOR EACH ROW WHEN ((("to_jsonb"("new".*) - 'updated_at'::"text") IS DISTINCT FROM ("to_jsonb"("old".*) - 'updated_at'::"text"))) EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_guncelle_tg" AFTER UPDATE ON "public"."katalog_model_gorsel" FOR EACH ROW WHEN ((("to_jsonb"("new".*) - 'updated_at'::"text") IS DISTINCT FROM ("to_jsonb"("old".*) - 'updated_at'::"text"))) EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_guncelle_tg" AFTER UPDATE ON "public"."katalog_model_kademe" FOR EACH ROW WHEN ((("to_jsonb"("new".*) - 'updated_at'::"text") IS DISTINCT FROM ("to_jsonb"("old".*) - 'updated_at'::"text"))) EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_guncelle_tg" AFTER UPDATE ON "public"."katalog_ozellik" FOR EACH ROW WHEN ((("to_jsonb"("new".*) - 'updated_at'::"text") IS DISTINCT FROM ("to_jsonb"("old".*) - 'updated_at'::"text"))) EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_guncelle_tg" AFTER UPDATE ON "public"."katalog_ozellik_deger" FOR EACH ROW WHEN ((("to_jsonb"("new".*) - 'updated_at'::"text") IS DISTINCT FROM ("to_jsonb"("old".*) - 'updated_at'::"text"))) EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_guncelle_tg" AFTER UPDATE ON "public"."katalog_ozellik_grup" FOR EACH ROW WHEN ((("to_jsonb"("new".*) - 'updated_at'::"text") IS DISTINCT FROM ("to_jsonb"("old".*) - 'updated_at'::"text"))) EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_guncelle_tg" AFTER UPDATE ON "public"."katalog_ust_aile" FOR EACH ROW WHEN ((("to_jsonb"("new".*) - 'updated_at'::"text") IS DISTINCT FROM ("to_jsonb"("old".*) - 'updated_at'::"text"))) EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_guncelle_tg" AFTER UPDATE ON "public"."site_settings" FOR EACH ROW WHEN (((("new"."key" = 'satis_kipi'::"text") OR ("old"."key" = 'satis_kipi'::"text")) AND (("old"."key" IS DISTINCT FROM "new"."key") OR ("old"."value" IS DISTINCT FROM "new"."value")))) EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_guncelle_tg" AFTER UPDATE ON "public"."uygulama_alani" FOR EACH ROW WHEN ((("to_jsonb"("new".*) - 'updated_at'::"text") IS DISTINCT FROM ("to_jsonb"("old".*) - 'updated_at'::"text"))) EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_guncelle_tg" AFTER UPDATE ON "public"."uygulama_bolum_kalemi" FOR EACH ROW WHEN ((("to_jsonb"("new".*) - 'updated_at'::"text") IS DISTINCT FROM ("to_jsonb"("old".*) - 'updated_at'::"text"))) EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_guncelle_tg" AFTER UPDATE ON "public"."uygulama_bolumu" FOR EACH ROW WHEN ((("to_jsonb"("new".*) - 'updated_at'::"text") IS DISTINCT FROM ("to_jsonb"("old".*) - 'updated_at'::"text"))) EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_guncelle_tg" AFTER UPDATE ON "public"."uygulama_kumesi" FOR EACH ROW WHEN ((("to_jsonb"("new".*) - 'updated_at'::"text") IS DISTINCT FROM ("to_jsonb"("old".*) - 'updated_at'::"text"))) EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_guncelle_tg" AFTER UPDATE ON "public"."uygulama_mahal" FOR EACH ROW WHEN ((("to_jsonb"("new".*) - 'updated_at'::"text") IS DISTINCT FROM ("to_jsonb"("old".*) - 'updated_at'::"text"))) EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_guncelle_tg" AFTER UPDATE ON "public"."uygulama_mahal_parca" FOR EACH ROW WHEN ((("to_jsonb"("new".*) - 'updated_at'::"text") IS DISTINCT FROM ("to_jsonb"("old".*) - 'updated_at'::"text"))) EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_guncelle_tg" AFTER UPDATE ON "public"."vitrin_ayari" FOR EACH ROW WHEN ((("to_jsonb"("new".*) - 'updated_at'::"text") IS DISTINCT FROM ("to_jsonb"("old".*) - 'updated_at'::"text"))) EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_tazeleme_kuyrugu_sil_tg" AFTER DELETE ON "public"."katalog_kategori_sss" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_tazeleme_kuyrukla"();



CREATE OR REPLACE TRIGGER "katalog_ust_aile_silme_engeli_tg" BEFORE DELETE ON "public"."katalog_ust_aile" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_silme_engeli"();



CREATE OR REPLACE TRIGGER "katalog_ust_aile_updated_at_tg" BEFORE UPDATE ON "public"."katalog_ust_aile" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "kullanici_rol_updated_at_tg" BEFORE UPDATE ON "public"."kullanici_rol" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "kullanici_tercih_updated_at_tg" BEFORE UPDATE ON "public"."kullanici_tercih" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "misafir_sepet_set_updated_at" BEFORE UPDATE ON "public"."misafir_sepet" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "on_brands_change" AFTER INSERT OR DELETE OR UPDATE ON "public"."brands" FOR EACH ROW EXECUTE FUNCTION "public"."handle_supabase_webhook"();



CREATE OR REPLACE TRIGGER "on_categories_change" AFTER INSERT OR DELETE OR UPDATE ON "public"."categories" FOR EACH ROW EXECUTE FUNCTION "public"."handle_supabase_webhook"();



CREATE OR REPLACE TRIGGER "on_inventory_movements_change" AFTER INSERT OR DELETE OR UPDATE ON "public"."inventory_movements" FOR EACH ROW EXECUTE FUNCTION "public"."handle_supabase_webhook"();



CREATE OR REPLACE TRIGGER "on_price_lists_change" AFTER INSERT OR DELETE OR UPDATE ON "public"."price_lists" FOR EACH ROW EXECUTE FUNCTION "public"."handle_supabase_webhook"();



CREATE OR REPLACE TRIGGER "on_product_families_change" AFTER INSERT OR DELETE OR UPDATE ON "public"."product_families" FOR EACH ROW EXECUTE FUNCTION "public"."handle_supabase_webhook"();



CREATE OR REPLACE TRIGGER "on_product_images_change" AFTER INSERT OR DELETE OR UPDATE ON "public"."product_images" FOR EACH ROW EXECUTE FUNCTION "public"."handle_supabase_webhook"();



CREATE OR REPLACE TRIGGER "on_product_prices_ins_del" AFTER INSERT OR DELETE ON "public"."product_prices" FOR EACH ROW EXECUTE FUNCTION "public"."handle_supabase_webhook"();



CREATE OR REPLACE TRIGGER "on_product_prices_upd" AFTER UPDATE ON "public"."product_prices" FOR EACH ROW WHEN ((("old"."net_price" IS DISTINCT FROM "new"."net_price") OR ("old"."gross_price" IS DISTINCT FROM "new"."gross_price") OR ("old"."is_active" IS DISTINCT FROM "new"."is_active") OR ("old"."currency" IS DISTINCT FROM "new"."currency"))) EXECUTE FUNCTION "public"."handle_supabase_webhook"();



CREATE OR REPLACE TRIGGER "on_products_change" AFTER INSERT OR DELETE OR UPDATE ON "public"."products" FOR EACH ROW EXECUTE FUNCTION "public"."handle_supabase_webhook"();



CREATE OR REPLACE TRIGGER "on_site_settings_satis_kipi_del" AFTER DELETE ON "public"."site_settings" FOR EACH ROW WHEN (("old"."key" = 'satis_kipi'::"text")) EXECUTE FUNCTION "public"."handle_supabase_webhook"();



CREATE OR REPLACE TRIGGER "on_site_settings_satis_kipi_ins" AFTER INSERT ON "public"."site_settings" FOR EACH ROW WHEN (("new"."key" = 'satis_kipi'::"text")) EXECUTE FUNCTION "public"."handle_supabase_webhook"();



CREATE OR REPLACE TRIGGER "on_site_settings_satis_kipi_upd" AFTER UPDATE ON "public"."site_settings" FOR EACH ROW WHEN ((("new"."key" = 'satis_kipi'::"text") OR ("old"."key" = 'satis_kipi'::"text"))) EXECUTE FUNCTION "public"."handle_supabase_webhook"();



CREATE OR REPLACE TRIGGER "order_items_istemci_yazma_bekcisi" BEFORE INSERT OR UPDATE ON "public"."venthub_order_items" FOR EACH ROW EXECUTE FUNCTION "public"."istemci_yazma_bekcisi"();



CREATE OR REPLACE TRIGGER "orders_istemci_yazma_bekcisi" BEFORE INSERT OR UPDATE ON "public"."venthub_orders" FOR EACH ROW EXECUTE FUNCTION "public"."istemci_yazma_bekcisi"();



CREATE OR REPLACE TRIGGER "organizations_updated_at" BEFORE UPDATE ON "public"."organizations" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "price_lists_updated_at" BEFORE UPDATE ON "public"."price_lists" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "product_families_set_updated_at" BEFORE UPDATE ON "public"."product_families" FOR EACH ROW EXECUTE FUNCTION "public"."tg_set_updated_at"();



CREATE OR REPLACE TRIGGER "product_families_single_level" BEFORE INSERT OR UPDATE OF "parent_family_id" ON "public"."product_families" FOR EACH ROW EXECUTE FUNCTION "public"."product_families_single_level_guard"();



CREATE OR REPLACE TRIGGER "product_prices_updated_at" BEFORE UPDATE ON "public"."product_prices" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "products_set_updated_at" BEFORE UPDATE ON "public"."products" FOR EACH ROW EXECUTE FUNCTION "public"."tg_set_updated_at"();



CREATE OR REPLACE TRIGGER "proje_durum_tg" BEFORE UPDATE ON "public"."proje" FOR EACH ROW EXECUTE FUNCTION "public"."erp_proje_durum_tetigi"();



CREATE OR REPLACE TRIGGER "proje_kod_tg" BEFORE INSERT OR UPDATE OF "kod" ON "public"."proje" FOR EACH ROW EXECUTE FUNCTION "public"."erp_kod_tetigi"('proje');



CREATE OR REPLACE TRIGGER "proje_kullanici_kiraci_tg" BEFORE INSERT OR UPDATE OF "tenant_id", "sorumlu_id" ON "public"."proje" FOR EACH ROW EXECUTE FUNCTION "public"."erp_kullanici_kiraci_kapisi"();



CREATE OR REPLACE TRIGGER "proje_updated_at_tg" BEFORE UPDATE ON "public"."proje" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "proje_yer_updated_at_tg" BEFORE UPDATE ON "public"."proje_yer" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "role_permissions_updated_at_tg" BEFORE UPDATE ON "public"."role_permissions" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "set_order_number_trigger" BEFORE INSERT ON "public"."venthub_orders" FOR EACH ROW EXECUTE FUNCTION "public"."set_order_number"();



CREATE OR REPLACE TRIGGER "shopping_carts_updated_at" BEFORE UPDATE ON "public"."shopping_carts" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "tenant_modules_updated_at_tg" BEFORE UPDATE ON "public"."tenant_modules" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "tenant_roles_updated_at_tg" BEFORE UPDATE ON "public"."tenant_roles" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "tr_cart_items_set_updated_at" BEFORE UPDATE ON "public"."cart_items" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_enforce_quote_status_transition" BEFORE INSERT OR UPDATE ON "public"."venthub_quotes" FOR EACH ROW EXECUTE FUNCTION "public"."enforce_quote_status_transition"();



CREATE OR REPLACE TRIGGER "trg_enforce_role_change" BEFORE INSERT OR UPDATE ON "public"."user_profiles" FOR EACH ROW EXECUTE FUNCTION "public"."enforce_role_change"();



CREATE OR REPLACE TRIGGER "trg_invoice_requires_paid_order" BEFORE INSERT ON "public"."order_invoices" FOR EACH ROW EXECUTE FUNCTION "public"."enforce_invoice_only_for_paid_order"();



CREATE OR REPLACE TRIGGER "trg_normalize_product_threshold_overrides" AFTER INSERT OR UPDATE ON "public"."inventory_settings" FOR EACH ROW EXECUTE FUNCTION "public"."normalize_product_threshold_overrides"();



CREATE OR REPLACE TRIGGER "trg_notify_order_paid" AFTER UPDATE ON "public"."venthub_orders" FOR EACH ROW WHEN ((("old"."paid_at" IS NULL) AND ("new"."paid_at" IS NOT NULL))) EXECUTE FUNCTION "public"."notify_order_paid"();



CREATE OR REPLACE TRIGGER "trg_notify_quote_published" AFTER UPDATE ON "public"."venthub_quotes" FOR EACH ROW WHEN ((("old"."status" = 'draft'::"text") AND ("new"."status" = 'quoted'::"text"))) EXECUTE FUNCTION "public"."notify_quote_published"();



CREATE OR REPLACE TRIGGER "trg_notify_quote_request_created" AFTER INSERT ON "public"."venthub_quotes" FOR EACH ROW EXECUTE FUNCTION "public"."notify_quote_request_created"();



CREATE OR REPLACE TRIGGER "trg_orders_monoton_durum" BEFORE UPDATE OF "status", "payment_status" ON "public"."venthub_orders" FOR EACH ROW WHEN ((("old"."status" IS DISTINCT FROM "new"."status") OR ("old"."payment_status" IS DISTINCT FROM "new"."payment_status"))) EXECUTE FUNCTION "public"."venthub_orders_monoton_durum"();



CREATE OR REPLACE TRIGGER "trg_product_costs_senkron_ins" AFTER INSERT ON "public"."products" FOR EACH ROW EXECUTE FUNCTION "public"."product_costs_senkron"();



CREATE OR REPLACE TRIGGER "trg_product_costs_senkron_upd" AFTER UPDATE OF "purchase_price", "purchase_currency", "purchase_rate_to_base", "cost_in_base", "last_purchase_cost", "last_purchase_currency", "last_purchased_at", "supplier_name", "tenant_id" ON "public"."products" FOR EACH ROW WHEN ((("old"."purchase_price" IS DISTINCT FROM "new"."purchase_price") OR (("old"."purchase_currency")::"text" IS DISTINCT FROM ("new"."purchase_currency")::"text") OR ("old"."purchase_rate_to_base" IS DISTINCT FROM "new"."purchase_rate_to_base") OR ("old"."cost_in_base" IS DISTINCT FROM "new"."cost_in_base") OR ("old"."last_purchase_cost" IS DISTINCT FROM "new"."last_purchase_cost") OR ("old"."last_purchase_currency" IS DISTINCT FROM "new"."last_purchase_currency") OR ("old"."last_purchased_at" IS DISTINCT FROM "new"."last_purchased_at") OR ("old"."supplier_name" IS DISTINCT FROM "new"."supplier_name") OR ("old"."tenant_id" IS DISTINCT FROM "new"."tenant_id"))) EXECUTE FUNCTION "public"."product_costs_senkron"();



CREATE OR REPLACE TRIGGER "trg_product_prices_computed_at" BEFORE INSERT OR UPDATE ON "public"."product_prices" FOR EACH ROW EXECUTE FUNCTION "public"."touch_product_prices_computed_at"();



CREATE OR REPLACE TRIGGER "trg_quote_items_durum_kilidi" BEFORE INSERT OR DELETE OR UPDATE ON "public"."venthub_quote_items" FOR EACH ROW EXECUTE FUNCTION "public"."quote_items_durum_kilidi"();



CREATE OR REPLACE TRIGGER "trg_stamp_order_paid_at" BEFORE UPDATE ON "public"."venthub_orders" FOR EACH ROW EXECUTE FUNCTION "public"."stamp_order_paid_at"();



CREATE OR REPLACE TRIGGER "trg_stamp_quote_published" BEFORE UPDATE ON "public"."venthub_quotes" FOR EACH ROW WHEN ((("old"."status" = 'draft'::"text") AND ("new"."status" = 'quoted'::"text"))) EXECUTE FUNCTION "public"."stamp_quote_published"();



CREATE OR REPLACE TRIGGER "trg_teklif_kabul_kaniti_degismez" BEFORE DELETE OR UPDATE ON "public"."teklif_kabul_kaniti" FOR EACH ROW EXECUTE FUNCTION "public"."teklif_kabul_kaniti_degismez"();



CREATE OR REPLACE TRIGGER "trg_teklif_kabul_kaniti_truncate" BEFORE TRUNCATE ON "public"."teklif_kabul_kaniti" FOR EACH STATEMENT EXECUTE FUNCTION "public"."teklif_kabul_kaniti_degismez"();



CREATE OR REPLACE TRIGGER "trg_user_invoice_profiles_single_default" BEFORE INSERT OR UPDATE ON "public"."user_invoice_profiles" FOR EACH ROW EXECUTE FUNCTION "public"."user_invoice_profiles_ensure_single_default"();



CREATE OR REPLACE TRIGGER "trg_user_invoice_profiles_updated_at" BEFORE UPDATE ON "public"."user_invoice_profiles" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_user_profiles_updated_at" BEFORE UPDATE ON "public"."user_profiles" FOR EACH ROW EXECUTE FUNCTION "public"."update_user_profiles_updated_at"();



CREATE OR REPLACE TRIGGER "trg_venthub_quote_items_updated_at" BEFORE UPDATE ON "public"."venthub_quote_items" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_venthub_quotes_updated_at" BEFORE UPDATE ON "public"."venthub_quotes" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_venthub_returns_updated_at" BEFORE UPDATE ON "public"."venthub_returns" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "update_coupons_updated_at" BEFORE UPDATE ON "public"."coupons" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_order_notes_updated_at" BEFORE UPDATE ON "public"."order_notes" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_venthub_orders_updated_at" BEFORE UPDATE ON "public"."venthub_orders" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "url_takma_ad_aile" AFTER UPDATE OF "slug" ON "public"."product_families" FOR EACH ROW WHEN (("old"."slug" IS DISTINCT FROM "new"."slug")) EXECUTE FUNCTION "public"."tg_url_takma_ad_yaz"();



CREATE OR REPLACE TRIGGER "url_takma_ad_aile_ekle" AFTER INSERT ON "public"."product_families" FOR EACH ROW EXECUTE FUNCTION "public"."tg_url_takma_ad_yaz"();



CREATE OR REPLACE TRIGGER "url_takma_ad_kategori" AFTER UPDATE OF "slug", "metadata" ON "public"."categories" FOR EACH ROW WHEN ((("old"."slug" IS DISTINCT FROM "new"."slug") OR (("old"."metadata" -> 'slug'::"text") IS DISTINCT FROM ("new"."metadata" -> 'slug'::"text")))) EXECUTE FUNCTION "public"."tg_url_takma_ad_yaz"();



CREATE OR REPLACE TRIGGER "url_takma_ad_kategori_ekle" AFTER INSERT ON "public"."categories" FOR EACH ROW EXECUTE FUNCTION "public"."tg_url_takma_ad_yaz"();



CREATE OR REPLACE TRIGGER "url_takma_ad_urun" AFTER UPDATE OF "slug", "sku" ON "public"."products" FOR EACH ROW WHEN ((("old"."slug" IS DISTINCT FROM "new"."slug") OR ("old"."sku" IS DISTINCT FROM "new"."sku"))) EXECUTE FUNCTION "public"."tg_url_takma_ad_yaz"();



CREATE OR REPLACE TRIGGER "url_takma_ad_urun_ekle" AFTER INSERT ON "public"."products" FOR EACH ROW EXECUTE FUNCTION "public"."tg_url_takma_ad_yaz"();



CREATE OR REPLACE TRIGGER "user_addresses_set_timestamp" BEFORE UPDATE ON "public"."user_addresses" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "uygulama_alani_silme_engeli_tg" BEFORE DELETE ON "public"."uygulama_alani" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_silme_engeli"();



CREATE OR REPLACE TRIGGER "uygulama_alani_updated_at_tg" BEFORE UPDATE ON "public"."uygulama_alani" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "uygulama_bolum_kalemi_silme_engeli_tg" BEFORE DELETE ON "public"."uygulama_bolum_kalemi" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_silme_engeli"();



CREATE OR REPLACE TRIGGER "uygulama_bolum_kalemi_updated_at_tg" BEFORE UPDATE ON "public"."uygulama_bolum_kalemi" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "uygulama_bolumu_silme_engeli_tg" BEFORE DELETE ON "public"."uygulama_bolumu" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_silme_engeli"();



CREATE OR REPLACE TRIGGER "uygulama_bolumu_updated_at_tg" BEFORE UPDATE ON "public"."uygulama_bolumu" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "uygulama_kumesi_silme_engeli_tg" BEFORE DELETE ON "public"."uygulama_kumesi" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_silme_engeli"();



CREATE OR REPLACE TRIGGER "uygulama_kumesi_updated_at_tg" BEFORE UPDATE ON "public"."uygulama_kumesi" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "uygulama_mahal_parca_silme_engeli_tg" BEFORE DELETE ON "public"."uygulama_mahal_parca" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_silme_engeli"();



CREATE OR REPLACE TRIGGER "uygulama_mahal_parca_updated_at_tg" BEFORE UPDATE ON "public"."uygulama_mahal_parca" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "uygulama_mahal_silme_engeli_tg" BEFORE DELETE ON "public"."uygulama_mahal" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_silme_engeli"();



CREATE OR REPLACE TRIGGER "uygulama_mahal_updated_at_tg" BEFORE UPDATE ON "public"."uygulama_mahal" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "vitrin_ayari_silme_engeli_tg" BEFORE DELETE ON "public"."vitrin_ayari" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_silme_engeli"();



CREATE OR REPLACE TRIGGER "vitrin_ayari_updated_at_tg" BEFORE UPDATE ON "public"."vitrin_ayari" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "yer_agac_tg" BEFORE INSERT OR UPDATE OF "ust_id" ON "public"."yer" FOR EACH ROW EXECUTE FUNCTION "public"."erp_agac_dongu_kapisi"();



CREATE OR REPLACE TRIGGER "yer_kod_tg" BEFORE INSERT OR UPDATE OF "kod" ON "public"."yer" FOR EACH ROW EXECUTE FUNCTION "public"."erp_kod_tetigi"('yer');



CREATE OR REPLACE TRIGGER "yer_updated_at_tg" BEFORE UPDATE ON "public"."yer" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "zz_icerik_yasal_dogrula_tg" BEFORE INSERT OR UPDATE ON "public"."icerik_yasal" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_dogrulama_tetik"();



CREATE OR REPLACE TRIGGER "zz_icerik_yazi_aile_dogrula_tg" BEFORE INSERT OR UPDATE ON "public"."icerik_yazi_aile" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_dogrulama_tetik"();



CREATE OR REPLACE TRIGGER "zz_icerik_yazi_dogrula_tg" BEFORE INSERT OR UPDATE ON "public"."icerik_yazi" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_dogrulama_tetik"();



CREATE OR REPLACE TRIGGER "zz_katalog_aile_dogrula_tg" BEFORE INSERT OR UPDATE ON "public"."katalog_aile" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_dogrulama_tetik"();



CREATE OR REPLACE TRIGGER "zz_katalog_aile_uygulama_dogrula_tg" BEFORE INSERT OR UPDATE ON "public"."katalog_aile_uygulama" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_dogrulama_tetik"();



CREATE OR REPLACE TRIGGER "zz_katalog_fiyat_listesi_dogrula_tg" BEFORE INSERT OR UPDATE ON "public"."katalog_fiyat_listesi" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_dogrulama_tetik"();



CREATE OR REPLACE TRIGGER "zz_katalog_kategori_aile_baglanti_dogrula_tg" BEFORE INSERT OR UPDATE ON "public"."katalog_kategori_aile_baglanti" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_dogrulama_tetik"();



CREATE OR REPLACE TRIGGER "zz_katalog_kategori_baglanti_dogrula_tg" BEFORE INSERT OR UPDATE ON "public"."katalog_kategori_baglanti" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_dogrulama_tetik"();



CREATE OR REPLACE TRIGGER "zz_katalog_kategori_dogrula_tg" BEFORE INSERT OR UPDATE ON "public"."katalog_kategori" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_dogrulama_tetik"();



CREATE OR REPLACE TRIGGER "zz_katalog_kategori_sss_dogrula_tg" BEFORE INSERT OR UPDATE ON "public"."katalog_kategori_sss" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_dogrulama_tetik"();



CREATE OR REPLACE TRIGGER "zz_katalog_marka_dogrula_tg" BEFORE INSERT OR UPDATE ON "public"."katalog_marka" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_dogrulama_tetik"();



CREATE OR REPLACE TRIGGER "zz_katalog_model_dogrula_tg" BEFORE INSERT OR UPDATE ON "public"."katalog_model" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_dogrulama_tetik"();



CREATE OR REPLACE TRIGGER "zz_katalog_model_fiyat_dogrula_tg" BEFORE INSERT OR UPDATE ON "public"."katalog_model_fiyat" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_dogrulama_tetik"();



CREATE OR REPLACE TRIGGER "zz_katalog_model_gorsel_dogrula_tg" BEFORE INSERT OR UPDATE ON "public"."katalog_model_gorsel" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_dogrulama_tetik"();



CREATE OR REPLACE TRIGGER "zz_katalog_model_kademe_dogrula_tg" BEFORE INSERT OR UPDATE ON "public"."katalog_model_kademe" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_dogrulama_tetik"();



CREATE OR REPLACE TRIGGER "zz_katalog_model_stok_dogrula_tg" BEFORE INSERT OR UPDATE ON "public"."katalog_model_stok" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_dogrulama_tetik"();



CREATE OR REPLACE TRIGGER "zz_katalog_ozellik_deger_dogrula_tg" BEFORE INSERT OR UPDATE ON "public"."katalog_ozellik_deger" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_dogrulama_tetik"();



CREATE OR REPLACE TRIGGER "zz_katalog_ozellik_dogrula_tg" BEFORE INSERT OR UPDATE ON "public"."katalog_ozellik" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_dogrulama_tetik"();



CREATE OR REPLACE TRIGGER "zz_katalog_ozellik_grup_dogrula_tg" BEFORE INSERT OR UPDATE ON "public"."katalog_ozellik_grup" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_dogrulama_tetik"();



CREATE OR REPLACE TRIGGER "zz_katalog_ust_aile_dogrula_tg" BEFORE INSERT OR UPDATE ON "public"."katalog_ust_aile" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_dogrulama_tetik"();



CREATE OR REPLACE TRIGGER "zz_uygulama_alani_dogrula_tg" BEFORE INSERT OR UPDATE ON "public"."uygulama_alani" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_dogrulama_tetik"();



CREATE OR REPLACE TRIGGER "zz_uygulama_bolum_kalemi_dogrula_tg" BEFORE INSERT OR UPDATE ON "public"."uygulama_bolum_kalemi" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_dogrulama_tetik"();



CREATE OR REPLACE TRIGGER "zz_uygulama_bolumu_dogrula_tg" BEFORE INSERT OR UPDATE ON "public"."uygulama_bolumu" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_dogrulama_tetik"();



CREATE OR REPLACE TRIGGER "zz_uygulama_kumesi_dogrula_tg" BEFORE INSERT OR UPDATE ON "public"."uygulama_kumesi" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_dogrulama_tetik"();



CREATE OR REPLACE TRIGGER "zz_uygulama_mahal_dogrula_tg" BEFORE INSERT OR UPDATE ON "public"."uygulama_mahal" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_dogrulama_tetik"();



CREATE OR REPLACE TRIGGER "zz_uygulama_mahal_parca_dogrula_tg" BEFORE INSERT OR UPDATE ON "public"."uygulama_mahal_parca" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_dogrulama_tetik"();



CREATE OR REPLACE TRIGGER "zz_vitrin_ayari_dogrula_tg" BEFORE INSERT OR UPDATE ON "public"."vitrin_ayari" FOR EACH ROW EXECUTE FUNCTION "public"."katalog_dogrulama_tetik"();



ALTER TABLE ONLY "public"."admin_audit_log"
    ADD CONSTRAINT "admin_audit_log_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."brands"
    ADD CONSTRAINT "brands_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."cari_adres"
    ADD CONSTRAINT "cari_adres_cari_fk" FOREIGN KEY ("tenant_id", "cari_id") REFERENCES "public"."cari"("tenant_id", "id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cari_adres"
    ADD CONSTRAINT "cari_adres_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."cari"
    ADD CONSTRAINT "cari_ana_cari_fk" FOREIGN KEY ("tenant_id", "ana_cari_id") REFERENCES "public"."cari"("tenant_id", "id");



ALTER TABLE ONLY "public"."cari_banka"
    ADD CONSTRAINT "cari_banka_cari_fk" FOREIGN KEY ("tenant_id", "cari_id") REFERENCES "public"."cari"("tenant_id", "id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cari_banka"
    ADD CONSTRAINT "cari_banka_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."cari_finans"
    ADD CONSTRAINT "cari_finans_cari_fk" FOREIGN KEY ("tenant_id", "cari_id") REFERENCES "public"."cari"("tenant_id", "id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cari_finans"
    ADD CONSTRAINT "cari_finans_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."cari"
    ADD CONSTRAINT "cari_kullanici_fk" FOREIGN KEY ("kullanici_id") REFERENCES "public"."user_profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."cari"
    ADD CONSTRAINT "cari_sorumlu_fk" FOREIGN KEY ("sorumlu_id") REFERENCES "public"."user_profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."cari_teminat"
    ADD CONSTRAINT "cari_teminat_cari_fk" FOREIGN KEY ("tenant_id", "cari_id") REFERENCES "public"."cari"("tenant_id", "id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cari_teminat"
    ADD CONSTRAINT "cari_teminat_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."cari"
    ADD CONSTRAINT "cari_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."cari_yetkili"
    ADD CONSTRAINT "cari_yetkili_cari_fk" FOREIGN KEY ("tenant_id", "cari_id") REFERENCES "public"."cari"("tenant_id", "id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cari_yetkili"
    ADD CONSTRAINT "cari_yetkili_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."cart_items"
    ADD CONSTRAINT "cart_items_cart_id_fkey" FOREIGN KEY ("cart_id") REFERENCES "public"."shopping_carts"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cart_items"
    ADD CONSTRAINT "cart_items_price_list_id_fkey" FOREIGN KEY ("price_list_id") REFERENCES "public"."price_lists"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."cart_items"
    ADD CONSTRAINT "cart_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cart_items"
    ADD CONSTRAINT "cart_items_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."categories"
    ADD CONSTRAINT "categories_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "public"."categories"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."categories"
    ADD CONSTRAINT "categories_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."category_mapping_rules"
    ADD CONSTRAINT "category_mapping_rules_target_subcategory_id_fkey" FOREIGN KEY ("target_subcategory_id") REFERENCES "public"."categories"("id");



ALTER TABLE ONLY "public"."client_errors"
    ADD CONSTRAINT "client_errors_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "public"."error_groups"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."contact_messages"
    ADD CONSTRAINT "contact_messages_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."coupons"
    ADD CONSTRAINT "coupons_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."coupons"
    ADD CONSTRAINT "coupons_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."currency_rates"
    ADD CONSTRAINT "currency_rates_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."data_subject_requests"
    ADD CONSTRAINT "data_subject_requests_handled_by_fkey" FOREIGN KEY ("handled_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."data_subject_requests"
    ADD CONSTRAINT "data_subject_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."erp_sayac"
    ADD CONSTRAINT "erp_sayac_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."error_groups"
    ADD CONSTRAINT "error_groups_assigned_to_fkey" FOREIGN KEY ("assigned_to") REFERENCES "public"."user_profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."firma_ayar"
    ADD CONSTRAINT "firma_ayar_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."goods_receipts"
    ADD CONSTRAINT "goods_receipts_po_id_fkey" FOREIGN KEY ("po_id") REFERENCES "public"."purchase_orders"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."goods_receipts"
    ADD CONSTRAINT "goods_receipts_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."icerik_yasal"
    ADD CONSTRAINT "icerik_yasal_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."icerik_yazi_aile"
    ADD CONSTRAINT "icerik_yazi_aile_aile_fk" FOREIGN KEY ("tenant_id", "aile_id") REFERENCES "public"."katalog_aile"("tenant_id", "id");



ALTER TABLE ONLY "public"."icerik_yazi_aile"
    ADD CONSTRAINT "icerik_yazi_aile_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."icerik_yazi_aile"
    ADD CONSTRAINT "icerik_yazi_aile_yazi_fk" FOREIGN KEY ("tenant_id", "yazi_id") REFERENCES "public"."icerik_yazi"("tenant_id", "id");



ALTER TABLE ONLY "public"."icerik_yazi"
    ADD CONSTRAINT "icerik_yazi_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."inventory_movements"
    ADD CONSTRAINT "inventory_movements_goods_receipt_id_fkey" FOREIGN KEY ("goods_receipt_id") REFERENCES "public"."goods_receipts"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."inventory_movements"
    ADD CONSTRAINT "inventory_movements_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "public"."venthub_orders"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."inventory_movements"
    ADD CONSTRAINT "inventory_movements_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."inventory_movements"
    ADD CONSTRAINT "inventory_movements_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."inventory_settings"
    ADD CONSTRAINT "inventory_settings_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."katalog_aile"
    ADD CONSTRAINT "katalog_aile_kategori_fk" FOREIGN KEY ("tenant_id", "kategori_id") REFERENCES "public"."katalog_kategori"("tenant_id", "id");



ALTER TABLE ONLY "public"."katalog_aile"
    ADD CONSTRAINT "katalog_aile_marka_fk" FOREIGN KEY ("tenant_id", "marka_id") REFERENCES "public"."katalog_marka"("tenant_id", "id");



ALTER TABLE ONLY "public"."katalog_aile"
    ADD CONSTRAINT "katalog_aile_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."katalog_aile"
    ADD CONSTRAINT "katalog_aile_ust_aile_fk" FOREIGN KEY ("tenant_id", "marka_id", "ust_aile_id") REFERENCES "public"."katalog_ust_aile"("tenant_id", "marka_id", "id");



ALTER TABLE ONLY "public"."katalog_aile_uygulama"
    ADD CONSTRAINT "katalog_aile_uygulama_aile_fk" FOREIGN KEY ("tenant_id", "aile_id") REFERENCES "public"."katalog_aile"("tenant_id", "id");



ALTER TABLE ONLY "public"."katalog_aile_uygulama"
    ADD CONSTRAINT "katalog_aile_uygulama_alan_fk" FOREIGN KEY ("tenant_id", "alan_id") REFERENCES "public"."uygulama_alani"("tenant_id", "id");



ALTER TABLE ONLY "public"."katalog_aile_uygulama"
    ADD CONSTRAINT "katalog_aile_uygulama_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."katalog_fiyat_listesi"
    ADD CONSTRAINT "katalog_fiyat_listesi_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."katalog_kategori_aile_baglanti"
    ADD CONSTRAINT "katalog_kategori_aile_baglanti_aile_fk" FOREIGN KEY ("tenant_id", "aile_id") REFERENCES "public"."katalog_aile"("tenant_id", "id");



ALTER TABLE ONLY "public"."katalog_kategori_aile_baglanti"
    ADD CONSTRAINT "katalog_kategori_aile_baglanti_kategori_fk" FOREIGN KEY ("tenant_id", "kategori_id") REFERENCES "public"."katalog_kategori"("tenant_id", "id");



ALTER TABLE ONLY "public"."katalog_kategori_aile_baglanti"
    ADD CONSTRAINT "katalog_kategori_aile_baglanti_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."katalog_kategori_baglanti"
    ADD CONSTRAINT "katalog_kategori_baglanti_ebeveyn_fk" FOREIGN KEY ("tenant_id", "ebeveyn_id") REFERENCES "public"."katalog_kategori"("tenant_id", "id");



ALTER TABLE ONLY "public"."katalog_kategori_baglanti"
    ADD CONSTRAINT "katalog_kategori_baglanti_kategori_fk" FOREIGN KEY ("tenant_id", "kategori_id") REFERENCES "public"."katalog_kategori"("tenant_id", "id");



ALTER TABLE ONLY "public"."katalog_kategori_baglanti"
    ADD CONSTRAINT "katalog_kategori_baglanti_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."katalog_kategori_sss"
    ADD CONSTRAINT "katalog_kategori_sss_kategori_fk" FOREIGN KEY ("tenant_id", "kategori_id") REFERENCES "public"."katalog_kategori"("tenant_id", "id");



ALTER TABLE ONLY "public"."katalog_kategori_sss"
    ADD CONSTRAINT "katalog_kategori_sss_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."katalog_kategori"
    ADD CONSTRAINT "katalog_kategori_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."katalog_kategori"
    ADD CONSTRAINT "katalog_kategori_ust_fk" FOREIGN KEY ("tenant_id", "ust_id") REFERENCES "public"."katalog_kategori"("tenant_id", "id");



ALTER TABLE ONLY "public"."katalog_marka"
    ADD CONSTRAINT "katalog_marka_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."katalog_model"
    ADD CONSTRAINT "katalog_model_aile_fk" FOREIGN KEY ("tenant_id", "aile_id") REFERENCES "public"."katalog_aile"("tenant_id", "id");



ALTER TABLE ONLY "public"."katalog_model_fiyat"
    ADD CONSTRAINT "katalog_model_fiyat_liste_fk" FOREIGN KEY ("tenant_id", "liste_id", "para_birimi") REFERENCES "public"."katalog_fiyat_listesi"("tenant_id", "id", "para_birimi");



ALTER TABLE ONLY "public"."katalog_model_fiyat"
    ADD CONSTRAINT "katalog_model_fiyat_model_fk" FOREIGN KEY ("tenant_id", "model_id") REFERENCES "public"."katalog_model"("tenant_id", "id");



ALTER TABLE ONLY "public"."katalog_model_fiyat"
    ADD CONSTRAINT "katalog_model_fiyat_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."katalog_model_gorsel"
    ADD CONSTRAINT "katalog_model_gorsel_model_fk" FOREIGN KEY ("tenant_id", "model_id") REFERENCES "public"."katalog_model"("tenant_id", "id");



ALTER TABLE ONLY "public"."katalog_model_gorsel"
    ADD CONSTRAINT "katalog_model_gorsel_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."katalog_model_kademe"
    ADD CONSTRAINT "katalog_model_kademe_model_fk" FOREIGN KEY ("tenant_id", "model_id") REFERENCES "public"."katalog_model"("tenant_id", "id");



ALTER TABLE ONLY "public"."katalog_model_kademe"
    ADD CONSTRAINT "katalog_model_kademe_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."katalog_model_stok"
    ADD CONSTRAINT "katalog_model_stok_model_fk" FOREIGN KEY ("tenant_id", "model_id") REFERENCES "public"."katalog_model"("tenant_id", "id");



ALTER TABLE ONLY "public"."katalog_model_stok"
    ADD CONSTRAINT "katalog_model_stok_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."katalog_model"
    ADD CONSTRAINT "katalog_model_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."katalog_ozellik_deger"
    ADD CONSTRAINT "katalog_ozellik_deger_ozellik_fk" FOREIGN KEY ("tenant_id", "ozellik_id") REFERENCES "public"."katalog_ozellik"("tenant_id", "id");



ALTER TABLE ONLY "public"."katalog_ozellik_deger"
    ADD CONSTRAINT "katalog_ozellik_deger_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."katalog_ozellik"
    ADD CONSTRAINT "katalog_ozellik_grup_fk" FOREIGN KEY ("tenant_id", "grup") REFERENCES "public"."katalog_ozellik_grup"("tenant_id", "kod");



ALTER TABLE ONLY "public"."katalog_ozellik_grup"
    ADD CONSTRAINT "katalog_ozellik_grup_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."katalog_ozellik"
    ADD CONSTRAINT "katalog_ozellik_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."katalog_ust_aile"
    ADD CONSTRAINT "katalog_ust_aile_marka_fk" FOREIGN KEY ("tenant_id", "marka_id") REFERENCES "public"."katalog_marka"("tenant_id", "id");



ALTER TABLE ONLY "public"."katalog_ust_aile"
    ADD CONSTRAINT "katalog_ust_aile_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."kullanici_riza"
    ADD CONSTRAINT "kullanici_riza_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."kullanici_rol"
    ADD CONSTRAINT "kullanici_rol_kullanici_fk" FOREIGN KEY ("kullanici_id") REFERENCES "public"."user_profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."kullanici_rol"
    ADD CONSTRAINT "kullanici_rol_rol_fk" FOREIGN KEY ("tenant_id", "rol_id") REFERENCES "public"."tenant_roles"("tenant_id", "id");



ALTER TABLE ONLY "public"."kullanici_rol"
    ADD CONSTRAINT "kullanici_rol_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."kullanici_tercih"
    ADD CONSTRAINT "kullanici_tercih_kullanici_fk" FOREIGN KEY ("kullanici_id") REFERENCES "public"."user_profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."kullanici_tercih"
    ADD CONSTRAINT "kullanici_tercih_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."misafir_sepet"
    ADD CONSTRAINT "misafir_sepet_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."order_attachments"
    ADD CONSTRAINT "order_attachments_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."order_attachments"
    ADD CONSTRAINT "order_attachments_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "public"."venthub_orders"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."order_attachments"
    ADD CONSTRAINT "order_attachments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."order_email_events"
    ADD CONSTRAINT "order_email_events_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "public"."venthub_orders"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."order_invoices"
    ADD CONSTRAINT "order_invoices_issued_by_fkey" FOREIGN KEY ("issued_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."order_invoices"
    ADD CONSTRAINT "order_invoices_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "public"."venthub_orders"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."order_notes"
    ADD CONSTRAINT "order_notes_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "public"."venthub_orders"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."order_notes"
    ADD CONSTRAINT "order_notes_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."order_notes"
    ADD CONSTRAINT "order_notes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."order_refund_events"
    ADD CONSTRAINT "order_refund_events_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."payment_transactions"
    ADD CONSTRAINT "payment_transactions_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "public"."venthub_orders"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."payment_transactions"
    ADD CONSTRAINT "payment_transactions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."price_lists"
    ADD CONSTRAINT "price_lists_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."pricing_policy"
    ADD CONSTRAINT "pricing_policy_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."pricing_policy"
    ADD CONSTRAINT "pricing_policy_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."pricing_policy"
    ADD CONSTRAINT "pricing_policy_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."pricing_policy"
    ADD CONSTRAINT "pricing_policy_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."pricing_rule"
    ADD CONSTRAINT "pricing_rule_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."pricing_rule"
    ADD CONSTRAINT "pricing_rule_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."pricing_rule"
    ADD CONSTRAINT "pricing_rule_price_book_id_fkey" FOREIGN KEY ("price_book_id") REFERENCES "public"."price_lists"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."pricing_rule"
    ADD CONSTRAINT "pricing_rule_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."pricing_rule"
    ADD CONSTRAINT "pricing_rule_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."product_authorities"
    ADD CONSTRAINT "product_authorities_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."product_authorities"
    ADD CONSTRAINT "product_authorities_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."product_costs"
    ADD CONSTRAINT "product_costs_product_fk" FOREIGN KEY ("product_id", "tenant_id") REFERENCES "public"."products"("id", "tenant_id") ON UPDATE CASCADE ON DELETE CASCADE;



ALTER TABLE ONLY "public"."product_families"
    ADD CONSTRAINT "product_families_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."product_families"
    ADD CONSTRAINT "product_families_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."product_families"
    ADD CONSTRAINT "product_families_parent_family_id_fkey" FOREIGN KEY ("parent_family_id") REFERENCES "public"."product_families"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."product_families"
    ADD CONSTRAINT "product_families_subcategory_id_fkey" FOREIGN KEY ("subcategory_id") REFERENCES "public"."categories"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."product_families"
    ADD CONSTRAINT "product_families_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."product_images"
    ADD CONSTRAINT "product_images_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."product_images"
    ADD CONSTRAINT "product_images_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."product_prices"
    ADD CONSTRAINT "product_prices_price_list_id_fkey" FOREIGN KEY ("price_list_id") REFERENCES "public"."price_lists"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."product_prices"
    ADD CONSTRAINT "product_prices_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."product_prices"
    ADD CONSTRAINT "product_prices_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."product_search_index"
    ADD CONSTRAINT "product_search_index_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."products"
    ADD CONSTRAINT "products_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."products"
    ADD CONSTRAINT "products_family_id_fkey" FOREIGN KEY ("family_id") REFERENCES "public"."product_families"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."products"
    ADD CONSTRAINT "products_subcategory_id_fkey" FOREIGN KEY ("subcategory_id") REFERENCES "public"."categories"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."products"
    ADD CONSTRAINT "products_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."proje"
    ADD CONSTRAINT "proje_sorumlu_fk" FOREIGN KEY ("sorumlu_id") REFERENCES "public"."user_profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."proje"
    ADD CONSTRAINT "proje_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."proje_yer"
    ADD CONSTRAINT "proje_yer_proje_fk" FOREIGN KEY ("tenant_id", "proje_id") REFERENCES "public"."proje"("tenant_id", "id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."proje_yer"
    ADD CONSTRAINT "proje_yer_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."proje_yer"
    ADD CONSTRAINT "proje_yer_yer_fk" FOREIGN KEY ("tenant_id", "yer_id") REFERENCES "public"."yer"("tenant_id", "id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."project_items"
    ADD CONSTRAINT "project_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."project_items"
    ADD CONSTRAINT "project_items_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "public"."user_projects"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."purchase_order_items"
    ADD CONSTRAINT "purchase_order_items_po_id_fkey" FOREIGN KEY ("po_id") REFERENCES "public"."purchase_orders"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."purchase_order_items"
    ADD CONSTRAINT "purchase_order_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."purchase_order_items"
    ADD CONSTRAINT "purchase_order_items_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."purchase_orders"
    ADD CONSTRAINT "purchase_orders_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "public"."suppliers"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."purchase_orders"
    ADD CONSTRAINT "purchase_orders_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."quote_email_events"
    ADD CONSTRAINT "quote_email_events_quote_id_fkey" FOREIGN KEY ("quote_id") REFERENCES "public"."venthub_quotes"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."refund_attempts"
    ADD CONSTRAINT "refund_attempts_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "public"."venthub_orders"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."refund_attempts"
    ADD CONSTRAINT "refund_attempts_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."returns_webhook_events"
    ADD CONSTRAINT "returns_webhook_events_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."role_permissions"
    ADD CONSTRAINT "role_permissions_rol_fk" FOREIGN KEY ("tenant_id", "rol_id", "rol_sistem") REFERENCES "public"."tenant_roles"("tenant_id", "id", "sistem");



ALTER TABLE ONLY "public"."role_permissions"
    ADD CONSTRAINT "role_permissions_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."satis_talep_imha_gunlugu"
    ADD CONSTRAINT "satis_talep_imha_gunlugu_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."satis_talep_silme_gunlugu"
    ADD CONSTRAINT "satis_talep_silme_gunlugu_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."satis_talep"
    ADD CONSTRAINT "satis_talep_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."shipping_email_events"
    ADD CONSTRAINT "shipping_email_events_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "public"."venthub_orders"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."shipping_email_events"
    ADD CONSTRAINT "shipping_email_events_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."shipping_webhook_events"
    ADD CONSTRAINT "shipping_webhook_events_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."shopping_carts"
    ADD CONSTRAINT "shopping_carts_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."shopping_carts"
    ADD CONSTRAINT "shopping_carts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."site_settings"
    ADD CONSTRAINT "site_settings_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."suppliers"
    ADD CONSTRAINT "suppliers_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."teklif_kabul_belirteci"
    ADD CONSTRAINT "teklif_kabul_belirteci_teklif_fk" FOREIGN KEY ("tenant_id", "quote_id") REFERENCES "public"."venthub_quotes"("tenant_id", "id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."teklif_kabul_kaniti"
    ADD CONSTRAINT "teklif_kabul_kaniti_belirtec_fk" FOREIGN KEY ("belirtec_id", "tenant_id", "quote_id", "revision_no") REFERENCES "public"."teklif_kabul_belirteci"("id", "tenant_id", "quote_id", "revision_no") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."teklif_kabul_kaniti"
    ADD CONSTRAINT "teklif_kabul_kaniti_teklif_fk" FOREIGN KEY ("tenant_id", "quote_id") REFERENCES "public"."venthub_quotes"("tenant_id", "id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."teklif_kabul_kod"
    ADD CONSTRAINT "teklif_kabul_kod_belirtec_id_fkey" FOREIGN KEY ("belirtec_id") REFERENCES "public"."teklif_kabul_belirteci"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."tenant_modules"
    ADD CONSTRAINT "tenant_modules_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."tenant_roles"
    ADD CONSTRAINT "tenant_roles_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."user_addresses"
    ADD CONSTRAINT "user_addresses_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."user_addresses"
    ADD CONSTRAINT "user_addresses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."user_invoice_profiles"
    ADD CONSTRAINT "user_invoice_profiles_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."user_invoice_profiles"
    ADD CONSTRAINT "user_invoice_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."user_profiles"
    ADD CONSTRAINT "user_profiles_id_fkey" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."user_profiles"
    ADD CONSTRAINT "user_profiles_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."user_projects"
    ADD CONSTRAINT "user_projects_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."uygulama_alani"
    ADD CONSTRAINT "uygulama_alani_kume_fk" FOREIGN KEY ("tenant_id", "kume_id") REFERENCES "public"."uygulama_kumesi"("tenant_id", "id");



ALTER TABLE ONLY "public"."uygulama_alani"
    ADD CONSTRAINT "uygulama_alani_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."uygulama_bolum_kalemi"
    ADD CONSTRAINT "uygulama_bolum_kalemi_aile_fk" FOREIGN KEY ("tenant_id", "aile_id") REFERENCES "public"."katalog_aile"("tenant_id", "id");



ALTER TABLE ONLY "public"."uygulama_bolum_kalemi"
    ADD CONSTRAINT "uygulama_bolum_kalemi_bolum_fk" FOREIGN KEY ("tenant_id", "bolum_id") REFERENCES "public"."uygulama_bolumu"("tenant_id", "id");



ALTER TABLE ONLY "public"."uygulama_bolum_kalemi"
    ADD CONSTRAINT "uygulama_bolum_kalemi_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."uygulama_bolumu"
    ADD CONSTRAINT "uygulama_bolumu_alan_fk" FOREIGN KEY ("tenant_id", "alan_id") REFERENCES "public"."uygulama_alani"("tenant_id", "id");



ALTER TABLE ONLY "public"."uygulama_bolumu"
    ADD CONSTRAINT "uygulama_bolumu_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."uygulama_kumesi"
    ADD CONSTRAINT "uygulama_kumesi_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."uygulama_mahal_parca"
    ADD CONSTRAINT "uygulama_mahal_parca_bolum_fk" FOREIGN KEY ("tenant_id", "bolum_id") REFERENCES "public"."uygulama_bolumu"("tenant_id", "id");



ALTER TABLE ONLY "public"."uygulama_mahal_parca"
    ADD CONSTRAINT "uygulama_mahal_parca_mahal_fk" FOREIGN KEY ("tenant_id", "mahal_id") REFERENCES "public"."uygulama_mahal"("tenant_id", "id");



ALTER TABLE ONLY "public"."uygulama_mahal_parca"
    ADD CONSTRAINT "uygulama_mahal_parca_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."uygulama_mahal"
    ADD CONSTRAINT "uygulama_mahal_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."venthub_order_items"
    ADD CONSTRAINT "venthub_order_items_katalog_model_fk" FOREIGN KEY ("tenant_id", "katalog_model_id") REFERENCES "public"."katalog_model"("tenant_id", "id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."venthub_order_items"
    ADD CONSTRAINT "venthub_order_items_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "public"."venthub_orders"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."venthub_order_items"
    ADD CONSTRAINT "venthub_order_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."venthub_order_items"
    ADD CONSTRAINT "venthub_order_items_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."venthub_orders"
    ADD CONSTRAINT "venthub_orders_misafir_sepet_fk" FOREIGN KEY ("tenant_id", "misafir_sepet_id") REFERENCES "public"."misafir_sepet"("tenant_id", "id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."venthub_orders"
    ADD CONSTRAINT "venthub_orders_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."venthub_orders"
    ADD CONSTRAINT "venthub_orders_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."venthub_quote_items"
    ADD CONSTRAINT "venthub_quote_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."venthub_quote_items"
    ADD CONSTRAINT "venthub_quote_items_quote_id_fkey" FOREIGN KEY ("quote_id") REFERENCES "public"."venthub_quotes"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."venthub_quote_items"
    ADD CONSTRAINT "venthub_quote_items_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."venthub_quotes"
    ADD CONSTRAINT "venthub_quotes_accept_confirmed_by_fkey" FOREIGN KEY ("accept_confirmed_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."venthub_quotes"
    ADD CONSTRAINT "venthub_quotes_accept_recorded_by_fkey" FOREIGN KEY ("accept_recorded_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."venthub_quotes"
    ADD CONSTRAINT "venthub_quotes_amended_from_fkey" FOREIGN KEY ("amended_from") REFERENCES "public"."venthub_quotes"("id");



ALTER TABLE ONLY "public"."venthub_quotes"
    ADD CONSTRAINT "venthub_quotes_converted_order_id_fkey" FOREIGN KEY ("converted_order_id") REFERENCES "public"."venthub_orders"("id");



ALTER TABLE ONLY "public"."venthub_quotes"
    ADD CONSTRAINT "venthub_quotes_root_quote_id_fkey" FOREIGN KEY ("root_quote_id") REFERENCES "public"."venthub_quotes"("id");



ALTER TABLE ONLY "public"."venthub_quotes"
    ADD CONSTRAINT "venthub_quotes_source_project_id_fkey" FOREIGN KEY ("source_project_id") REFERENCES "public"."user_projects"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."venthub_quotes"
    ADD CONSTRAINT "venthub_quotes_superseded_by_fkey" FOREIGN KEY ("superseded_by") REFERENCES "public"."venthub_quotes"("id");



ALTER TABLE ONLY "public"."venthub_quotes"
    ADD CONSTRAINT "venthub_quotes_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."venthub_quotes"
    ADD CONSTRAINT "venthub_quotes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."venthub_returns"
    ADD CONSTRAINT "venthub_returns_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "public"."venthub_orders"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."venthub_returns"
    ADD CONSTRAINT "venthub_returns_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."venthub_returns"
    ADD CONSTRAINT "venthub_returns_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."vitrin_ayari"
    ADD CONSTRAINT "vitrin_ayari_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."wizard_selections"
    ADD CONSTRAINT "wizard_selections_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "public"."venthub_orders"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."wizard_selections"
    ADD CONSTRAINT "wizard_selections_selected_product_id_fkey" FOREIGN KEY ("selected_product_id") REFERENCES "public"."products"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."wizard_selections"
    ADD CONSTRAINT "wizard_selections_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."wizard_selections"
    ADD CONSTRAINT "wizard_selections_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."yer"
    ADD CONSTRAINT "yer_tenant_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id");



ALTER TABLE ONLY "public"."yer"
    ADD CONSTRAINT "yer_ust_fk" FOREIGN KEY ("tenant_id", "ust_id") REFERENCES "public"."yer"("tenant_id", "id") ON DELETE RESTRICT;



CREATE POLICY "Anyone can view organizations" ON "public"."organizations" FOR SELECT USING (true);



CREATE POLICY "Product authorities are manageable by admins." ON "public"."product_authorities" USING ((EXISTS ( SELECT 1
   FROM "public"."user_profiles"
  WHERE (("user_profiles"."id" = ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid")) AND (("user_profiles"."role")::"text" = ANY (ARRAY[('admin'::character varying)::"text", ('super_admin'::character varying)::"text"]))))));



CREATE POLICY "Users can delete items from their projects" ON "public"."project_items" FOR DELETE USING ((EXISTS ( SELECT 1
   FROM "public"."user_projects"
  WHERE (("user_projects"."id" = "project_items"."project_id") AND ("user_projects"."user_id" = ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid"))))));



CREATE POLICY "Users can delete their own projects" ON "public"."user_projects" FOR DELETE USING ((( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") = "user_id"));



CREATE POLICY "Users can insert items in their projects" ON "public"."project_items" FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."user_projects"
  WHERE (("user_projects"."id" = "project_items"."project_id") AND ("user_projects"."user_id" = ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid"))))));



CREATE POLICY "Users can insert their own projects" ON "public"."user_projects" FOR INSERT WITH CHECK ((( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") = "user_id"));



CREATE POLICY "Users can update items in their projects" ON "public"."project_items" FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM "public"."user_projects"
  WHERE (("user_projects"."id" = "project_items"."project_id") AND ("user_projects"."user_id" = ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid"))))));



CREATE POLICY "Users can update their own projects" ON "public"."user_projects" FOR UPDATE USING ((( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") = "user_id"));



CREATE POLICY "Users can view items in their projects" ON "public"."project_items" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."user_projects"
  WHERE (("user_projects"."id" = "project_items"."project_id") AND ("user_projects"."user_id" = ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid"))))));



CREATE POLICY "Users can view their own projects" ON "public"."user_projects" FOR SELECT USING ((( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT ( SELECT "auth"."uid"() AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") AS "uid") = "user_id"));



ALTER TABLE "public"."_migration_ledger" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "_migration_ledger_deny_all" ON "public"."_migration_ledger" AS RESTRICTIVE TO "anon", "authenticated" USING (false) WITH CHECK (false);



ALTER TABLE "public"."admin_audit_log" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "admin_audit_log_insert_v2" ON "public"."admin_audit_log" FOR INSERT TO "authenticated" WITH CHECK ((("tenant_id" = "public"."jwt_tenant_id"()) AND "public"."is_admin_user"() AND ("actor" = ( SELECT "auth"."uid"() AS "uid"))));



CREATE POLICY "admin_audit_log_select_v2" ON "public"."admin_audit_log" FOR SELECT TO "authenticated" USING ((("tenant_id" = "public"."jwt_tenant_id"()) AND "public"."is_admin_user"()));



CREATE POLICY "admin_audit_log_service_role" ON "public"."admin_audit_log" TO "service_role" USING (true);



CREATE POLICY "admins_read_client_errors" ON "public"."client_errors" FOR SELECT TO "authenticated" USING ("public"."is_admin_user"());



COMMENT ON POLICY "admins_read_client_errors" ON "public"."client_errors" IS 'T136-VH (2026-08-20): 20260225_admin_system_fix_final.sql error_groups icin politika yazdi, client_errors icin YALNIZ grant verdi. RLS acikken grant tek basina 0 satir demektir; 39 gercek hata admin dahil kimseye gorunmuyordu. Kardes tablo deseni birebir kopyalandi. Moderator BILEREK disaridadir (is_admin_user yalniz admin/super_admin).';



CREATE POLICY "admins_read_error_groups" ON "public"."error_groups" FOR SELECT TO "authenticated" USING ("public"."is_admin_user"());



ALTER TABLE "public"."brands" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "brands_admin_delete" ON "public"."brands" FOR DELETE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."user_profiles" "up"
  WHERE (("up"."id" = ( SELECT "auth"."uid"() AS "uid")) AND (("up"."role")::"text" = ANY (ARRAY[('admin'::character varying)::"text", ('super_admin'::character varying)::"text"]))))));



CREATE POLICY "brands_admin_insert" ON "public"."brands" FOR INSERT TO "authenticated" WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."user_profiles" "up"
  WHERE (("up"."id" = ( SELECT "auth"."uid"() AS "uid")) AND (("up"."role")::"text" = ANY (ARRAY[('admin'::character varying)::"text", ('super_admin'::character varying)::"text"]))))));



CREATE POLICY "brands_admin_update" ON "public"."brands" FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."user_profiles" "up"
  WHERE (("up"."id" = ( SELECT "auth"."uid"() AS "uid")) AND (("up"."role")::"text" = ANY (ARRAY[('admin'::character varying)::"text", ('super_admin'::character varying)::"text"])))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."user_profiles" "up"
  WHERE (("up"."id" = ( SELECT "auth"."uid"() AS "uid")) AND (("up"."role")::"text" = ANY (ARRAY[('admin'::character varying)::"text", ('super_admin'::character varying)::"text"]))))));



CREATE POLICY "brands_select_anon" ON "public"."brands" FOR SELECT TO "anon" USING (("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")));



CREATE POLICY "brands_select_authenticated" ON "public"."brands" FOR SELECT TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) OR (EXISTS ( SELECT 1
   FROM "public"."user_profiles" "up"
  WHERE (("up"."id" = ( SELECT "auth"."uid"() AS "uid")) AND (("up"."role")::"text" = ANY (ARRAY[('admin'::character varying)::"text", ('super_admin'::character varying)::"text"])))))));



ALTER TABLE "public"."cari" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."cari_adres" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "cari_adres_degistir" ON "public"."cari_adres" FOR UPDATE TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."erp_kiracim"() AS "erp_kiracim")) AND ( SELECT "public"."erp_yetki_k"('cari'::"text", 'degistir'::"text") AS "erp_yetki_k"))) WITH CHECK ((("tenant_id" = ( SELECT "public"."erp_kiracim"() AS "erp_kiracim")) AND ( SELECT "public"."erp_yetki_k"('cari'::"text", 'degistir'::"text") AS "erp_yetki_k")));



CREATE POLICY "cari_adres_ekle" ON "public"."cari_adres" FOR INSERT TO "authenticated" WITH CHECK ((("tenant_id" = ( SELECT "public"."erp_kiracim"() AS "erp_kiracim")) AND ( SELECT "public"."erp_yetki_k"('cari'::"text", 'ekle'::"text") AS "erp_yetki_k")));



CREATE POLICY "cari_adres_okuma" ON "public"."cari_adres" FOR SELECT TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."erp_kiracim"() AS "erp_kiracim")) AND ( SELECT "public"."erp_yetki_k"('cari'::"text", 'gor'::"text") AS "erp_yetki_k")));



CREATE POLICY "cari_adres_sil" ON "public"."cari_adres" FOR DELETE TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."erp_kiracim"() AS "erp_kiracim")) AND ( SELECT "public"."erp_yetki_k"('cari'::"text", 'degistir'::"text") AS "erp_yetki_k")));



ALTER TABLE "public"."cari_banka" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "cari_banka_istemci_yasak" ON "public"."cari_banka" AS RESTRICTIVE TO "anon", "authenticated" USING (false) WITH CHECK (false);



CREATE POLICY "cari_degistir" ON "public"."cari" FOR UPDATE TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."erp_kiracim"() AS "erp_kiracim")) AND ( SELECT "public"."erp_yetki_k"('cari'::"text", 'degistir'::"text") AS "erp_yetki_k"))) WITH CHECK ((("tenant_id" = ( SELECT "public"."erp_kiracim"() AS "erp_kiracim")) AND ( SELECT "public"."erp_yetki_k"('cari'::"text", 'degistir'::"text") AS "erp_yetki_k")));



CREATE POLICY "cari_ekle" ON "public"."cari" FOR INSERT TO "authenticated" WITH CHECK ((("tenant_id" = ( SELECT "public"."erp_kiracim"() AS "erp_kiracim")) AND ( SELECT "public"."erp_yetki_k"('cari'::"text", 'ekle'::"text") AS "erp_yetki_k")));



ALTER TABLE "public"."cari_finans" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "cari_finans_istemci_yasak" ON "public"."cari_finans" AS RESTRICTIVE TO "anon", "authenticated" USING (false) WITH CHECK (false);



CREATE POLICY "cari_okuma" ON "public"."cari" FOR SELECT TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."erp_kiracim"() AS "erp_kiracim")) AND ( SELECT "public"."erp_yetki_k"('cari'::"text", 'gor'::"text") AS "erp_yetki_k")));



ALTER TABLE "public"."cari_teminat" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "cari_teminat_istemci_yasak" ON "public"."cari_teminat" AS RESTRICTIVE TO "anon", "authenticated" USING (false) WITH CHECK (false);



ALTER TABLE "public"."cari_yetkili" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "cari_yetkili_degistir" ON "public"."cari_yetkili" FOR UPDATE TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."erp_kiracim"() AS "erp_kiracim")) AND ( SELECT "public"."erp_yetki_k"('cari'::"text", 'degistir'::"text") AS "erp_yetki_k"))) WITH CHECK ((("tenant_id" = ( SELECT "public"."erp_kiracim"() AS "erp_kiracim")) AND ( SELECT "public"."erp_yetki_k"('cari'::"text", 'degistir'::"text") AS "erp_yetki_k")));



CREATE POLICY "cari_yetkili_ekle" ON "public"."cari_yetkili" FOR INSERT TO "authenticated" WITH CHECK ((("tenant_id" = ( SELECT "public"."erp_kiracim"() AS "erp_kiracim")) AND ( SELECT "public"."erp_yetki_k"('cari'::"text", 'ekle'::"text") AS "erp_yetki_k")));



CREATE POLICY "cari_yetkili_okuma" ON "public"."cari_yetkili" FOR SELECT TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."erp_kiracim"() AS "erp_kiracim")) AND ( SELECT "public"."erp_yetki_k"('cari'::"text", 'gor'::"text") AS "erp_yetki_k")));



CREATE POLICY "cari_yetkili_sil" ON "public"."cari_yetkili" FOR DELETE TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."erp_kiracim"() AS "erp_kiracim")) AND ( SELECT "public"."erp_yetki_k"('cari'::"text", 'degistir'::"text") AS "erp_yetki_k")));



ALTER TABLE "public"."cart_items" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "cart_items_service_role" ON "public"."cart_items" TO "service_role" USING (true);



CREATE POLICY "cat_admin_delete_opt" ON "public"."categories" FOR DELETE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."user_profiles"
  WHERE (("user_profiles"."id" = ( SELECT "auth"."uid"() AS "uid")) AND (("user_profiles"."role")::"text" = ANY (ARRAY[('admin'::character varying)::"text", ('super_admin'::character varying)::"text", ('moderator'::character varying)::"text"]))))));



CREATE POLICY "cat_admin_insert_opt" ON "public"."categories" FOR INSERT TO "authenticated" WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."user_profiles"
  WHERE (("user_profiles"."id" = ( SELECT "auth"."uid"() AS "uid")) AND (("user_profiles"."role")::"text" = ANY (ARRAY[('admin'::character varying)::"text", ('super_admin'::character varying)::"text", ('moderator'::character varying)::"text"]))))));



CREATE POLICY "cat_admin_update_opt" ON "public"."categories" FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."user_profiles"
  WHERE (("user_profiles"."id" = ( SELECT "auth"."uid"() AS "uid")) AND (("user_profiles"."role")::"text" = ANY (ARRAY[('admin'::character varying)::"text", ('super_admin'::character varying)::"text", ('moderator'::character varying)::"text"])))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."user_profiles"
  WHERE (("user_profiles"."id" = ( SELECT "auth"."uid"() AS "uid")) AND (("user_profiles"."role")::"text" = ANY (ARRAY[('admin'::character varying)::"text", ('super_admin'::character varying)::"text", ('moderator'::character varying)::"text"]))))));



CREATE POLICY "cat_public_read_opt" ON "public"."categories" FOR SELECT USING (("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")));



ALTER TABLE "public"."categories" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."category_mapping_rules" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "ci_auth_all" ON "public"."cart_items" TO "authenticated" USING ((("tenant_id" = "public"."jwt_tenant_id"()) AND ("cart_id" IN ( SELECT "shopping_carts"."id"
   FROM "public"."shopping_carts"
  WHERE (("shopping_carts"."user_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("shopping_carts"."tenant_id" = "public"."jwt_tenant_id"())))))) WITH CHECK ((("tenant_id" = "public"."jwt_tenant_id"()) AND ("cart_id" IN ( SELECT "shopping_carts"."id"
   FROM "public"."shopping_carts"
  WHERE (("shopping_carts"."user_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("shopping_carts"."tenant_id" = "public"."jwt_tenant_id"()))))));



ALTER TABLE "public"."client_errors" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."contact_messages" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "contact_messages_yazma_yasak_ekle" ON "public"."contact_messages" AS RESTRICTIVE FOR INSERT TO "anon", "authenticated" WITH CHECK (false);



CREATE POLICY "contact_messages_yazma_yasak_sil" ON "public"."contact_messages" AS RESTRICTIVE FOR DELETE TO "anon", "authenticated" USING (false);



CREATE POLICY "contact_messages_yonetici_okur" ON "public"."contact_messages" FOR SELECT TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND (EXISTS ( SELECT 1
   FROM "public"."user_profiles" "up"
  WHERE (("up"."id" = ( SELECT "auth"."uid"() AS "uid")) AND (("up"."role")::"text" = ANY (ARRAY['admin'::"text", 'super_admin'::"text"])))))));



ALTER TABLE "public"."coupons" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "coupons_admin_delete" ON "public"."coupons" FOR DELETE TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_user_admin"(( SELECT "auth"."uid"() AS "uid")) AS "is_user_admin")));



CREATE POLICY "coupons_admin_insert" ON "public"."coupons" FOR INSERT TO "authenticated" WITH CHECK ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_user_admin"(( SELECT "auth"."uid"() AS "uid")) AS "is_user_admin")));



CREATE POLICY "coupons_admin_update" ON "public"."coupons" FOR UPDATE TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_user_admin"(( SELECT "auth"."uid"() AS "uid")) AS "is_user_admin"))) WITH CHECK ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_user_admin"(( SELECT "auth"."uid"() AS "uid")) AS "is_user_admin")));



CREATE POLICY "coupons_select_authenticated" ON "public"."coupons" FOR SELECT TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND (( SELECT "public"."is_user_admin"(( SELECT "auth"."uid"() AS "uid")) AS "is_user_admin") OR (("is_active" = true) AND (("valid_until" IS NULL) OR ("valid_until" > "now"()))))));



CREATE POLICY "coupons_service_role" ON "public"."coupons" TO "service_role" USING (true);



ALTER TABLE "public"."currency_rates" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "currency_rates_service_insert" ON "public"."currency_rates" FOR INSERT TO "service_role" WITH CHECK (true);



CREATE POLICY "currency_rates_tenant_read" ON "public"."currency_rates" FOR SELECT USING (("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")));



ALTER TABLE "public"."data_subject_requests" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."erp_sayac" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "erp_sayac_istemci_yasak" ON "public"."erp_sayac" AS RESTRICTIVE TO "anon", "authenticated" USING (false) WITH CHECK (false);



ALTER TABLE "public"."error_groups" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "error_groups_update_admin" ON "public"."error_groups" FOR UPDATE TO "authenticated" USING ("public"."is_admin_user"()) WITH CHECK ("public"."is_admin_user"());



ALTER TABLE "public"."firma_ayar" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "firma_ayar_degistir" ON "public"."firma_ayar" FOR UPDATE TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."erp_kiracim"() AS "erp_kiracim")) AND
CASE "alan"
    WHEN 'cari'::"text" THEN ( SELECT "public"."erp_yetki_k"('cari'::"text", 'ayar'::"text") AS "erp_yetki_k")
    WHEN 'teklif'::"text" THEN ( SELECT "public"."erp_yetki_k"('satis'::"text", 'ayar'::"text") AS "erp_yetki_k")
    WHEN 'stok'::"text" THEN ( SELECT "public"."erp_yetki_k"('stok'::"text", 'ayar'::"text") AS "erp_yetki_k")
    WHEN 'donem'::"text" THEN ( SELECT "public"."erp_yetki_k"('muhasebe'::"text", 'ayar'::"text") AS "erp_yetki_k")
    WHEN 'bildirim'::"text" THEN ( SELECT "public"."erp_eylem_k"('firma_ayar'::"text") AS "erp_eylem_k")
    WHEN 'gorunum'::"text" THEN ( SELECT "public"."erp_eylem_k"('firma_ayar'::"text") AS "erp_eylem_k")
    WHEN 'genel'::"text" THEN ( SELECT "public"."erp_eylem_k"('firma_ayar'::"text") AS "erp_eylem_k")
    WHEN 'firma'::"text" THEN ( SELECT "public"."erp_eylem_k"('firma_ayar'::"text") AS "erp_eylem_k")
    WHEN 'magaza'::"text" THEN ( SELECT "public"."erp_eylem_k"('firma_ayar'::"text") AS "erp_eylem_k")
    WHEN 'bayi'::"text" THEN ( SELECT "public"."erp_eylem_k"('firma_ayar'::"text") AS "erp_eylem_k")
    ELSE false
END)) WITH CHECK ((("tenant_id" = ( SELECT "public"."erp_kiracim"() AS "erp_kiracim")) AND
CASE "alan"
    WHEN 'cari'::"text" THEN ( SELECT "public"."erp_yetki_k"('cari'::"text", 'ayar'::"text") AS "erp_yetki_k")
    WHEN 'teklif'::"text" THEN ( SELECT "public"."erp_yetki_k"('satis'::"text", 'ayar'::"text") AS "erp_yetki_k")
    WHEN 'stok'::"text" THEN ( SELECT "public"."erp_yetki_k"('stok'::"text", 'ayar'::"text") AS "erp_yetki_k")
    WHEN 'donem'::"text" THEN ( SELECT "public"."erp_yetki_k"('muhasebe'::"text", 'ayar'::"text") AS "erp_yetki_k")
    WHEN 'bildirim'::"text" THEN ( SELECT "public"."erp_eylem_k"('firma_ayar'::"text") AS "erp_eylem_k")
    WHEN 'gorunum'::"text" THEN ( SELECT "public"."erp_eylem_k"('firma_ayar'::"text") AS "erp_eylem_k")
    WHEN 'genel'::"text" THEN ( SELECT "public"."erp_eylem_k"('firma_ayar'::"text") AS "erp_eylem_k")
    WHEN 'firma'::"text" THEN ( SELECT "public"."erp_eylem_k"('firma_ayar'::"text") AS "erp_eylem_k")
    WHEN 'magaza'::"text" THEN ( SELECT "public"."erp_eylem_k"('firma_ayar'::"text") AS "erp_eylem_k")
    WHEN 'bayi'::"text" THEN ( SELECT "public"."erp_eylem_k"('firma_ayar'::"text") AS "erp_eylem_k")
    ELSE false
END));



CREATE POLICY "firma_ayar_ekle" ON "public"."firma_ayar" FOR INSERT TO "authenticated" WITH CHECK ((("tenant_id" = ( SELECT "public"."erp_kiracim"() AS "erp_kiracim")) AND
CASE "alan"
    WHEN 'cari'::"text" THEN ( SELECT "public"."erp_yetki_k"('cari'::"text", 'ayar'::"text") AS "erp_yetki_k")
    WHEN 'teklif'::"text" THEN ( SELECT "public"."erp_yetki_k"('satis'::"text", 'ayar'::"text") AS "erp_yetki_k")
    WHEN 'stok'::"text" THEN ( SELECT "public"."erp_yetki_k"('stok'::"text", 'ayar'::"text") AS "erp_yetki_k")
    WHEN 'donem'::"text" THEN ( SELECT "public"."erp_yetki_k"('muhasebe'::"text", 'ayar'::"text") AS "erp_yetki_k")
    WHEN 'bildirim'::"text" THEN ( SELECT "public"."erp_eylem_k"('firma_ayar'::"text") AS "erp_eylem_k")
    WHEN 'gorunum'::"text" THEN ( SELECT "public"."erp_eylem_k"('firma_ayar'::"text") AS "erp_eylem_k")
    WHEN 'genel'::"text" THEN ( SELECT "public"."erp_eylem_k"('firma_ayar'::"text") AS "erp_eylem_k")
    WHEN 'firma'::"text" THEN ( SELECT "public"."erp_eylem_k"('firma_ayar'::"text") AS "erp_eylem_k")
    WHEN 'magaza'::"text" THEN ( SELECT "public"."erp_eylem_k"('firma_ayar'::"text") AS "erp_eylem_k")
    WHEN 'bayi'::"text" THEN ( SELECT "public"."erp_eylem_k"('firma_ayar'::"text") AS "erp_eylem_k")
    ELSE false
END));



CREATE POLICY "firma_ayar_okuma" ON "public"."firma_ayar" FOR SELECT TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."erp_kiracim"() AS "erp_kiracim")) AND
CASE "alan"
    WHEN 'cari'::"text" THEN ( SELECT "public"."erp_yetki_k"('cari'::"text", 'gor'::"text") AS "erp_yetki_k")
    WHEN 'teklif'::"text" THEN ( SELECT "public"."erp_yetki_k"('satis'::"text", 'gor'::"text") AS "erp_yetki_k")
    WHEN 'stok'::"text" THEN ( SELECT "public"."erp_yetki_k"('stok'::"text", 'gor'::"text") AS "erp_yetki_k")
    WHEN 'donem'::"text" THEN ( SELECT "public"."erp_yetki_k"('muhasebe'::"text", 'gor'::"text") AS "erp_yetki_k")
    WHEN 'bildirim'::"text" THEN ( SELECT "public"."erp_eylem_k"('gor'::"text") AS "erp_eylem_k")
    WHEN 'gorunum'::"text" THEN true
    WHEN 'genel'::"text" THEN true
    WHEN 'firma'::"text" THEN ( SELECT "public"."erp_eylem_k"('gor'::"text") AS "erp_eylem_k")
    WHEN 'magaza'::"text" THEN ( SELECT "public"."erp_eylem_k"('gor'::"text") AS "erp_eylem_k")
    WHEN 'bayi'::"text" THEN ( SELECT "public"."erp_yetki_k"('cari'::"text", 'gor'::"text") AS "erp_yetki_k")
    ELSE false
END));



ALTER TABLE "public"."goods_receipts" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "goods_receipts_admin_insert" ON "public"."goods_receipts" FOR INSERT TO "authenticated" WITH CHECK ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND (EXISTS ( SELECT 1
   FROM "public"."user_profiles" "up"
  WHERE (("up"."id" = ( SELECT "auth"."uid"() AS "uid")) AND (("up"."role")::"text" = ANY (ARRAY['super_admin'::"text", 'admin'::"text", 'moderator'::"text"])))))));



CREATE POLICY "goods_receipts_admin_select" ON "public"."goods_receipts" FOR SELECT TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND (EXISTS ( SELECT 1
   FROM "public"."user_profiles" "up"
  WHERE (("up"."id" = ( SELECT "auth"."uid"() AS "uid")) AND (("up"."role")::"text" = ANY (ARRAY['super_admin'::"text", 'admin'::"text", 'moderator'::"text"])))))));



ALTER TABLE "public"."icerik_yasal" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "icerik_yasal_okuma_yayinda" ON "public"."icerik_yasal" FOR SELECT TO "anon", "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ("durum" = 'yayinda'::"text")));



ALTER TABLE "public"."icerik_yazi" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."icerik_yazi_aile" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "icerik_yazi_aile_okuma_yayinda" ON "public"."icerik_yazi_aile" FOR SELECT TO "anon", "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ("durum" = 'yayinda'::"text") AND (EXISTS ( SELECT 1
   FROM "public"."katalog_aile" "p"
  WHERE (("p"."tenant_id" = "icerik_yazi_aile"."tenant_id") AND ("p"."id" = "icerik_yazi_aile"."aile_id") AND ("p"."durum" = 'yayinda'::"text")))) AND (EXISTS ( SELECT 1
   FROM "public"."icerik_yazi" "p"
  WHERE (("p"."tenant_id" = "icerik_yazi_aile"."tenant_id") AND ("p"."id" = "icerik_yazi_aile"."yazi_id") AND ("p"."durum" = 'yayinda'::"text"))))));



CREATE POLICY "icerik_yazi_okuma_yayinda" ON "public"."icerik_yazi" FOR SELECT TO "anon", "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ("durum" = 'yayinda'::"text")));



ALTER TABLE "public"."inventory_movements" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "inventory_movements_select_admin" ON "public"."inventory_movements" FOR SELECT TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_user_admin"(( SELECT "auth"."uid"() AS "uid")) AS "is_user_admin")));



CREATE POLICY "inventory_movements_service_role" ON "public"."inventory_movements" TO "service_role" USING (true);



ALTER TABLE "public"."inventory_settings" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "inventory_settings_select_all" ON "public"."inventory_settings" FOR SELECT TO "anon", "authenticated" USING (("tenant_id" = "public"."jwt_tenant_id"()));



CREATE POLICY "inventory_settings_service_role" ON "public"."inventory_settings" TO "service_role" USING (true);



CREATE POLICY "inventory_settings_update_admin" ON "public"."inventory_settings" FOR UPDATE TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_user_admin"(( SELECT "auth"."uid"() AS "uid")) AS "is_user_admin"))) WITH CHECK ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_user_admin"(( SELECT "auth"."uid"() AS "uid")) AS "is_user_admin")));



ALTER TABLE "public"."katalog_aile" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "katalog_aile_okuma_yayinda" ON "public"."katalog_aile" FOR SELECT TO "anon", "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ("durum" = 'yayinda'::"text") AND (EXISTS ( SELECT 1
   FROM "public"."katalog_kategori" "p"
  WHERE (("p"."tenant_id" = "katalog_aile"."tenant_id") AND ("p"."id" = "katalog_aile"."kategori_id") AND ("p"."durum" = 'yayinda'::"text")))) AND (EXISTS ( SELECT 1
   FROM "public"."katalog_marka" "p"
  WHERE (("p"."tenant_id" = "katalog_aile"."tenant_id") AND ("p"."id" = "katalog_aile"."marka_id") AND ("p"."durum" = 'yayinda'::"text")))) AND (("ust_aile_id" IS NULL) OR (EXISTS ( SELECT 1
   FROM "public"."katalog_ust_aile" "p"
  WHERE (("p"."tenant_id" = "katalog_aile"."tenant_id") AND ("p"."marka_id" = "katalog_aile"."marka_id") AND ("p"."id" = "katalog_aile"."ust_aile_id") AND ("p"."durum" = 'yayinda'::"text")))))));



CREATE POLICY "katalog_aile_okuma_yonetici" ON "public"."katalog_aile" FOR SELECT TO "authenticated" USING ((( SELECT "public"."is_admin_user"() AS "is_admin_user") AND ("tenant_id" = ( SELECT "public"."panel_yonetici_kiracisi"() AS "panel_yonetici_kiracisi"))));



ALTER TABLE "public"."katalog_aile_uygulama" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "katalog_aile_uygulama_okuma_yayinda" ON "public"."katalog_aile_uygulama" FOR SELECT TO "anon", "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ("durum" = 'yayinda'::"text") AND (EXISTS ( SELECT 1
   FROM "public"."katalog_aile" "p"
  WHERE (("p"."tenant_id" = "katalog_aile_uygulama"."tenant_id") AND ("p"."id" = "katalog_aile_uygulama"."aile_id") AND ("p"."durum" = 'yayinda'::"text")))) AND (EXISTS ( SELECT 1
   FROM "public"."uygulama_alani" "p"
  WHERE (("p"."tenant_id" = "katalog_aile_uygulama"."tenant_id") AND ("p"."id" = "katalog_aile_uygulama"."alan_id") AND ("p"."durum" = 'yayinda'::"text"))))));



ALTER TABLE "public"."katalog_fiyat_listesi" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "katalog_fiyat_listesi_okuma_yonetici" ON "public"."katalog_fiyat_listesi" FOR SELECT TO "authenticated" USING ((( SELECT "public"."is_admin_user"() AS "is_admin_user") AND ("tenant_id" = ( SELECT "public"."panel_yonetici_kiracisi"() AS "panel_yonetici_kiracisi"))));



ALTER TABLE "public"."katalog_kategori" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."katalog_kategori_aile_baglanti" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "katalog_kategori_aile_baglanti_okuma_yayinda" ON "public"."katalog_kategori_aile_baglanti" FOR SELECT TO "anon", "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ("durum" = 'yayinda'::"text") AND (EXISTS ( SELECT 1
   FROM "public"."katalog_aile" "p"
  WHERE (("p"."tenant_id" = "katalog_kategori_aile_baglanti"."tenant_id") AND ("p"."id" = "katalog_kategori_aile_baglanti"."aile_id") AND ("p"."durum" = 'yayinda'::"text")))) AND (EXISTS ( SELECT 1
   FROM "public"."katalog_kategori" "p"
  WHERE (("p"."tenant_id" = "katalog_kategori_aile_baglanti"."tenant_id") AND ("p"."id" = "katalog_kategori_aile_baglanti"."kategori_id") AND ("p"."durum" = 'yayinda'::"text"))))));



ALTER TABLE "public"."katalog_kategori_baglanti" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "katalog_kategori_baglanti_okuma_yayinda" ON "public"."katalog_kategori_baglanti" FOR SELECT TO "anon", "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ("durum" = 'yayinda'::"text") AND (EXISTS ( SELECT 1
   FROM "public"."katalog_kategori" "p"
  WHERE (("p"."tenant_id" = "katalog_kategori_baglanti"."tenant_id") AND ("p"."id" = "katalog_kategori_baglanti"."ebeveyn_id") AND ("p"."durum" = 'yayinda'::"text")))) AND (EXISTS ( SELECT 1
   FROM "public"."katalog_kategori" "p"
  WHERE (("p"."tenant_id" = "katalog_kategori_baglanti"."tenant_id") AND ("p"."id" = "katalog_kategori_baglanti"."kategori_id") AND ("p"."durum" = 'yayinda'::"text"))))));



CREATE POLICY "katalog_kategori_okuma_yayinda" ON "public"."katalog_kategori" FOR SELECT TO "anon", "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ("durum" = 'yayinda'::"text")));



ALTER TABLE "public"."katalog_kategori_sss" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "katalog_kategori_sss_okuma_yayinda" ON "public"."katalog_kategori_sss" FOR SELECT TO "anon", "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ("durum" = 'yayinda'::"text") AND (EXISTS ( SELECT 1
   FROM "public"."katalog_kategori" "p"
  WHERE (("p"."tenant_id" = "katalog_kategori_sss"."tenant_id") AND ("p"."id" = "katalog_kategori_sss"."kategori_id") AND ("p"."durum" = 'yayinda'::"text"))))));



ALTER TABLE "public"."katalog_marka" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "katalog_marka_okuma_yayinda" ON "public"."katalog_marka" FOR SELECT TO "anon", "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ("durum" = 'yayinda'::"text")));



CREATE POLICY "katalog_marka_okuma_yonetici" ON "public"."katalog_marka" FOR SELECT TO "authenticated" USING ((( SELECT "public"."is_admin_user"() AS "is_admin_user") AND ("tenant_id" = ( SELECT "public"."panel_yonetici_kiracisi"() AS "panel_yonetici_kiracisi"))));



ALTER TABLE "public"."katalog_model" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."katalog_model_fiyat" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "katalog_model_fiyat_okuma_yonetici" ON "public"."katalog_model_fiyat" FOR SELECT TO "authenticated" USING ((( SELECT "public"."is_admin_user"() AS "is_admin_user") AND ("tenant_id" = ( SELECT "public"."panel_yonetici_kiracisi"() AS "panel_yonetici_kiracisi"))));



ALTER TABLE "public"."katalog_model_gorsel" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "katalog_model_gorsel_okuma_yayinda" ON "public"."katalog_model_gorsel" FOR SELECT TO "anon", "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ("durum" = 'yayinda'::"text") AND (EXISTS ( SELECT 1
   FROM "public"."katalog_model" "p"
  WHERE (("p"."tenant_id" = "katalog_model_gorsel"."tenant_id") AND ("p"."id" = "katalog_model_gorsel"."model_id") AND ("p"."durum" = 'yayinda'::"text"))))));



CREATE POLICY "katalog_model_gorsel_okuma_yonetici" ON "public"."katalog_model_gorsel" FOR SELECT TO "authenticated" USING ((( SELECT "public"."is_admin_user"() AS "is_admin_user") AND ("tenant_id" = ( SELECT "public"."panel_yonetici_kiracisi"() AS "panel_yonetici_kiracisi"))));



ALTER TABLE "public"."katalog_model_kademe" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "katalog_model_kademe_okuma_yayinda" ON "public"."katalog_model_kademe" FOR SELECT TO "anon", "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ("durum" = 'yayinda'::"text") AND (EXISTS ( SELECT 1
   FROM "public"."katalog_model" "p"
  WHERE (("p"."tenant_id" = "katalog_model_kademe"."tenant_id") AND ("p"."id" = "katalog_model_kademe"."model_id") AND ("p"."durum" = 'yayinda'::"text"))))));



CREATE POLICY "katalog_model_okuma_yayinda" ON "public"."katalog_model" FOR SELECT TO "anon", "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ("durum" = 'yayinda'::"text") AND (EXISTS ( SELECT 1
   FROM "public"."katalog_aile" "p"
  WHERE (("p"."tenant_id" = "katalog_model"."tenant_id") AND ("p"."id" = "katalog_model"."aile_id") AND ("p"."durum" = 'yayinda'::"text"))))));



CREATE POLICY "katalog_model_okuma_yonetici" ON "public"."katalog_model" FOR SELECT TO "authenticated" USING ((( SELECT "public"."is_admin_user"() AS "is_admin_user") AND ("tenant_id" = ( SELECT "public"."panel_yonetici_kiracisi"() AS "panel_yonetici_kiracisi"))));



ALTER TABLE "public"."katalog_model_stok" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "katalog_model_stok_okuma_yonetici" ON "public"."katalog_model_stok" FOR SELECT TO "authenticated" USING ((( SELECT "public"."is_admin_user"() AS "is_admin_user") AND ("tenant_id" = ( SELECT "public"."panel_yonetici_kiracisi"() AS "panel_yonetici_kiracisi"))));



ALTER TABLE "public"."katalog_ozellik" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."katalog_ozellik_deger" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "katalog_ozellik_deger_okuma_yayinda" ON "public"."katalog_ozellik_deger" FOR SELECT TO "anon", "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ("durum" = 'yayinda'::"text") AND (EXISTS ( SELECT 1
   FROM "public"."katalog_ozellik" "p"
  WHERE (("p"."tenant_id" = "katalog_ozellik_deger"."tenant_id") AND ("p"."id" = "katalog_ozellik_deger"."ozellik_id") AND ("p"."durum" = 'yayinda'::"text"))))));



CREATE POLICY "katalog_ozellik_deger_okuma_yonetici" ON "public"."katalog_ozellik_deger" FOR SELECT TO "authenticated" USING ((( SELECT "public"."is_admin_user"() AS "is_admin_user") AND ("tenant_id" = ( SELECT "public"."panel_yonetici_kiracisi"() AS "panel_yonetici_kiracisi"))));



ALTER TABLE "public"."katalog_ozellik_grup" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "katalog_ozellik_grup_okuma_yayinda" ON "public"."katalog_ozellik_grup" FOR SELECT TO "anon", "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ("durum" = 'yayinda'::"text")));



CREATE POLICY "katalog_ozellik_grup_okuma_yonetici" ON "public"."katalog_ozellik_grup" FOR SELECT TO "authenticated" USING ((( SELECT "public"."is_admin_user"() AS "is_admin_user") AND ("tenant_id" = ( SELECT "public"."panel_yonetici_kiracisi"() AS "panel_yonetici_kiracisi"))));



CREATE POLICY "katalog_ozellik_okuma_yayinda" ON "public"."katalog_ozellik" FOR SELECT TO "anon", "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ("durum" = 'yayinda'::"text") AND (EXISTS ( SELECT 1
   FROM "public"."katalog_ozellik_grup" "p"
  WHERE (("p"."tenant_id" = "katalog_ozellik"."tenant_id") AND ("p"."kod" = "katalog_ozellik"."grup") AND ("p"."durum" = 'yayinda'::"text"))))));



CREATE POLICY "katalog_ozellik_okuma_yonetici" ON "public"."katalog_ozellik" FOR SELECT TO "authenticated" USING ((( SELECT "public"."is_admin_user"() AS "is_admin_user") AND ("tenant_id" = ( SELECT "public"."panel_yonetici_kiracisi"() AS "panel_yonetici_kiracisi"))));



ALTER TABLE "public"."katalog_tazeleme_kuyrugu" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."katalog_ust_aile" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "katalog_ust_aile_okuma_yayinda" ON "public"."katalog_ust_aile" FOR SELECT TO "anon", "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ("durum" = 'yayinda'::"text") AND (EXISTS ( SELECT 1
   FROM "public"."katalog_marka" "p"
  WHERE (("p"."tenant_id" = "katalog_ust_aile"."tenant_id") AND ("p"."id" = "katalog_ust_aile"."marka_id") AND ("p"."durum" = 'yayinda'::"text"))))));



ALTER TABLE "public"."kullanici_riza" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."kullanici_rol" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "kullanici_rol_okuma" ON "public"."kullanici_rol" FOR SELECT TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."erp_kiracim"() AS "erp_kiracim")) AND (("kullanici_id" = ( SELECT "auth"."uid"() AS "uid")) OR ( SELECT "public"."erp_eylem_k"('kullanici'::"text") AS "erp_eylem_k"))));



ALTER TABLE "public"."kullanici_tercih" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "kullanici_tercih_sahibi" ON "public"."kullanici_tercih" TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."erp_kiracim"() AS "erp_kiracim")) AND ("kullanici_id" = ( SELECT "auth"."uid"() AS "uid")))) WITH CHECK ((("tenant_id" = ( SELECT "public"."erp_kiracim"() AS "erp_kiracim")) AND ("kullanici_id" = ( SELECT "auth"."uid"() AS "uid"))));



CREATE POLICY "merged_category_mapping_rules_service_role_select" ON "public"."category_mapping_rules" FOR SELECT TO "service_role" USING ((true OR true));



CREATE POLICY "merged_client_errors_service_role_select" ON "public"."client_errors" FOR SELECT TO "service_role" USING ((true OR true));



CREATE POLICY "merged_order_email_events_service_role_select" ON "public"."order_email_events" FOR SELECT TO "service_role" USING ((true OR true));



CREATE POLICY "merged_payment_transactions_service_role_select" ON "public"."payment_transactions" FOR SELECT TO "service_role" USING ((true OR true));



CREATE POLICY "merged_shopping_carts_service_role_select" ON "public"."shopping_carts" FOR SELECT TO "service_role" USING ((true OR true OR true OR true OR true OR true OR true OR true OR true OR true OR true OR true OR true OR true OR true OR true OR true OR true OR true OR true OR true OR true OR true OR true OR true OR true OR true OR true OR true OR true));



ALTER TABLE "public"."misafir_sepet" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."order_attachments" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "order_attachments_admin_delete" ON "public"."order_attachments" FOR DELETE TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_user_admin"(( SELECT "auth"."uid"() AS "uid")) AS "is_user_admin")));



CREATE POLICY "order_attachments_admin_insert" ON "public"."order_attachments" FOR INSERT TO "authenticated" WITH CHECK ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_user_admin"(( SELECT "auth"."uid"() AS "uid")) AS "is_user_admin")));



CREATE POLICY "order_attachments_admin_update" ON "public"."order_attachments" FOR UPDATE TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_user_admin"(( SELECT "auth"."uid"() AS "uid")) AS "is_user_admin"))) WITH CHECK ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_user_admin"(( SELECT "auth"."uid"() AS "uid")) AS "is_user_admin")));



CREATE POLICY "order_attachments_select_authenticated" ON "public"."order_attachments" FOR SELECT TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND (( SELECT "public"."is_user_admin"(( SELECT "auth"."uid"() AS "uid")) AS "is_user_admin") OR ((NOT "is_internal") AND ("order_id" IN ( SELECT "venthub_orders"."id"
   FROM "public"."venthub_orders"
  WHERE (("venthub_orders"."user_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("venthub_orders"."tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")))))))));



CREATE POLICY "order_attachments_service_role" ON "public"."order_attachments" TO "service_role" USING (true);



ALTER TABLE "public"."order_email_events" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."order_invoices" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "order_invoices_admin_insert" ON "public"."order_invoices" FOR INSERT WITH CHECK ("public"."is_admin_user"());



CREATE POLICY "order_invoices_admin_select" ON "public"."order_invoices" FOR SELECT USING ("public"."is_admin_user"());



ALTER TABLE "public"."order_notes" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "order_notes_admin_delete" ON "public"."order_notes" FOR DELETE TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_user_admin"(( SELECT "auth"."uid"() AS "uid")) AS "is_user_admin")));



CREATE POLICY "order_notes_admin_insert" ON "public"."order_notes" FOR INSERT TO "authenticated" WITH CHECK ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_user_admin"(( SELECT "auth"."uid"() AS "uid")) AS "is_user_admin")));



CREATE POLICY "order_notes_admin_update" ON "public"."order_notes" FOR UPDATE TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_user_admin"(( SELECT "auth"."uid"() AS "uid")) AS "is_user_admin"))) WITH CHECK ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_user_admin"(( SELECT "auth"."uid"() AS "uid")) AS "is_user_admin")));



CREATE POLICY "order_notes_select_authenticated" ON "public"."order_notes" FOR SELECT TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND (( SELECT "public"."is_user_admin"(( SELECT "auth"."uid"() AS "uid")) AS "is_user_admin") OR ((NOT "is_internal") AND ("order_id" IN ( SELECT "venthub_orders"."id"
   FROM "public"."venthub_orders"
  WHERE (("venthub_orders"."user_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("venthub_orders"."tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")))))))));



CREATE POLICY "order_notes_service_role" ON "public"."order_notes" TO "service_role" USING (true);



ALTER TABLE "public"."order_number_counters" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "order_number_counters_deny_all" ON "public"."order_number_counters" AS RESTRICTIVE TO "anon", "authenticated" USING (false) WITH CHECK (false);



ALTER TABLE "public"."order_refund_events" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "order_refund_events_admin_select" ON "public"."order_refund_events" FOR SELECT TO "authenticated" USING ((("tenant_id" = "public"."jwt_tenant_id"()) AND "public"."is_admin_user"()));



CREATE POLICY "order_refund_events_service_role" ON "public"."order_refund_events" TO "service_role" USING (true);



CREATE POLICY "orders_delete_policy" ON "public"."venthub_orders" FOR DELETE TO "authenticated" USING ((("tenant_id" = "public"."jwt_tenant_id"()) AND ( SELECT "public"."is_admin_user"() AS "is_admin_user")));



CREATE POLICY "orders_insert_policy" ON "public"."venthub_orders" FOR INSERT TO "authenticated" WITH CHECK ((("tenant_id" = "public"."jwt_tenant_id"()) AND (("user_id" = ( SELECT "auth"."uid"() AS "uid")) OR ( SELECT "public"."is_admin_user"() AS "is_admin_user"))));



CREATE POLICY "orders_select_policy" ON "public"."venthub_orders" FOR SELECT TO "authenticated" USING ((("tenant_id" = "public"."jwt_tenant_id"()) AND (("user_id" = ( SELECT "auth"."uid"() AS "uid")) OR ( SELECT "public"."is_admin_user"() AS "is_admin_user"))));



CREATE POLICY "orders_service_role" ON "public"."venthub_orders" TO "service_role" USING (true);



CREATE POLICY "orders_update_policy" ON "public"."venthub_orders" FOR UPDATE TO "authenticated" USING ((("tenant_id" = "public"."jwt_tenant_id"()) AND (("user_id" = ( SELECT "auth"."uid"() AS "uid")) OR ( SELECT "public"."is_admin_user"() AS "is_admin_user")))) WITH CHECK ((("tenant_id" = "public"."jwt_tenant_id"()) AND (("user_id" = ( SELECT "auth"."uid"() AS "uid")) OR ( SELECT "public"."is_admin_user"() AS "is_admin_user"))));



ALTER TABLE "public"."organizations" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "p_dsr_admin_delete" ON "public"."data_subject_requests" FOR DELETE TO "authenticated" USING (( SELECT "public"."is_admin_user"() AS "is_admin_user"));



CREATE POLICY "p_dsr_admin_update" ON "public"."data_subject_requests" FOR UPDATE TO "authenticated" USING (( SELECT "public"."is_admin_user"() AS "is_admin_user")) WITH CHECK (( SELECT "public"."is_admin_user"() AS "is_admin_user"));



CREATE POLICY "p_dsr_insert" ON "public"."data_subject_requests" FOR INSERT TO "authenticated" WITH CHECK ((( SELECT "public"."is_admin_user"() AS "is_admin_user") OR (("user_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("applicant_email" = (( SELECT "auth"."jwt"() AS "jwt") ->> 'email'::"text")) AND ("status" = 'received'::"text") AND ("due_at" = ("received_at" + '30 days'::interval)) AND ("outcome" IS NULL) AND ("completed_at" IS NULL) AND ("identity_verified_at" IS NULL) AND ("handled_by" IS NULL) AND ("retained_data_note" IS NULL) AND ("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")))));



COMMENT ON POLICY "p_dsr_insert" ON "public"."data_subject_requests" IS 'Veri sahibi kendi talebini acar. Kimlik tevsiki: applicant_email = JWT email (Teblig m.5). Surec alanlari (status/due_at/outcome/completed_at/identity_verified_at/handled_by/retained_data_note) with check ile DB default''una PIN''lidir -- kolon-GRANT ile DEGIL, cunku tablo-duzeyi grant kolon grant''ini gecersiz kilar. UPDATE politikasi yok.';



CREATE POLICY "p_dsr_select" ON "public"."data_subject_requests" FOR SELECT TO "authenticated" USING ((( SELECT "public"."is_admin_user"() AS "is_admin_user") OR ("user_id" = ( SELECT "auth"."uid"() AS "uid"))));



COMMENT ON POLICY "p_dsr_select" ON "public"."data_subject_requests" IS 'Veri sahibi yalnız kendi talebini görür; süreci ve 30 günlük son tarihi izleyebilir. Yönetici (is_admin_user) tümünü görür.';



ALTER TABLE "public"."payment_transactions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."price_lists" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "price_lists_admin_delete" ON "public"."price_lists" FOR DELETE TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_user_admin"(( SELECT "auth"."uid"() AS "uid")) AS "is_user_admin")));



CREATE POLICY "price_lists_admin_insert" ON "public"."price_lists" FOR INSERT TO "authenticated" WITH CHECK ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_user_admin"(( SELECT "auth"."uid"() AS "uid")) AS "is_user_admin")));



CREATE POLICY "price_lists_admin_update" ON "public"."price_lists" FOR UPDATE TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_user_admin"(( SELECT "auth"."uid"() AS "uid")) AS "is_user_admin"))) WITH CHECK ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_user_admin"(( SELECT "auth"."uid"() AS "uid")) AS "is_user_admin")));



CREATE POLICY "price_lists_select_anon" ON "public"."price_lists" FOR SELECT TO "anon" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ("is_active" = true)));



CREATE POLICY "price_lists_select_authenticated" ON "public"."price_lists" FOR SELECT TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND (( SELECT "public"."is_user_admin"(( SELECT "auth"."uid"() AS "uid")) AS "is_user_admin") OR ("is_active" = true))));



CREATE POLICY "price_lists_service_role" ON "public"."price_lists" TO "service_role" USING (true);



ALTER TABLE "public"."pricing_policy" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "pricing_policy_admin_delete" ON "public"."pricing_policy" FOR DELETE TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND (EXISTS ( SELECT 1
   FROM "public"."user_profiles" "up"
  WHERE (("up"."id" = ( SELECT "auth"."uid"() AS "uid")) AND (("up"."role")::"text" = ANY (ARRAY['super_admin'::"text", 'admin'::"text", 'moderator'::"text"])))))));



CREATE POLICY "pricing_policy_admin_insert" ON "public"."pricing_policy" FOR INSERT TO "authenticated" WITH CHECK ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND (EXISTS ( SELECT 1
   FROM "public"."user_profiles" "up"
  WHERE (("up"."id" = ( SELECT "auth"."uid"() AS "uid")) AND (("up"."role")::"text" = ANY (ARRAY['super_admin'::"text", 'admin'::"text", 'moderator'::"text"])))))));



CREATE POLICY "pricing_policy_admin_select" ON "public"."pricing_policy" FOR SELECT TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND (EXISTS ( SELECT 1
   FROM "public"."user_profiles" "up"
  WHERE (("up"."id" = ( SELECT "auth"."uid"() AS "uid")) AND (("up"."role")::"text" = ANY (ARRAY['super_admin'::"text", 'admin'::"text", 'moderator'::"text"])))))));



CREATE POLICY "pricing_policy_admin_update" ON "public"."pricing_policy" FOR UPDATE TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND (EXISTS ( SELECT 1
   FROM "public"."user_profiles" "up"
  WHERE (("up"."id" = ( SELECT "auth"."uid"() AS "uid")) AND (("up"."role")::"text" = ANY (ARRAY['super_admin'::"text", 'admin'::"text", 'moderator'::"text"]))))))) WITH CHECK ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND (EXISTS ( SELECT 1
   FROM "public"."user_profiles" "up"
  WHERE (("up"."id" = ( SELECT "auth"."uid"() AS "uid")) AND (("up"."role")::"text" = ANY (ARRAY['super_admin'::"text", 'admin'::"text", 'moderator'::"text"])))))));



ALTER TABLE "public"."pricing_rule" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "pricing_rule_admin_delete" ON "public"."pricing_rule" FOR DELETE TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_admin_user"() AS "is_admin_user")));



CREATE POLICY "pricing_rule_admin_insert" ON "public"."pricing_rule" FOR INSERT TO "authenticated" WITH CHECK ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_admin_user"() AS "is_admin_user")));



CREATE POLICY "pricing_rule_admin_select" ON "public"."pricing_rule" FOR SELECT TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_admin_user"() AS "is_admin_user")));



CREATE POLICY "pricing_rule_admin_update" ON "public"."pricing_rule" FOR UPDATE TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_admin_user"() AS "is_admin_user"))) WITH CHECK ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_admin_user"() AS "is_admin_user")));



CREATE POLICY "prod_admin_delete_opt" ON "public"."products" FOR DELETE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."user_profiles"
  WHERE (("user_profiles"."id" = ( SELECT "auth"."uid"() AS "uid")) AND (("user_profiles"."role")::"text" = ANY (ARRAY[('admin'::character varying)::"text", ('super_admin'::character varying)::"text", ('moderator'::character varying)::"text"]))))));



CREATE POLICY "prod_admin_insert_opt" ON "public"."products" FOR INSERT TO "authenticated" WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."user_profiles"
  WHERE (("user_profiles"."id" = ( SELECT "auth"."uid"() AS "uid")) AND (("user_profiles"."role")::"text" = ANY (ARRAY[('admin'::character varying)::"text", ('super_admin'::character varying)::"text", ('moderator'::character varying)::"text"]))))));



CREATE POLICY "prod_admin_update_opt" ON "public"."products" FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."user_profiles"
  WHERE (("user_profiles"."id" = ( SELECT "auth"."uid"() AS "uid")) AND (("user_profiles"."role")::"text" = ANY (ARRAY[('admin'::character varying)::"text", ('super_admin'::character varying)::"text", ('moderator'::character varying)::"text"])))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."user_profiles"
  WHERE (("user_profiles"."id" = ( SELECT "auth"."uid"() AS "uid")) AND (("user_profiles"."role")::"text" = ANY (ARRAY[('admin'::character varying)::"text", ('super_admin'::character varying)::"text", ('moderator'::character varying)::"text"]))))));



CREATE POLICY "prod_public_read_opt" ON "public"."products" FOR SELECT USING (("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")));



ALTER TABLE "public"."product_authorities" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."product_costs" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "product_costs_admin_select" ON "public"."product_costs" FOR SELECT TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_admin_user"() AS "is_admin_user")));



ALTER TABLE "public"."product_families" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "product_families_admin_delete" ON "public"."product_families" FOR DELETE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."user_profiles" "up"
  WHERE (("up"."id" = ( SELECT "auth"."uid"() AS "uid")) AND (("up"."role")::"text" = ANY (ARRAY[('admin'::character varying)::"text", ('super_admin'::character varying)::"text"]))))));



CREATE POLICY "product_families_admin_insert" ON "public"."product_families" FOR INSERT TO "authenticated" WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."user_profiles" "up"
  WHERE (("up"."id" = ( SELECT "auth"."uid"() AS "uid")) AND (("up"."role")::"text" = ANY (ARRAY[('admin'::character varying)::"text", ('super_admin'::character varying)::"text"]))))));



CREATE POLICY "product_families_admin_update" ON "public"."product_families" FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."user_profiles" "up"
  WHERE (("up"."id" = ( SELECT "auth"."uid"() AS "uid")) AND (("up"."role")::"text" = ANY (ARRAY[('admin'::character varying)::"text", ('super_admin'::character varying)::"text"])))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."user_profiles" "up"
  WHERE (("up"."id" = ( SELECT "auth"."uid"() AS "uid")) AND (("up"."role")::"text" = ANY (ARRAY[('admin'::character varying)::"text", ('super_admin'::character varying)::"text"]))))));



CREATE POLICY "product_families_select_anon" ON "public"."product_families" FOR SELECT TO "anon" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ("deleted_at" IS NULL)));



CREATE POLICY "product_families_select_authenticated" ON "public"."product_families" FOR SELECT TO "authenticated" USING (((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ("deleted_at" IS NULL)) OR (EXISTS ( SELECT 1
   FROM "public"."user_profiles" "up"
  WHERE (("up"."id" = ( SELECT "auth"."uid"() AS "uid")) AND (("up"."role")::"text" = ANY (ARRAY[('admin'::character varying)::"text", ('super_admin'::character varying)::"text"])))))));



ALTER TABLE "public"."product_images" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "product_images_select_all" ON "public"."product_images" FOR SELECT USING (("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")));



CREATE POLICY "product_images_update_admin" ON "public"."product_images" FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."user_profiles"
  WHERE (("user_profiles"."id" = ( SELECT "auth"."uid"() AS "uid")) AND (("user_profiles"."role")::"text" = ANY (ARRAY[('admin'::character varying)::"text", ('super_admin'::character varying)::"text"])))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."user_profiles"
  WHERE (("user_profiles"."id" = ( SELECT "auth"."uid"() AS "uid")) AND (("user_profiles"."role")::"text" = ANY (ARRAY[('admin'::character varying)::"text", ('super_admin'::character varying)::"text"]))))));



ALTER TABLE "public"."product_prices" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "product_prices_admin_delete" ON "public"."product_prices" FOR DELETE TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_user_admin"(( SELECT "auth"."uid"() AS "uid")) AS "is_user_admin")));



CREATE POLICY "product_prices_admin_insert" ON "public"."product_prices" FOR INSERT TO "authenticated" WITH CHECK ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_user_admin"(( SELECT "auth"."uid"() AS "uid")) AS "is_user_admin")));



CREATE POLICY "product_prices_admin_update" ON "public"."product_prices" FOR UPDATE TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_user_admin"(( SELECT "auth"."uid"() AS "uid")) AS "is_user_admin"))) WITH CHECK ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_user_admin"(( SELECT "auth"."uid"() AS "uid")) AS "is_user_admin")));



CREATE POLICY "product_prices_select_anon" ON "public"."product_prices" FOR SELECT TO "anon" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ("is_active" = true) AND ("price_list_id" IN ( SELECT "pl"."id"
   FROM "public"."price_lists" "pl"
  WHERE (("pl"."user_type")::"text" = 'individual'::"text")))));



CREATE POLICY "product_prices_select_authenticated" ON "public"."product_prices" FOR SELECT TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND (( SELECT "public"."is_user_admin"(( SELECT "auth"."uid"() AS "uid")) AS "is_user_admin") OR (("is_active" = true) AND ("price_list_id" IN ( SELECT "pl"."id"
   FROM "public"."price_lists" "pl"
  WHERE ((("pl"."user_type")::"text" = 'individual'::"text") OR (("pl"."user_type")::"text" = ( SELECT "public"."jwt_price_segment"() AS "jwt_price_segment")))))))));



CREATE POLICY "product_prices_service_role" ON "public"."product_prices" TO "service_role" USING (true);



ALTER TABLE "public"."product_search_index" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "product_search_index_tenant_read" ON "public"."product_search_index" FOR SELECT USING (("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")));



ALTER TABLE "public"."products" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."proje" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "proje_degistir" ON "public"."proje" FOR UPDATE TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."erp_kiracim"() AS "erp_kiracim")) AND ( SELECT "public"."erp_yetki_k"('satis'::"text", 'degistir'::"text") AS "erp_yetki_k"))) WITH CHECK ((("tenant_id" = ( SELECT "public"."erp_kiracim"() AS "erp_kiracim")) AND ( SELECT "public"."erp_yetki_k"('satis'::"text", 'degistir'::"text") AS "erp_yetki_k")));



CREATE POLICY "proje_ekle" ON "public"."proje" FOR INSERT TO "authenticated" WITH CHECK ((("tenant_id" = ( SELECT "public"."erp_kiracim"() AS "erp_kiracim")) AND ( SELECT "public"."erp_yetki_k"('satis'::"text", 'ekle'::"text") AS "erp_yetki_k")));



CREATE POLICY "proje_okuma" ON "public"."proje" FOR SELECT TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."erp_kiracim"() AS "erp_kiracim")) AND ( SELECT "public"."erp_yetki_k"('satis'::"text", 'gor'::"text") AS "erp_yetki_k")));



ALTER TABLE "public"."proje_yer" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "proje_yer_ekle" ON "public"."proje_yer" FOR INSERT TO "authenticated" WITH CHECK ((("tenant_id" = ( SELECT "public"."erp_kiracim"() AS "erp_kiracim")) AND ( SELECT "public"."erp_yetki_k"('satis'::"text", 'ekle'::"text") AS "erp_yetki_k")));



CREATE POLICY "proje_yer_okuma" ON "public"."proje_yer" FOR SELECT TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."erp_kiracim"() AS "erp_kiracim")) AND ( SELECT "public"."erp_yetki_k"('satis'::"text", 'gor'::"text") AS "erp_yetki_k")));



CREATE POLICY "proje_yer_sil" ON "public"."proje_yer" FOR DELETE TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."erp_kiracim"() AS "erp_kiracim")) AND ( SELECT "public"."erp_yetki_k"('satis'::"text", 'degistir'::"text") AS "erp_yetki_k")));



ALTER TABLE "public"."project_items" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."purchase_order_items" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "purchase_order_items_admin_delete" ON "public"."purchase_order_items" FOR DELETE TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_admin_user"() AS "is_admin_user")));



CREATE POLICY "purchase_order_items_admin_insert" ON "public"."purchase_order_items" FOR INSERT TO "authenticated" WITH CHECK ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_admin_user"() AS "is_admin_user")));



CREATE POLICY "purchase_order_items_admin_select" ON "public"."purchase_order_items" FOR SELECT TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_admin_user"() AS "is_admin_user")));



CREATE POLICY "purchase_order_items_admin_update" ON "public"."purchase_order_items" FOR UPDATE TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_admin_user"() AS "is_admin_user"))) WITH CHECK ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_admin_user"() AS "is_admin_user")));



ALTER TABLE "public"."purchase_orders" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "purchase_orders_admin_delete" ON "public"."purchase_orders" FOR DELETE TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_admin_user"() AS "is_admin_user")));



CREATE POLICY "purchase_orders_admin_insert" ON "public"."purchase_orders" FOR INSERT TO "authenticated" WITH CHECK ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_admin_user"() AS "is_admin_user")));



CREATE POLICY "purchase_orders_admin_select" ON "public"."purchase_orders" FOR SELECT TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_admin_user"() AS "is_admin_user")));



CREATE POLICY "purchase_orders_admin_update" ON "public"."purchase_orders" FOR UPDATE TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_admin_user"() AS "is_admin_user"))) WITH CHECK ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_admin_user"() AS "is_admin_user")));



ALTER TABLE "public"."quote_email_events" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "quote_email_events_admin_read" ON "public"."quote_email_events" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."user_profiles" "up"
  WHERE (("up"."id" = ( SELECT "auth"."uid"() AS "uid")) AND (("up"."role")::"text" = ANY (ARRAY[('admin'::character varying)::"text", ('super_admin'::character varying)::"text"]))))));



CREATE POLICY "quote_items_insert" ON "public"."venthub_quote_items" FOR INSERT TO "authenticated" WITH CHECK ((("tenant_id" = "public"."jwt_tenant_id"()) AND ((( SELECT "public"."is_admin_user"() AS "is_admin_user") AND (EXISTS ( SELECT 1
   FROM "public"."venthub_quotes" "q"
  WHERE (("q"."id" = "venthub_quote_items"."quote_id") AND ("q"."tenant_id" = "public"."jwt_tenant_id"()) AND ("q"."status" = 'draft'::"text"))))) OR (EXISTS ( SELECT 1
   FROM "public"."venthub_quotes" "q"
  WHERE (("q"."id" = "venthub_quote_items"."quote_id") AND ("q"."user_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("q"."status" = 'requested'::"text")))))));



CREATE POLICY "quote_items_select_own_or_admin" ON "public"."venthub_quote_items" FOR SELECT TO "authenticated" USING ((("tenant_id" = "public"."jwt_tenant_id"()) AND (EXISTS ( SELECT 1
   FROM "public"."venthub_quotes" "q"
  WHERE (("q"."id" = "venthub_quote_items"."quote_id") AND (("q"."user_id" = ( SELECT "auth"."uid"() AS "uid")) OR ( SELECT "public"."is_admin_user"() AS "is_admin_user")))))));



CREATE POLICY "quote_items_update_admin" ON "public"."venthub_quote_items" FOR UPDATE TO "authenticated" USING ((("tenant_id" = "public"."jwt_tenant_id"()) AND ( SELECT "public"."is_admin_user"() AS "is_admin_user"))) WITH CHECK ((("tenant_id" = "public"."jwt_tenant_id"()) AND ( SELECT "public"."is_admin_user"() AS "is_admin_user")));



ALTER TABLE "public"."quote_number_counters" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "quote_number_counters_deny_all" ON "public"."quote_number_counters" AS RESTRICTIVE TO "anon", "authenticated" USING (false) WITH CHECK (false);



CREATE POLICY "quotes_insert" ON "public"."venthub_quotes" FOR INSERT TO "authenticated" WITH CHECK ((("tenant_id" = "public"."jwt_tenant_id"()) AND ((( SELECT "public"."is_admin_user"() AS "is_admin_user") AND ("status" = 'draft'::"text")) OR (("user_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("status" = 'requested'::"text")))));



CREATE POLICY "quotes_select_own_or_admin" ON "public"."venthub_quotes" FOR SELECT TO "authenticated" USING ((("tenant_id" = "public"."jwt_tenant_id"()) AND (("user_id" = ( SELECT "auth"."uid"() AS "uid")) OR ( SELECT "public"."is_admin_user"() AS "is_admin_user"))));



CREATE POLICY "quotes_update" ON "public"."venthub_quotes" FOR UPDATE TO "authenticated" USING ((("tenant_id" = "public"."jwt_tenant_id"()) AND (( SELECT "public"."is_admin_user"() AS "is_admin_user") OR (("user_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("status" = 'quoted'::"text"))))) WITH CHECK ((("tenant_id" = "public"."jwt_tenant_id"()) AND (( SELECT "public"."is_admin_user"() AS "is_admin_user") OR (("user_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("status" = 'rejected'::"text")))));



ALTER TABLE "public"."rate_limits" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."refund_attempts" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "refund_attempts_admin_read" ON "public"."refund_attempts" FOR SELECT TO "authenticated" USING ((("tenant_id" = "public"."jwt_tenant_id"()) AND ( SELECT "public"."is_admin_user"() AS "is_admin_user")));



CREATE POLICY "refund_attempts_service" ON "public"."refund_attempts" TO "service_role" USING (true) WITH CHECK (true);



CREATE POLICY "returns_delete_policy" ON "public"."venthub_returns" FOR DELETE TO "authenticated" USING ((("tenant_id" = "public"."jwt_tenant_id"()) AND ( SELECT "public"."is_admin_user"() AS "is_admin_user")));



CREATE POLICY "returns_insert_policy" ON "public"."venthub_returns" FOR INSERT TO "authenticated" WITH CHECK ((("tenant_id" = "public"."jwt_tenant_id"()) AND ((("user_id" = ( SELECT "auth"."uid"() AS "uid")) AND (EXISTS ( SELECT 1
   FROM "public"."venthub_orders" "o"
  WHERE (("o"."id" = "venthub_returns"."order_id") AND ("o"."user_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("o"."tenant_id" = "public"."jwt_tenant_id"()))))) OR ( SELECT "public"."is_admin_user"() AS "is_admin_user"))));



CREATE POLICY "returns_select_policy" ON "public"."venthub_returns" FOR SELECT TO "authenticated" USING ((("tenant_id" = "public"."jwt_tenant_id"()) AND (("user_id" = ( SELECT "auth"."uid"() AS "uid")) OR ( SELECT "public"."is_admin_user"() AS "is_admin_user"))));



CREATE POLICY "returns_service_role" ON "public"."venthub_returns" TO "service_role" USING (true);



CREATE POLICY "returns_update_policy" ON "public"."venthub_returns" FOR UPDATE TO "authenticated" USING ((("tenant_id" = "public"."jwt_tenant_id"()) AND ( SELECT "public"."is_admin_user"() AS "is_admin_user"))) WITH CHECK ((("tenant_id" = "public"."jwt_tenant_id"()) AND ( SELECT "public"."is_admin_user"() AS "is_admin_user")));



ALTER TABLE "public"."returns_webhook_events" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "returns_webhook_events_admin_select" ON "public"."returns_webhook_events" FOR SELECT TO "authenticated" USING ((("tenant_id" = "public"."jwt_tenant_id"()) AND "public"."is_admin_user"()));



CREATE POLICY "returns_webhook_events_service_role" ON "public"."returns_webhook_events" TO "service_role" USING (true);



ALTER TABLE "public"."role_permissions" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "role_permissions_okuma" ON "public"."role_permissions" FOR SELECT TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."erp_kiracim"() AS "erp_kiracim")) AND ( SELECT "public"."erp_eylem_k"('kullanici'::"text") AS "erp_eylem_k")));



ALTER TABLE "public"."satis_talep" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."satis_talep_imha_gunlugu" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "satis_talep_imha_gunlugu_yazma_yasak_ekle" ON "public"."satis_talep_imha_gunlugu" AS RESTRICTIVE FOR INSERT TO "anon", "authenticated" WITH CHECK (false);



CREATE POLICY "satis_talep_imha_gunlugu_yazma_yasak_guncelle" ON "public"."satis_talep_imha_gunlugu" AS RESTRICTIVE FOR UPDATE TO "anon", "authenticated" USING (false) WITH CHECK (false);



CREATE POLICY "satis_talep_imha_gunlugu_yazma_yasak_sil" ON "public"."satis_talep_imha_gunlugu" AS RESTRICTIVE FOR DELETE TO "anon", "authenticated" USING (false);



CREATE POLICY "satis_talep_imha_gunlugu_yonetici_okur" ON "public"."satis_talep_imha_gunlugu" FOR SELECT TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."erp_kiracim"() AS "erp_kiracim")) AND ( SELECT "public"."erp_yetki_alan_k"('teklif'::"text", 'gor'::"text") AS "erp_yetki_alan_k")));



ALTER TABLE "public"."satis_talep_silme_gunlugu" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "satis_talep_silme_gunlugu_yazma_yasak_ekle" ON "public"."satis_talep_silme_gunlugu" AS RESTRICTIVE FOR INSERT TO "anon", "authenticated" WITH CHECK (false);



CREATE POLICY "satis_talep_silme_gunlugu_yazma_yasak_guncelle" ON "public"."satis_talep_silme_gunlugu" AS RESTRICTIVE FOR UPDATE TO "anon", "authenticated" USING (false) WITH CHECK (false);



CREATE POLICY "satis_talep_silme_gunlugu_yazma_yasak_sil" ON "public"."satis_talep_silme_gunlugu" AS RESTRICTIVE FOR DELETE TO "anon", "authenticated" USING (false);



CREATE POLICY "satis_talep_silme_gunlugu_yonetici_okur" ON "public"."satis_talep_silme_gunlugu" FOR SELECT TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."erp_kiracim"() AS "erp_kiracim")) AND ( SELECT "public"."erp_yetki_alan_k"('teklif'::"text", 'gor'::"text") AS "erp_yetki_alan_k")));



CREATE POLICY "satis_talep_yazma_yasak_ekle" ON "public"."satis_talep" AS RESTRICTIVE FOR INSERT TO "anon", "authenticated" WITH CHECK (false);



CREATE POLICY "satis_talep_yazma_yasak_guncelle" ON "public"."satis_talep" AS RESTRICTIVE FOR UPDATE TO "anon", "authenticated" USING (false) WITH CHECK (false);



CREATE POLICY "satis_talep_yazma_yasak_sil" ON "public"."satis_talep" AS RESTRICTIVE FOR DELETE TO "anon", "authenticated" USING (false);



CREATE POLICY "satis_talep_yonetici_okur" ON "public"."satis_talep" FOR SELECT TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."erp_kiracim"() AS "erp_kiracim")) AND ( SELECT "public"."erp_yetki_alan_k"('teklif'::"text", 'gor'::"text") AS "erp_yetki_alan_k")));



CREATE POLICY "sc_auth_all" ON "public"."shopping_carts" TO "authenticated" USING ((("tenant_id" = "public"."jwt_tenant_id"()) AND ("user_id" = ( SELECT "auth"."uid"() AS "uid")))) WITH CHECK ((("tenant_id" = "public"."jwt_tenant_id"()) AND ("user_id" = ( SELECT "auth"."uid"() AS "uid"))));



ALTER TABLE "public"."search_reindex_queue" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "search_reindex_queue_deny_all" ON "public"."search_reindex_queue" AS RESTRICTIVE TO "anon", "authenticated" USING (false) WITH CHECK (false);



CREATE POLICY "service_role_only" ON "public"."category_mapping_rules" TO "service_role" USING (true) WITH CHECK (true);



CREATE POLICY "service_role_only" ON "public"."client_errors" TO "service_role" USING (true) WITH CHECK (true);



CREATE POLICY "service_role_only" ON "public"."order_email_events" TO "service_role" USING (true) WITH CHECK (true);



CREATE POLICY "service_role_only" ON "public"."payment_transactions" TO "service_role" USING (true) WITH CHECK (true);



CREATE POLICY "service_role_only" ON "public"."rate_limits" TO "service_role" USING (true) WITH CHECK (true);



CREATE POLICY "service_role_only" ON "public"."shipping_idempotency" TO "service_role" USING (true) WITH CHECK (true);



ALTER TABLE "public"."shipping_email_events" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "shipping_email_events_admin_select" ON "public"."shipping_email_events" FOR SELECT TO "authenticated" USING ((("tenant_id" = "public"."jwt_tenant_id"()) AND "public"."is_admin_user"()));



CREATE POLICY "shipping_email_events_service_role" ON "public"."shipping_email_events" TO "service_role" USING (true);



ALTER TABLE "public"."shipping_idempotency" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."shipping_webhook_events" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "shipping_webhook_events_admin_select" ON "public"."shipping_webhook_events" FOR SELECT TO "authenticated" USING ((("tenant_id" = "public"."jwt_tenant_id"()) AND "public"."is_admin_user"()));



CREATE POLICY "shipping_webhook_events_service_role" ON "public"."shipping_webhook_events" TO "service_role" USING (true);



ALTER TABLE "public"."shopping_carts" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "shopping_carts_service_role" ON "public"."shopping_carts" TO "service_role" USING (true);



ALTER TABLE "public"."site_settings" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "site_settings_admin_insert" ON "public"."site_settings" FOR INSERT TO "authenticated" WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."user_profiles" "up"
  WHERE (("up"."id" = ( SELECT "auth"."uid"() AS "uid")) AND (("up"."role")::"text" = ANY (ARRAY['admin'::"text", 'super_admin'::"text", 'moderator'::"text"]))))));



CREATE POLICY "site_settings_admin_select" ON "public"."site_settings" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."user_profiles" "up"
  WHERE (("up"."id" = ( SELECT "auth"."uid"() AS "uid")) AND (("up"."role")::"text" = ANY (ARRAY['admin'::"text", 'super_admin'::"text", 'moderator'::"text"]))))));



CREATE POLICY "site_settings_admin_update" ON "public"."site_settings" FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."user_profiles" "up"
  WHERE (("up"."id" = ( SELECT "auth"."uid"() AS "uid")) AND (("up"."role")::"text" = ANY (ARRAY['admin'::"text", 'super_admin'::"text", 'moderator'::"text"])))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."user_profiles" "up"
  WHERE (("up"."id" = ( SELECT "auth"."uid"() AS "uid")) AND (("up"."role")::"text" = ANY (ARRAY['admin'::"text", 'super_admin'::"text", 'moderator'::"text"]))))));



CREATE POLICY "site_settings_satis_kipi_yalniz_servis_ins" ON "public"."site_settings" AS RESTRICTIVE FOR INSERT TO "authenticated" WITH CHECK (("key" <> 'satis_kipi'::"text"));



CREATE POLICY "site_settings_satis_kipi_yalniz_servis_upd" ON "public"."site_settings" AS RESTRICTIVE FOR UPDATE TO "authenticated" USING (("key" <> 'satis_kipi'::"text")) WITH CHECK (("key" <> 'satis_kipi'::"text"));



ALTER TABLE "public"."suppliers" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "suppliers_admin_delete" ON "public"."suppliers" FOR DELETE TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_admin_user"() AS "is_admin_user")));



CREATE POLICY "suppliers_admin_insert" ON "public"."suppliers" FOR INSERT TO "authenticated" WITH CHECK ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_admin_user"() AS "is_admin_user")));



CREATE POLICY "suppliers_admin_select" ON "public"."suppliers" FOR SELECT TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_admin_user"() AS "is_admin_user")));



CREATE POLICY "suppliers_admin_update" ON "public"."suppliers" FOR UPDATE TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_admin_user"() AS "is_admin_user"))) WITH CHECK ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ( SELECT "public"."is_admin_user"() AS "is_admin_user")));



ALTER TABLE "public"."teklif_kabul_belirteci" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."teklif_kabul_kaniti" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."teklif_kabul_kod" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."tenant_modules" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "tenant_modules_okuma" ON "public"."tenant_modules" FOR SELECT TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."erp_kiracim"() AS "erp_kiracim")) AND ( SELECT "public"."erp_eylem_k"('kullanici'::"text") AS "erp_eylem_k")));



ALTER TABLE "public"."tenant_roles" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "tenant_roles_okuma" ON "public"."tenant_roles" FOR SELECT TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."erp_kiracim"() AS "erp_kiracim")) AND ( SELECT "public"."erp_eylem_k"('kullanici'::"text") AS "erp_eylem_k")));



ALTER TABLE "public"."tenants" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "tenants_all_service_role" ON "public"."tenants" TO "service_role" USING (true);



CREATE POLICY "tenants_select" ON "public"."tenants" FOR SELECT TO "anon", "authenticated" USING (true);



CREATE POLICY "uip_own" ON "public"."user_invoice_profiles" TO "authenticated" USING ((("tenant_id" = "public"."jwt_tenant_id"()) AND ("user_id" = ( SELECT "auth"."uid"() AS "uid")))) WITH CHECK ((("tenant_id" = "public"."jwt_tenant_id"()) AND ("user_id" = ( SELECT "auth"."uid"() AS "uid"))));



ALTER TABLE "public"."url_takma_adlari" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "url_takma_adlari_deny_all" ON "public"."url_takma_adlari" AS RESTRICTIVE TO "anon", "authenticated" USING (false) WITH CHECK (false);



ALTER TABLE "public"."user_addresses" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "user_addresses_delete" ON "public"."user_addresses" FOR DELETE TO "authenticated" USING ((("tenant_id" = "public"."jwt_tenant_id"()) AND ("user_id" = ( SELECT "auth"."uid"() AS "uid"))));



CREATE POLICY "user_addresses_insert" ON "public"."user_addresses" FOR INSERT TO "authenticated" WITH CHECK ((("tenant_id" = "public"."jwt_tenant_id"()) AND ("user_id" = ( SELECT "auth"."uid"() AS "uid"))));



CREATE POLICY "user_addresses_select" ON "public"."user_addresses" FOR SELECT TO "authenticated" USING ((("tenant_id" = "public"."jwt_tenant_id"()) AND ("user_id" = ( SELECT "auth"."uid"() AS "uid"))));



CREATE POLICY "user_addresses_service_role" ON "public"."user_addresses" TO "service_role" USING (true);



CREATE POLICY "user_addresses_update" ON "public"."user_addresses" FOR UPDATE TO "authenticated" USING ((("tenant_id" = "public"."jwt_tenant_id"()) AND ("user_id" = ( SELECT "auth"."uid"() AS "uid")))) WITH CHECK ((("tenant_id" = "public"."jwt_tenant_id"()) AND ("user_id" = ( SELECT "auth"."uid"() AS "uid"))));



ALTER TABLE "public"."user_invoice_profiles" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "user_invoice_profiles_service_role" ON "public"."user_invoice_profiles" TO "service_role" USING (true);



ALTER TABLE "public"."user_profiles" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "user_profiles_delete_policy" ON "public"."user_profiles" FOR DELETE TO "authenticated" USING ((("tenant_id" = "public"."jwt_tenant_id"()) AND "public"."is_admin_claim"()));



CREATE POLICY "user_profiles_insert_policy" ON "public"."user_profiles" FOR INSERT TO "authenticated" WITH CHECK ((("tenant_id" = "public"."jwt_tenant_id"()) AND (("id" = ( SELECT "auth"."uid"() AS "uid")) OR "public"."is_admin_claim"())));



CREATE POLICY "user_profiles_select_policy" ON "public"."user_profiles" FOR SELECT TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND (("id" = ( SELECT "auth"."uid"() AS "uid")) OR ( SELECT "public"."is_admin_claim"() AS "is_admin_claim"))));



CREATE POLICY "user_profiles_service_role" ON "public"."user_profiles" TO "service_role" USING (true);



CREATE POLICY "user_profiles_update_policy" ON "public"."user_profiles" FOR UPDATE TO "authenticated" USING ((("tenant_id" = "public"."jwt_tenant_id"()) AND (("id" = ( SELECT "auth"."uid"() AS "uid")) OR "public"."is_admin_claim"()))) WITH CHECK ((("tenant_id" = "public"."jwt_tenant_id"()) AND (("id" = ( SELECT "auth"."uid"() AS "uid")) OR "public"."is_admin_claim"())));



ALTER TABLE "public"."user_projects" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."uygulama_alani" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "uygulama_alani_okuma_yayinda" ON "public"."uygulama_alani" FOR SELECT TO "anon", "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ("durum" = 'yayinda'::"text") AND (("kume_id" IS NULL) OR (EXISTS ( SELECT 1
   FROM "public"."uygulama_kumesi" "p"
  WHERE (("p"."tenant_id" = "uygulama_alani"."tenant_id") AND ("p"."id" = "uygulama_alani"."kume_id") AND ("p"."durum" = 'yayinda'::"text")))))));



ALTER TABLE "public"."uygulama_bolum_kalemi" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "uygulama_bolum_kalemi_okuma_yayinda" ON "public"."uygulama_bolum_kalemi" FOR SELECT TO "anon", "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ("durum" = 'yayinda'::"text") AND (EXISTS ( SELECT 1
   FROM "public"."katalog_aile" "p"
  WHERE (("p"."tenant_id" = "uygulama_bolum_kalemi"."tenant_id") AND ("p"."id" = "uygulama_bolum_kalemi"."aile_id") AND ("p"."durum" = 'yayinda'::"text")))) AND (EXISTS ( SELECT 1
   FROM "public"."uygulama_bolumu" "p"
  WHERE (("p"."tenant_id" = "uygulama_bolum_kalemi"."tenant_id") AND ("p"."id" = "uygulama_bolum_kalemi"."bolum_id") AND ("p"."durum" = 'yayinda'::"text"))))));



ALTER TABLE "public"."uygulama_bolumu" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "uygulama_bolumu_okuma_yayinda" ON "public"."uygulama_bolumu" FOR SELECT TO "anon", "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ("durum" = 'yayinda'::"text") AND (EXISTS ( SELECT 1
   FROM "public"."uygulama_alani" "p"
  WHERE (("p"."tenant_id" = "uygulama_bolumu"."tenant_id") AND ("p"."id" = "uygulama_bolumu"."alan_id") AND ("p"."durum" = 'yayinda'::"text"))))));



ALTER TABLE "public"."uygulama_kumesi" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "uygulama_kumesi_okuma_yayinda" ON "public"."uygulama_kumesi" FOR SELECT TO "anon", "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ("durum" = 'yayinda'::"text")));



ALTER TABLE "public"."uygulama_mahal" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "uygulama_mahal_okuma_yayinda" ON "public"."uygulama_mahal" FOR SELECT TO "anon", "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ("durum" = 'yayinda'::"text")));



ALTER TABLE "public"."uygulama_mahal_parca" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "uygulama_mahal_parca_okuma_yayinda" ON "public"."uygulama_mahal_parca" FOR SELECT TO "anon", "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ("durum" = 'yayinda'::"text") AND (EXISTS ( SELECT 1
   FROM "public"."uygulama_bolumu" "p"
  WHERE (("p"."tenant_id" = "uygulama_mahal_parca"."tenant_id") AND ("p"."id" = "uygulama_mahal_parca"."bolum_id") AND ("p"."durum" = 'yayinda'::"text")))) AND (EXISTS ( SELECT 1
   FROM "public"."uygulama_mahal" "p"
  WHERE (("p"."tenant_id" = "uygulama_mahal_parca"."tenant_id") AND ("p"."id" = "uygulama_mahal_parca"."mahal_id") AND ("p"."durum" = 'yayinda'::"text"))))));



ALTER TABLE "public"."venthub_order_items" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "venthub_order_items_insert_optimized" ON "public"."venthub_order_items" FOR INSERT TO "authenticated" WITH CHECK ((("tenant_id" = "public"."jwt_tenant_id"()) AND (EXISTS ( SELECT 1
   FROM "public"."venthub_orders"
  WHERE (("venthub_orders"."id" = "venthub_order_items"."order_id") AND ("venthub_orders"."user_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("venthub_orders"."tenant_id" = "public"."jwt_tenant_id"()))))));



CREATE POLICY "venthub_order_items_select_consolidated" ON "public"."venthub_order_items" FOR SELECT TO "authenticated" USING ((("tenant_id" = "public"."jwt_tenant_id"()) AND (("order_id" IN ( SELECT "venthub_orders"."id"
   FROM "public"."venthub_orders"
  WHERE (("venthub_orders"."user_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("venthub_orders"."tenant_id" = "public"."jwt_tenant_id"())))) OR ( SELECT "public"."is_admin_user"() AS "is_admin_user"))));



CREATE POLICY "venthub_order_items_service_role" ON "public"."venthub_order_items" TO "service_role" USING (true);



ALTER TABLE "public"."venthub_orders" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."venthub_quote_items" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."venthub_quotes" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."venthub_returns" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."vitrin_ayari" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "vitrin_ayari_okuma_yayinda" ON "public"."vitrin_ayari" FOR SELECT TO "anon", "authenticated" USING ((("tenant_id" = ( SELECT "public"."jwt_tenant_id"() AS "jwt_tenant_id")) AND ("durum" = 'yayinda'::"text")));



CREATE POLICY "vitrin_ayari_okuma_yonetici" ON "public"."vitrin_ayari" FOR SELECT TO "authenticated" USING ((( SELECT "public"."is_admin_user"() AS "is_admin_user") AND ("tenant_id" = ( SELECT "public"."panel_yonetici_kiracisi"() AS "panel_yonetici_kiracisi"))));



ALTER TABLE "public"."webhook_olaylari" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."wizard_selections" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "wizard_selections_service_role" ON "public"."wizard_selections" TO "service_role" USING (true);



CREATE POLICY "ws_auth_all" ON "public"."wizard_selections" TO "authenticated" USING ((("tenant_id" = "public"."jwt_tenant_id"()) AND ("user_id" = ( SELECT "auth"."uid"() AS "uid")))) WITH CHECK ((("tenant_id" = "public"."jwt_tenant_id"()) AND ("user_id" = ( SELECT "auth"."uid"() AS "uid"))));



ALTER TABLE "public"."yer" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "yer_degistir" ON "public"."yer" FOR UPDATE TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."erp_kiracim"() AS "erp_kiracim")) AND ( SELECT "public"."erp_yetki_k"('satis'::"text", 'degistir'::"text") AS "erp_yetki_k"))) WITH CHECK ((("tenant_id" = ( SELECT "public"."erp_kiracim"() AS "erp_kiracim")) AND ( SELECT "public"."erp_yetki_k"('satis'::"text", 'degistir'::"text") AS "erp_yetki_k")));



CREATE POLICY "yer_ekle" ON "public"."yer" FOR INSERT TO "authenticated" WITH CHECK ((("tenant_id" = ( SELECT "public"."erp_kiracim"() AS "erp_kiracim")) AND ( SELECT "public"."erp_yetki_k"('satis'::"text", 'ekle'::"text") AS "erp_yetki_k")));



CREATE POLICY "yer_okuma" ON "public"."yer" FOR SELECT TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."erp_kiracim"() AS "erp_kiracim")) AND ( SELECT "public"."erp_yetki_k"('satis'::"text", 'gor'::"text") AS "erp_yetki_k")));



CREATE POLICY "yer_sil" ON "public"."yer" FOR DELETE TO "authenticated" USING ((("tenant_id" = ( SELECT "public"."erp_kiracim"() AS "erp_kiracim")) AND ( SELECT "public"."erp_yetki_k"('satis'::"text", 'sil'::"text") AS "erp_yetki_k")));





ALTER PUBLICATION "supabase_realtime" OWNER TO "postgres";






ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "public"."client_errors";



ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "public"."error_groups";









GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";
GRANT USAGE ON SCHEMA "public" TO "supabase_auth_admin";


























































































































































































































































































































































































































































































































































































































































































































































































GRANT ALL ON FUNCTION "public"."_normalize_rls_expr"("expr" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."_normalize_rls_expr"("expr" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."_normalize_rls_expr"("expr" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."_quote_published_enqueue"("p_quote_id" "uuid", "p_zorunlu" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."_quote_published_enqueue"("p_quote_id" "uuid", "p_zorunlu" boolean) TO "service_role";



REVOKE ALL ON FUNCTION "public"."adjust_stock"("p_product_id" "uuid", "p_delta" integer, "p_reason" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."adjust_stock"("p_product_id" "uuid", "p_delta" integer, "p_reason" "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."adjust_stock"("p_product_id" "uuid", "p_delta" integer, "p_reason" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."adjust_stock"("p_product_id" "uuid", "p_delta" integer, "p_reason" "text", "p_batch_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."adjust_stock"("p_product_id" "uuid", "p_delta" integer, "p_reason" "text", "p_batch_id" "uuid") TO "service_role";
GRANT ALL ON FUNCTION "public"."adjust_stock"("p_product_id" "uuid", "p_delta" integer, "p_reason" "text", "p_batch_id" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."adjust_stock_v2"("p_product_id" "uuid", "p_delta" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."adjust_stock_v2"("p_product_id" "uuid", "p_delta" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_audit_log_cagiran_kapisi"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."admin_iade_detay"("p_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_iade_detay"("p_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_iade_detay"("p_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_iade_listesi"("p_durum" "text", "p_limit" integer, "p_offset" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_iade_listesi"("p_durum" "text", "p_limit" integer, "p_offset" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_iade_listesi"("p_durum" "text", "p_limit" integer, "p_offset" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_kupon_gecmisi"("p_kupon_kodu" "text", "p_limit" integer, "p_offset" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_kupon_gecmisi"("p_kupon_kodu" "text", "p_limit" integer, "p_offset" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_kupon_gecmisi"("p_kupon_kodu" "text", "p_limit" integer, "p_offset" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_list_all_users"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_list_all_users"() TO "service_role";
GRANT ALL ON FUNCTION "public"."admin_list_all_users"() TO "authenticated";



REVOKE ALL ON FUNCTION "public"."admin_list_users"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_list_users"() TO "service_role";
GRANT ALL ON FUNCTION "public"."admin_list_users"() TO "authenticated";



REVOKE ALL ON FUNCTION "public"."admin_publish_quote"("p_quote_id" "uuid", "p_valid_until" timestamp with time zone, "p_currency" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_publish_quote"("p_quote_id" "uuid", "p_valid_until" timestamp with time zone, "p_currency" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_publish_quote"("p_quote_id" "uuid", "p_valid_until" timestamp with time zone, "p_currency" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_resend_quote_published"("p_quote_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_resend_quote_published"("p_quote_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_search_products"("p_q" "text", "p_limit" integer, "p_offset" integer, "p_category_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_search_products"("p_q" "text", "p_limit" integer, "p_offset" integer, "p_category_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_search_products"("p_q" "text", "p_limit" integer, "p_offset" integer, "p_category_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."anonymize_user_personal_data"("p_user_id" "uuid", "p_request_id" "uuid", "p_dry_run" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."anonymize_user_personal_data"("p_user_id" "uuid", "p_request_id" "uuid", "p_dry_run" boolean) TO "service_role";



REVOKE ALL ON FUNCTION "public"."arama_ad_isabeti"("p_ad_metni" "text", "p_q" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."arama_ad_isabeti"("p_ad_metni" "text", "p_q" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."arama_ad_isabeti"("p_ad_metni" "text", "p_q" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."arama_ad_isabeti"("p_ad_metni" "text", "p_q" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."arama_bulanik_ifade"("p_q" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."arama_bulanik_ifade"("p_q" "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."arama_bulanik_ifade"("p_q" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."arama_bulanik_ifade"("p_q" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."arama_dogrula"("p_govde" "text", "p_q" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."arama_dogrula"("p_govde" "text", "p_q" "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."arama_dogrula"("p_govde" "text", "p_q" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."arama_dogrula"("p_govde" "text", "p_q" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."arama_eslesen_urunler"("p_q" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."arama_eslesen_urunler"("p_q" "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."arama_eslesen_urunler"("p_q" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."arama_eslesen_urunler"("p_q" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."arama_govde_kokleri"("p_t" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."arama_govde_kokleri"("p_t" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."arama_govde_kokleri"("p_t" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."arama_govde_kokleri"("p_t" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."arama_indeksi_tazele"("p_ids" "uuid"[]) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."arama_indeksi_tazele"("p_ids" "uuid"[]) TO "service_role";



REVOKE ALL ON FUNCTION "public"."arama_kelimeler"("p_q" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."arama_kelimeler"("p_q" "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."arama_kelimeler"("p_q" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."arama_kelimeler"("p_q" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."arama_kesin_ifade"("p_q" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."arama_kesin_ifade"("p_q" "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."arama_kesin_ifade"("p_q" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."arama_kesin_ifade"("p_q" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."arama_kuyrugu_bosalt"("p_tavan" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."arama_kuyrugu_bosalt"("p_tavan" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."arama_marka_es"("p_k" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."arama_marka_es"("p_k" "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."arama_marka_es"("p_k" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."arama_marka_es"("p_k" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."arama_marka_kelimeleri"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."arama_marka_kelimeleri"() TO "service_role";
GRANT ALL ON FUNCTION "public"."arama_marka_kelimeleri"() TO "anon";
GRANT ALL ON FUNCTION "public"."arama_marka_kelimeleri"() TO "authenticated";



REVOKE ALL ON FUNCTION "public"."arama_normalize"("p_t" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."arama_normalize"("p_t" "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."arama_normalize"("p_t" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."arama_normalize"("p_t" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."arama_sozluk_ifade"("p_q" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."arama_sozluk_ifade"("p_q" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."arama_sozluk_ifade"("p_q" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."arama_sozluk_ifade"("p_q" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."bump_rate_limit"("p_key" "text", "p_limit" integer, "p_window_seconds" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."bump_rate_limit"("p_key" "text", "p_limit" integer, "p_window_seconds" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."cari_banka_oku"("p_cari_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cari_banka_oku"("p_cari_id" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."cari_banka_sil"("p_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cari_banka_sil"("p_id" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."cari_banka_yaz"("p_cari_id" "uuid", "p_id" "uuid", "p_beklenen" timestamp with time zone, "p_banka" "text", "p_sube" "text", "p_iban" "text", "p_para" "text", "p_birincil" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cari_banka_yaz"("p_cari_id" "uuid", "p_id" "uuid", "p_beklenen" timestamp with time zone, "p_banka" "text", "p_sube" "text", "p_iban" "text", "p_para" "text", "p_birincil" boolean) TO "authenticated";



REVOKE ALL ON FUNCTION "public"."cari_blokaj_mi"("p_cari_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cari_blokaj_mi"("p_cari_id" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."cari_finans_liste"("p_limit" integer, "p_sonra_kod" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cari_finans_liste"("p_limit" integer, "p_sonra_kod" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."cari_finans_oku"("p_cari_idler" "uuid"[]) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cari_finans_oku"("p_cari_idler" "uuid"[]) TO "authenticated";



REVOKE ALL ON FUNCTION "public"."cari_finans_yaz"("p_cari_id" "uuid", "p_beklenen" timestamp with time zone, "p_vade_gun" integer, "p_odeme" "text", "p_risk_limiti" numeric, "p_blokaj" boolean, "p_blokaj_neden" "text", "p_muhasebe_kodu" "text", "p_tevkifat" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cari_finans_yaz"("p_cari_id" "uuid", "p_beklenen" timestamp with time zone, "p_vade_gun" integer, "p_odeme" "text", "p_risk_limiti" numeric, "p_blokaj" boolean, "p_blokaj_neden" "text", "p_muhasebe_kodu" "text", "p_tevkifat" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."cari_kimlik_oku"("p_cari_idler" "uuid"[]) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cari_kimlik_oku"("p_cari_idler" "uuid"[]) TO "authenticated";



REVOKE ALL ON FUNCTION "public"."cari_risk_ozet_oku"("p_cari_idler" "uuid"[]) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cari_risk_ozet_oku"("p_cari_idler" "uuid"[]) TO "authenticated";



REVOKE ALL ON FUNCTION "public"."cari_teminat_oku"("p_cari_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cari_teminat_oku"("p_cari_id" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."cari_teminat_sil"("p_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cari_teminat_sil"("p_id" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."cari_teminat_yaz"("p_cari_id" "uuid", "p_id" "uuid", "p_beklenen" timestamp with time zone, "p_tur" "text", "p_tutar" numeric, "p_para" "text", "p_vade" "date", "p_aciklama" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cari_teminat_yaz"("p_cari_id" "uuid", "p_id" "uuid", "p_beklenen" timestamp with time zone, "p_tur" "text", "p_tutar" numeric, "p_para" "text", "p_vade" "date", "p_aciklama" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."create_quote_with_items"("p_quote" "jsonb", "p_items" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."create_quote_with_items"("p_quote" "jsonb", "p_items" "jsonb") TO "authenticated";
GRANT ALL ON FUNCTION "public"."create_quote_with_items"("p_quote" "jsonb", "p_items" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."custom_access_token_hook"("event" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."custom_access_token_hook"("event" "jsonb") TO "service_role";
GRANT ALL ON FUNCTION "public"."custom_access_token_hook"("event" "jsonb") TO "supabase_auth_admin";



REVOKE ALL ON FUNCTION "public"."denetim_izi_fiyat_ozet"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."denetim_izi_fiyat_ozet"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."denetim_izi_maliyet_ozet"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."denetim_izi_maliyet_ozet"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."denetim_izi_maskeli_yaz"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."denetim_izi_yaz"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."denetim_izi_yaz"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."display_price"("p_product_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."display_price"("p_product_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."display_price"("p_product_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."display_price"("p_product_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."jwt_tenant_id"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."jwt_tenant_id"() TO "service_role";
GRANT ALL ON FUNCTION "public"."jwt_tenant_id"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."jwt_tenant_id"() TO "anon";



GRANT INSERT,DELETE,UPDATE ON TABLE "public"."products" TO "authenticated";
GRANT ALL ON TABLE "public"."products" TO "service_role";



GRANT SELECT("id") ON TABLE "public"."products" TO "anon";
GRANT SELECT("id") ON TABLE "public"."products" TO "authenticated";



GRANT SELECT("name") ON TABLE "public"."products" TO "anon";
GRANT SELECT("name") ON TABLE "public"."products" TO "authenticated";



GRANT SELECT("brand") ON TABLE "public"."products" TO "anon";
GRANT SELECT("brand") ON TABLE "public"."products" TO "authenticated";



GRANT SELECT("price") ON TABLE "public"."products" TO "anon";
GRANT SELECT("price") ON TABLE "public"."products" TO "authenticated";



GRANT SELECT("sku") ON TABLE "public"."products" TO "anon";
GRANT SELECT("sku") ON TABLE "public"."products" TO "authenticated";



GRANT SELECT("category_id") ON TABLE "public"."products" TO "anon";
GRANT SELECT("category_id") ON TABLE "public"."products" TO "authenticated";



GRANT SELECT("subcategory_id") ON TABLE "public"."products" TO "anon";
GRANT SELECT("subcategory_id") ON TABLE "public"."products" TO "authenticated";



GRANT SELECT("status") ON TABLE "public"."products" TO "anon";
GRANT SELECT("status") ON TABLE "public"."products" TO "authenticated";



GRANT SELECT("is_featured") ON TABLE "public"."products" TO "anon";
GRANT SELECT("is_featured") ON TABLE "public"."products" TO "authenticated";



GRANT SELECT("technical_specs") ON TABLE "public"."products" TO "anon";
GRANT SELECT("technical_specs") ON TABLE "public"."products" TO "authenticated";



GRANT SELECT("stock_qty") ON TABLE "public"."products" TO "anon";
GRANT SELECT("stock_qty") ON TABLE "public"."products" TO "authenticated";



GRANT SELECT("low_stock_threshold") ON TABLE "public"."products" TO "anon";
GRANT SELECT("low_stock_threshold") ON TABLE "public"."products" TO "authenticated";



GRANT SELECT("created_at") ON TABLE "public"."products" TO "anon";
GRANT SELECT("created_at") ON TABLE "public"."products" TO "authenticated";



GRANT SELECT("updated_at") ON TABLE "public"."products" TO "anon";
GRANT SELECT("updated_at") ON TABLE "public"."products" TO "authenticated";



GRANT SELECT("low_stock_override") ON TABLE "public"."products" TO "anon";
GRANT SELECT("low_stock_override") ON TABLE "public"."products" TO "authenticated";



GRANT SELECT("slug") ON TABLE "public"."products" TO "anon";
GRANT SELECT("slug") ON TABLE "public"."products" TO "authenticated";



GRANT SELECT("model_code") ON TABLE "public"."products" TO "anon";
GRANT SELECT("model_code") ON TABLE "public"."products" TO "authenticated";



GRANT SELECT("warehouse_location") ON TABLE "public"."products" TO "authenticated";



GRANT SELECT("family_id") ON TABLE "public"."products" TO "anon";
GRANT SELECT("family_id") ON TABLE "public"."products" TO "authenticated";



GRANT SELECT("tenant_id") ON TABLE "public"."products" TO "anon";
GRANT SELECT("tenant_id") ON TABLE "public"."products" TO "authenticated";



GRANT SELECT("barcode") ON TABLE "public"."products" TO "anon";
GRANT SELECT("barcode") ON TABLE "public"."products" TO "authenticated";



GRANT SELECT("tax_rate") ON TABLE "public"."products" TO "anon";
GRANT SELECT("tax_rate") ON TABLE "public"."products" TO "authenticated";



GRANT SELECT("is_taxable") ON TABLE "public"."products" TO "anon";
GRANT SELECT("is_taxable") ON TABLE "public"."products" TO "authenticated";



GRANT SELECT("weight_kg") ON TABLE "public"."products" TO "anon";
GRANT SELECT("weight_kg") ON TABLE "public"."products" TO "authenticated";



GRANT SELECT("width_mm") ON TABLE "public"."products" TO "anon";
GRANT SELECT("width_mm") ON TABLE "public"."products" TO "authenticated";



GRANT SELECT("height_mm") ON TABLE "public"."products" TO "anon";
GRANT SELECT("height_mm") ON TABLE "public"."products" TO "authenticated";



GRANT SELECT("depth_mm") ON TABLE "public"."products" TO "anon";
GRANT SELECT("depth_mm") ON TABLE "public"."products" TO "authenticated";



GRANT SELECT("deleted_at") ON TABLE "public"."products" TO "anon";
GRANT SELECT("deleted_at") ON TABLE "public"."products" TO "authenticated";



GRANT SELECT("description_i18n") ON TABLE "public"."products" TO "anon";
GRANT SELECT("description_i18n") ON TABLE "public"."products" TO "authenticated";



GRANT SELECT("name_i18n") ON TABLE "public"."products" TO "anon";
GRANT SELECT("name_i18n") ON TABLE "public"."products" TO "authenticated";



GRANT ALL ON FUNCTION "public"."display_price"("p" "public"."products") TO "anon";
GRANT ALL ON FUNCTION "public"."display_price"("p" "public"."products") TO "authenticated";
GRANT ALL ON FUNCTION "public"."display_price"("p" "public"."products") TO "service_role";



GRANT ALL ON FUNCTION "public"."display_price_tax_included"("p" "public"."products") TO "anon";
GRANT ALL ON FUNCTION "public"."display_price_tax_included"("p" "public"."products") TO "authenticated";
GRANT ALL ON FUNCTION "public"."display_price_tax_included"("p" "public"."products") TO "service_role";



GRANT ALL ON FUNCTION "public"."enforce_invoice_only_for_paid_order"() TO "anon";
GRANT ALL ON FUNCTION "public"."enforce_invoice_only_for_paid_order"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."enforce_invoice_only_for_paid_order"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."enforce_quote_status_transition"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."enforce_role_change"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."enforce_role_change"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."erp_agac_dongu_kapisi"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."erp_alan_modul_mu"("p_alan" "text", "p_modul" "text") FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."erp_cari_finans_tohumu"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."erp_eylem_k"("p_eylem" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."erp_eylem_k"("p_eylem" "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."erp_eylem_k"("p_eylem" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."erp_kiracim"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."erp_kiracim"() TO "service_role";
GRANT ALL ON FUNCTION "public"."erp_kiracim"() TO "authenticated";



REVOKE ALL ON FUNCTION "public"."erp_kod_tetigi"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."erp_kullanici_kiraci_kapisi"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."erp_kvkk_temizle"("p_user_id" "uuid", "p_dry_run" boolean) FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."erp_maske_ilk4_son4"("p_deger" "text") FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."erp_maske_son4"("p_deger" "text") FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."erp_proje_durum_tetigi"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."erp_sayac_al"("p_tenant_id" "uuid", "p_tur" "text") FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."erp_yetki_alan_k"("p_alan" "text", "p_eylem" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."erp_yetki_alan_k"("p_alan" "text", "p_eylem" "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."erp_yetki_alan_k"("p_alan" "text", "p_eylem" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."erp_yetki_ic"("p_modul" "text", "p_eylem" "text") FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."erp_yetki_k"("p_modul" "text", "p_eylem" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."erp_yetki_k"("p_modul" "text", "p_eylem" "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."erp_yetki_k"("p_modul" "text", "p_eylem" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."erp_yetkilerim"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."erp_yetkilerim"() TO "service_role";
GRANT ALL ON FUNCTION "public"."erp_yetkilerim"() TO "authenticated";



REVOKE ALL ON FUNCTION "public"."firma_ayar_bicim_gecerli"("p_alan" "text", "p_deger" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."firma_ayar_bicim_gecerli"("p_alan" "text", "p_deger" "jsonb") TO "authenticated";
GRANT ALL ON FUNCTION "public"."firma_ayar_bicim_gecerli"("p_alan" "text", "p_deger" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."firma_ayar_denetim_maskele"("p_alan" "text", "p_deger" "jsonb") FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."firma_ayar_denetim_yaz"() FROM PUBLIC;



GRANT INSERT,DELETE,UPDATE ON TABLE "public"."venthub_orders" TO "authenticated";
GRANT ALL ON TABLE "public"."venthub_orders" TO "service_role";



GRANT SELECT("id") ON TABLE "public"."venthub_orders" TO "authenticated";



GRANT SELECT("order_number") ON TABLE "public"."venthub_orders" TO "authenticated";



GRANT SELECT("user_id") ON TABLE "public"."venthub_orders" TO "authenticated";



GRANT SELECT("status") ON TABLE "public"."venthub_orders" TO "authenticated";



GRANT SELECT("total_amount") ON TABLE "public"."venthub_orders" TO "authenticated";



GRANT SELECT("shipping_method") ON TABLE "public"."venthub_orders" TO "authenticated";



GRANT SELECT("shipping_address") ON TABLE "public"."venthub_orders" TO "authenticated";



GRANT SELECT("billing_address") ON TABLE "public"."venthub_orders" TO "authenticated";



GRANT SELECT("invoice_profile") ON TABLE "public"."venthub_orders" TO "authenticated";



GRANT SELECT("payment_method") ON TABLE "public"."venthub_orders" TO "authenticated";



GRANT SELECT("payment_status") ON TABLE "public"."venthub_orders" TO "authenticated";



GRANT SELECT("conversation_id") ON TABLE "public"."venthub_orders" TO "authenticated";



GRANT SELECT("shipping_carrier") ON TABLE "public"."venthub_orders" TO "authenticated";



GRANT SELECT("shipping_tracking_number") ON TABLE "public"."venthub_orders" TO "authenticated";



GRANT SELECT("shipped_at") ON TABLE "public"."venthub_orders" TO "authenticated";



GRANT SELECT("delivered_at") ON TABLE "public"."venthub_orders" TO "authenticated";



GRANT SELECT("created_at") ON TABLE "public"."venthub_orders" TO "authenticated";



GRANT SELECT("updated_at") ON TABLE "public"."venthub_orders" TO "authenticated";



GRANT SELECT("customer_name") ON TABLE "public"."venthub_orders" TO "authenticated";



GRANT SELECT("customer_email") ON TABLE "public"."venthub_orders" TO "authenticated";



GRANT SELECT("carrier") ON TABLE "public"."venthub_orders" TO "authenticated";



GRANT SELECT("tracking_url") ON TABLE "public"."venthub_orders" TO "authenticated";



GRANT SELECT("subtotal_snapshot") ON TABLE "public"."venthub_orders" TO "authenticated";



GRANT SELECT("legal_consents") ON TABLE "public"."venthub_orders" TO "authenticated";



GRANT SELECT("invoice_type") ON TABLE "public"."venthub_orders" TO "authenticated";



GRANT SELECT("invoice_info") ON TABLE "public"."venthub_orders" TO "authenticated";



GRANT SELECT("customer_phone") ON TABLE "public"."venthub_orders" TO "authenticated";



GRANT SELECT("tracking_number") ON TABLE "public"."venthub_orders" TO "authenticated";



GRANT SELECT("coupon_code") ON TABLE "public"."venthub_orders" TO "authenticated";



GRANT SELECT("coupon_discount") ON TABLE "public"."venthub_orders" TO "authenticated";



GRANT SELECT("locale") ON TABLE "public"."venthub_orders" TO "authenticated";



GRANT SELECT("tenant_id") ON TABLE "public"."venthub_orders" TO "authenticated";



GRANT SELECT("paid_at") ON TABLE "public"."venthub_orders" TO "authenticated";



GRANT SELECT("paid_email_sent_at") ON TABLE "public"."venthub_orders" TO "authenticated";



GRANT SELECT("currency") ON TABLE "public"."venthub_orders" TO "authenticated";



REVOKE ALL ON FUNCTION "public"."fn_admin_get_orders"("p_id" "text", "p_conv" "text", "p_status" "text", "p_limit" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."fn_admin_get_orders"("p_id" "text", "p_conv" "text", "p_status" "text", "p_limit" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."fn_admin_update_order_status"("p_id" "text", "p_status" "text", "p_conv" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."fn_admin_update_order_status"("p_id" "text", "p_status" "text", "p_conv" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."fn_enrich_product_specs"() TO "anon";
GRANT ALL ON FUNCTION "public"."fn_enrich_product_specs"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."fn_enrich_product_specs"() TO "service_role";



GRANT ALL ON FUNCTION "public"."fts_search_products"("p_q" "text", "p_limit" integer, "p_filters" "jsonb") TO "anon";
GRANT ALL ON FUNCTION "public"."fts_search_products"("p_q" "text", "p_limit" integer, "p_filters" "jsonb") TO "authenticated";
GRANT ALL ON FUNCTION "public"."fts_search_products"("p_q" "text", "p_limit" integer, "p_filters" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."generate_order_number"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."generate_order_number"() TO "service_role";



GRANT ALL ON FUNCTION "public"."generate_order_number_saat_tabanli_20260906"() TO "anon";
GRANT ALL ON FUNCTION "public"."generate_order_number_saat_tabanli_20260906"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."generate_order_number_saat_tabanli_20260906"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_admin_users"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_admin_users"() TO "service_role";



GRANT ALL ON FUNCTION "public"."get_category_counts"() TO "anon";
GRANT ALL ON FUNCTION "public"."get_category_counts"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_category_counts"() TO "service_role";



GRANT ALL ON FUNCTION "public"."get_display_prices"("p_product_ids" "uuid"[]) TO "anon";
GRANT ALL ON FUNCTION "public"."get_display_prices"("p_product_ids" "uuid"[]) TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_display_prices"("p_product_ids" "uuid"[]) TO "service_role";



GRANT ALL ON FUNCTION "public"."get_family_detail"("p_slug" "text", "p_lang" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."get_family_detail"("p_slug" "text", "p_lang" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_family_detail"("p_slug" "text", "p_lang" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."get_product_families_enriched"("p_category_ids" "uuid"[], "p_limit" integer, "p_offset" integer, "p_search_query" "text", "p_brand" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."get_product_families_enriched"("p_category_ids" "uuid"[], "p_limit" integer, "p_offset" integer, "p_search_query" "text", "p_brand" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_product_families_enriched"("p_category_ids" "uuid"[], "p_limit" integer, "p_offset" integer, "p_search_query" "text", "p_brand" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."get_search_suggestions"("p_q" "text", "p_limit" integer) TO "anon";
GRANT ALL ON FUNCTION "public"."get_search_suggestions"("p_q" "text", "p_limit" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_search_suggestions"("p_q" "text", "p_limit" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_user_role"("user_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_user_role"("user_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."handle_new_user_metadata"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."handle_new_user_metadata"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."handle_new_user_profile"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."handle_new_user_profile"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."handle_supabase_webhook"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."handle_supabase_webhook"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."hesap_taleplerim"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."hesap_taleplerim"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."hesap_taleplerim"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."iade_istemci_kayit_bekcisi"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."iade_istemci_kayit_bekcisi"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."increment_coupon_usage"("p_code" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."increment_coupon_usage"("p_code" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."increment_error_group_count"("p_group_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."increment_error_group_count"("p_group_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."increment_error_group_count"("p_group_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."is_admin"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."is_admin"() TO "service_role";
GRANT ALL ON FUNCTION "public"."is_admin"() TO "authenticated";



REVOKE ALL ON FUNCTION "public"."is_admin_claim"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."is_admin_claim"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_admin_claim"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."is_admin_user"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."is_admin_user"() TO "service_role";
GRANT ALL ON FUNCTION "public"."is_admin_user"() TO "authenticated";



REVOKE ALL ON FUNCTION "public"."is_staff_user"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."is_staff_user"() TO "service_role";
GRANT ALL ON FUNCTION "public"."is_staff_user"() TO "authenticated";



REVOKE ALL ON FUNCTION "public"."is_user_admin"("user_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."is_user_admin"("user_id" "uuid") TO "service_role";
GRANT ALL ON FUNCTION "public"."is_user_admin"("user_id" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."istemci_yazma_bekcisi"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."istemci_yazma_bekcisi"() TO "service_role";



GRANT ALL ON FUNCTION "public"."jwt_price_segment"() TO "anon";
GRANT ALL ON FUNCTION "public"."jwt_price_segment"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."jwt_price_segment"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."katalog_dogrulama_tetik"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."katalog_ic_kolon"("p_tablo" "text", "p_kolon" "text") FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."katalog_isle"("p_tenant_id" "uuid", "p_tablo" "text", "p_satirlar" "jsonb", "p_sinif" "text", "p_yaz" boolean) FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."katalog_onizle"("p_tenant_id" "uuid", "p_tablo" "text", "p_satirlar" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."katalog_onizle"("p_tenant_id" "uuid", "p_tablo" "text", "p_satirlar" "jsonb") TO "authenticated";
GRANT ALL ON FUNCTION "public"."katalog_onizle"("p_tenant_id" "uuid", "p_tablo" "text", "p_satirlar" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."katalog_panel_model_liste"("p_tenant" "uuid", "p_ara" "text", "p_durum" "text", "p_kaynak" "text", "p_aile_id" "uuid", "p_fotosuz" boolean, "p_teklif_modu" boolean, "p_sirala" "text", "p_yon" "text", "p_sayfa" integer, "p_boyut" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."katalog_panel_model_liste"("p_tenant" "uuid", "p_ara" "text", "p_durum" "text", "p_kaynak" "text", "p_aile_id" "uuid", "p_fotosuz" boolean, "p_teklif_modu" boolean, "p_sirala" "text", "p_yon" "text", "p_sayfa" integer, "p_boyut" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."katalog_panel_model_liste"("p_tenant" "uuid", "p_ara" "text", "p_durum" "text", "p_kaynak" "text", "p_aile_id" "uuid", "p_fotosuz" boolean, "p_teklif_modu" boolean, "p_sirala" "text", "p_yon" "text", "p_sayfa" integer, "p_boyut" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."katalog_panel_model_oku"("p_tenant" "uuid", "p_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."katalog_panel_model_oku"("p_tenant" "uuid", "p_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."katalog_panel_model_oku"("p_tenant" "uuid", "p_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."katalog_satir_dogrula"("p_tablo" "text", "p_satir" "jsonb", "p_eski" "jsonb") FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."katalog_silme_engeli"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."katalog_tablo_kurali"("p_tablo" "text") FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."katalog_tablo_kurali"("p_tablo" "text", "p_eski" "jsonb") FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."katalog_tablolar"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."katalog_tazeleme_bosalt"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."katalog_tazeleme_durum"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."katalog_tazeleme_kuyrukla"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."katalog_tazeleme_yeniden_silahlandir"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."katalog_urun_ekle"("p_tenant_id" "uuid", "p_satir" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."katalog_urun_ekle"("p_tenant_id" "uuid", "p_satir" "jsonb") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."katalog_urun_guncelle"("p_tenant_id" "uuid", "p_id" "uuid", "p_alanlar" "jsonb", "p_beklenen_guncelleme" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."katalog_urun_guncelle"("p_tenant_id" "uuid", "p_id" "uuid", "p_alanlar" "jsonb", "p_beklenen_guncelleme" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."katalog_yetki_coz"("p_tenant_id" "uuid", "p_kaynak" "text") FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."katalog_yukle"("p_tenant_id" "uuid", "p_tablo" "text", "p_satirlar" "jsonb", "p_kaynak" "text", "p_kuru_kosu" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."katalog_yukle"("p_tenant_id" "uuid", "p_tablo" "text", "p_satirlar" "jsonb", "p_kaynak" "text", "p_kuru_kosu" boolean) TO "authenticated";
GRANT ALL ON FUNCTION "public"."katalog_yukle"("p_tenant_id" "uuid", "p_tablo" "text", "p_satirlar" "jsonb", "p_kaynak" "text", "p_kuru_kosu" boolean) TO "service_role";



REVOKE ALL ON FUNCTION "public"."maliyet_yenile"("p_satirlar" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."maliyet_yenile"("p_satirlar" "jsonb") TO "authenticated";
GRANT ALL ON FUNCTION "public"."maliyet_yenile"("p_satirlar" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."misafir_kargo_kurus_ayir"("p_brut_kurus" bigint, "p_kdv_orani" numeric) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."misafir_kargo_kurus_ayir"("p_brut_kurus" bigint, "p_kdv_orani" numeric) TO "service_role";



REVOKE ALL ON FUNCTION "public"."misafir_kurus"("p_tutar" numeric) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."misafir_kurus"("p_tutar" numeric) TO "service_role";



REVOKE ALL ON FUNCTION "public"."misafir_sepet_temizle"("p_parti" integer, "p_azami_parti" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."misafir_sepet_temizle"("p_parti" integer, "p_azami_parti" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."misafir_siparis_anonimlestir"("p_tenant_id" "uuid", "p_siparis_id" "uuid", "p_eposta" "text", "p_silme_talebi" boolean, "p_saklama_yil" integer, "p_dry_run" boolean, "p_yapan" "text", "p_talep_id" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."misafir_siparis_anonimlestir"("p_tenant_id" "uuid", "p_siparis_id" "uuid", "p_eposta" "text", "p_silme_talebi" boolean, "p_saklama_yil" integer, "p_dry_run" boolean, "p_yapan" "text", "p_talep_id" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."misafir_siparis_olustur"("p_sepet_id" "uuid", "p_tenant_id" "uuid", "p_belirtec_ozeti" "text", "p_user_id" "uuid", "p_musteri_adi" "text", "p_eposta" "text", "p_telefon" "text", "p_teslimat_adresi" "jsonb", "p_fatura_adresi" "jsonb", "p_fatura_bilgisi" "jsonb", "p_fatura_tipi" "text", "p_yasal_onay_kaydi" "jsonb", "p_on_bilgi_kopyasi" "text", "p_conversation_id" "text", "p_dil" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."misafir_siparis_olustur"("p_sepet_id" "uuid", "p_tenant_id" "uuid", "p_belirtec_ozeti" "text", "p_user_id" "uuid", "p_musteri_adi" "text", "p_eposta" "text", "p_telefon" "text", "p_teslimat_adresi" "jsonb", "p_fatura_adresi" "jsonb", "p_fatura_bilgisi" "jsonb", "p_fatura_tipi" "text", "p_yasal_onay_kaydi" "jsonb", "p_on_bilgi_kopyasi" "text", "p_conversation_id" "text", "p_dil" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."normalize_product_threshold_overrides"() TO "anon";
GRANT ALL ON FUNCTION "public"."normalize_product_threshold_overrides"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."normalize_product_threshold_overrides"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."notify_order_paid"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."notify_order_paid"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."notify_quote_published"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."notify_quote_published"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."notify_quote_request_created"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."notify_quote_request_created"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."panel_yonetici_kiracisi"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."panel_yonetici_kiracisi"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."panel_yonetici_kiracisi"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."payment_debug_izin_listesi"("p_debug" "jsonb") FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."process_goods_receipt"("p_po_id" "uuid", "p_document_no" "text", "p_lines" "jsonb", "p_note" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."process_goods_receipt"("p_po_id" "uuid", "p_document_no" "text", "p_lines" "jsonb", "p_note" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."process_goods_receipt"("p_po_id" "uuid", "p_document_no" "text", "p_lines" "jsonb", "p_note" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."process_order_stock_reduction"("p_order_id" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."process_order_stock_reduction"("p_order_id" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."process_order_stock_restore"("p_order_id" "text", "p_reason" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."process_order_stock_restore"("p_order_id" "text", "p_reason" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."process_order_stock_restore"("p_order_id" "text", "p_reason" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."product_costs_senkron"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."product_costs_senkron"() TO "service_role";



GRANT ALL ON FUNCTION "public"."product_families_single_level_guard"() TO "anon";
GRANT ALL ON FUNCTION "public"."product_families_single_level_guard"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."product_families_single_level_guard"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."quote_items_durum_kilidi"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."quote_items_durum_kilidi"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."rate_limits_temizle"("p_saklama" interval) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."rate_limits_temizle"("p_saklama" interval) TO "service_role";



REVOKE ALL ON FUNCTION "public"."reverse_inventory_batch"("p_batch_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."reverse_inventory_batch"("p_batch_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."reverse_inventory_batch"("p_batch_id" "uuid", "p_max_minutes" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."reverse_inventory_batch"("p_batch_id" "uuid", "p_max_minutes" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."riza_durumum"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."riza_durumum"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."riza_durumum"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."riza_geri_al"("p_tur" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."riza_geri_al"("p_tur" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."riza_geri_al"("p_tur" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."riza_ver"("p_tur" "text", "p_metin_surumu" "text", "p_metin_hash" "text", "p_kaynak" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."riza_ver"("p_tur" "text", "p_metin_surumu" "text", "p_metin_hash" "text", "p_kaynak" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."riza_ver"("p_tur" "text", "p_metin_surumu" "text", "p_metin_hash" "text", "p_kaynak" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."satis_kipi_oku"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."satis_kipi_oku"() TO "service_role";
GRANT ALL ON FUNCTION "public"."satis_kipi_oku"() TO "anon";
GRANT ALL ON FUNCTION "public"."satis_kipi_oku"() TO "authenticated";



REVOKE ALL ON FUNCTION "public"."satis_talep_imha"("p_parti" integer, "p_azami_parti" integer, "p_butce_sn" numeric) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."satis_talep_imha"("p_parti" integer, "p_azami_parti" integer, "p_butce_sn" numeric) TO "service_role";



REVOKE ALL ON FUNCTION "public"."satis_talep_sil_iletisim"("p_tenant_id" "uuid", "p_eposta" "text", "p_telefon" "text", "p_silme" boolean, "p_beklenen" integer, "p_basvuru_id" "uuid", "p_yapan" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."satis_talep_sil_iletisim"("p_tenant_id" "uuid", "p_eposta" "text", "p_telefon" "text", "p_silme" boolean, "p_beklenen" integer, "p_basvuru_id" "uuid", "p_yapan" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."set_order_number"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."set_order_number"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."set_stock"("p_product_id" "uuid", "p_new_qty" integer, "p_reason" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."set_stock"("p_product_id" "uuid", "p_new_qty" integer, "p_reason" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."set_stock"("p_product_id" "uuid", "p_new_qty" integer, "p_reason" "text", "p_batch_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."set_stock"("p_product_id" "uuid", "p_new_qty" integer, "p_reason" "text", "p_batch_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."set_updated_at"() TO "anon";
GRANT ALL ON FUNCTION "public"."set_updated_at"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_updated_at"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."set_user_admin_role"("user_id" "uuid", "new_role" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."set_user_admin_role"("user_id" "uuid", "new_role" "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."set_user_admin_role"("user_id" "uuid", "new_role" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."set_user_role"("user_id" "uuid", "new_role" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."set_user_role"("user_id" "uuid", "new_role" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."stamp_order_paid_at"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."stamp_order_paid_at"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."stamp_quote_published"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."stamp_quote_published"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."submit_contact_message"("p_name" "text", "p_message" "text", "p_email" "text", "p_phone" "text", "p_company" "text", "p_city" "text", "p_application_area" "text", "p_subject" "text", "p_consent" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."submit_contact_message"("p_name" "text", "p_message" "text", "p_email" "text", "p_phone" "text", "p_company" "text", "p_city" "text", "p_application_area" "text", "p_subject" "text", "p_consent" boolean) TO "anon";
GRANT ALL ON FUNCTION "public"."submit_contact_message"("p_name" "text", "p_message" "text", "p_email" "text", "p_phone" "text", "p_company" "text", "p_city" "text", "p_application_area" "text", "p_subject" "text", "p_consent" boolean) TO "authenticated";
GRANT ALL ON FUNCTION "public"."submit_contact_message"("p_name" "text", "p_message" "text", "p_email" "text", "p_phone" "text", "p_company" "text", "p_city" "text", "p_application_area" "text", "p_subject" "text", "p_consent" boolean) TO "service_role";



REVOKE ALL ON FUNCTION "public"."teklif_kabul_belirtec_ver"("p_tenant_id" "uuid", "p_quote_id" "uuid", "p_belirtec_ozeti" "text", "p_son_kullanma" timestamp with time zone) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."teklif_kabul_belirtec_ver"("p_tenant_id" "uuid", "p_quote_id" "uuid", "p_belirtec_ozeti" "text", "p_son_kullanma" timestamp with time zone) TO "service_role";



REVOKE ALL ON FUNCTION "public"."teklif_kabul_eylem_kaydet"("p_tenant_id" "uuid", "p_eylem" "text", "p_belirtec_ozeti" "text", "p_kod_ozeti" "text", "p_istek_ip" "inet", "p_gorulen_revizyon" integer, "p_gorulen_toplam" numeric, "p_ad" "text", "p_unvan" "text", "p_onaylar" "jsonb", "p_beyan_surumu" "text", "p_beyan_ozeti" "text", "p_metin" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."teklif_kabul_eylem_kaydet"("p_tenant_id" "uuid", "p_eylem" "text", "p_belirtec_ozeti" "text", "p_kod_ozeti" "text", "p_istek_ip" "inet", "p_gorulen_revizyon" integer, "p_gorulen_toplam" numeric, "p_ad" "text", "p_unvan" "text", "p_onaylar" "jsonb", "p_beyan_surumu" "text", "p_beyan_ozeti" "text", "p_metin" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."teklif_kabul_kaniti_degismez"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."teklif_kabul_kaniti_maskele"("p_tenant_id" "uuid", "p_quote_id" "uuid", "p_neden" "text", "p_aktor" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."teklif_kabul_kaniti_maskele"("p_tenant_id" "uuid", "p_quote_id" "uuid", "p_neden" "text", "p_aktor" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."teklif_kabul_kod_kontrol"("p_belirtec_id" "uuid", "p_amac" "text", "p_kod_ozeti" "text") FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."teklif_kabul_kod_ver"("p_tenant_id" "uuid", "p_belirtec_ozeti" "text", "p_amac" "text", "p_kod_ozeti" "text", "p_kanal" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."teklif_kabul_kod_ver"("p_tenant_id" "uuid", "p_belirtec_ozeti" "text", "p_amac" "text", "p_kod_ozeti" "text", "p_kanal" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."teklif_kabul_sinir"("p_ad" "text") FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."teklif_suresi_doldu"("p_valid_until" timestamp with time zone) FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."tg_arama_aile_kuyrukla"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."tg_arama_aile_kuyrukla"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."tg_arama_kategori_kuyrukla"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."tg_arama_kategori_kuyrukla"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."tg_arama_metin_doldur"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."tg_arama_metin_doldur"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."tg_arama_urun_tazele"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."tg_arama_urun_tazele"() TO "service_role";



GRANT ALL ON FUNCTION "public"."tg_categories_set_level"() TO "anon";
GRANT ALL ON FUNCTION "public"."tg_categories_set_level"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."tg_categories_set_level"() TO "service_role";



GRANT ALL ON FUNCTION "public"."tg_set_updated_at"() TO "anon";
GRANT ALL ON FUNCTION "public"."tg_set_updated_at"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."tg_set_updated_at"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."tg_url_takma_ad_yaz"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."tg_url_takma_ad_yaz"() TO "service_role";



GRANT ALL ON FUNCTION "public"."touch_product_prices_computed_at"() TO "anon";
GRANT ALL ON FUNCTION "public"."touch_product_prices_computed_at"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."touch_product_prices_computed_at"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."update_inventory_settings"("p_default_low_stock_threshold" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."update_inventory_settings"("p_default_low_stock_threshold" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."update_inventory_thresholds"("p_default" integer, "p_reset_overrides" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."update_inventory_thresholds"("p_default" integer, "p_reset_overrides" boolean) TO "service_role";



GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "service_role";



GRANT ALL ON FUNCTION "public"."update_user_profiles_updated_at"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_user_profiles_updated_at"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_user_profiles_updated_at"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."url_takma_ad_coz"("p_tur" "text", "p_dil" "text", "p_eski_slug" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."url_takma_ad_coz"("p_tur" "text", "p_dil" "text", "p_eski_slug" "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."url_takma_ad_coz"("p_tur" "text", "p_dil" "text", "p_eski_slug" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."url_takma_ad_coz"("p_tur" "text", "p_dil" "text", "p_eski_slug" "text") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."url_takma_adlari_listele"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."url_takma_adlari_listele"() TO "service_role";
GRANT ALL ON FUNCTION "public"."url_takma_adlari_listele"() TO "anon";
GRANT ALL ON FUNCTION "public"."url_takma_adlari_listele"() TO "authenticated";



REVOKE ALL ON FUNCTION "public"."user_invoice_profiles_ensure_single_default"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."user_invoice_profiles_ensure_single_default"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."venthub_orders_monoton_durum"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."venthub_orders_monoton_durum"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."vitrin_fiyat"("p_model_idleri" "uuid"[]) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."vitrin_fiyat"("p_model_idleri" "uuid"[]) TO "service_role";
GRANT ALL ON FUNCTION "public"."vitrin_fiyat"("p_model_idleri" "uuid"[]) TO "anon";
GRANT ALL ON FUNCTION "public"."vitrin_fiyat"("p_model_idleri" "uuid"[]) TO "authenticated";



REVOKE ALL ON FUNCTION "public"."vitrin_fiyat_kiraci"("p_tenant_id" "uuid", "p_model_idleri" "uuid"[]) FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."webhook_olay_tuket"("p_zaman" "text", "p_govde" "text", "p_imza" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."webhook_olay_tuket"("p_zaman" "text", "p_govde" "text", "p_imza" "text") TO "service_role";
GRANT ALL ON FUNCTION "public"."webhook_olay_tuket"("p_zaman" "text", "p_govde" "text", "p_imza" "text") TO "anon";






























GRANT ALL ON TABLE "public"."_migration_ledger" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."admin_audit_log" TO "authenticated";
GRANT ALL ON TABLE "public"."admin_audit_log" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."user_profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."user_profiles" TO "service_role";
GRANT SELECT ON TABLE "public"."user_profiles" TO "supabase_auth_admin";



GRANT SELECT ON TABLE "public"."admin_users" TO "service_role";



GRANT SELECT ON TABLE "public"."brands" TO "anon";
GRANT SELECT ON TABLE "public"."brands" TO "authenticated";
GRANT ALL ON TABLE "public"."brands" TO "service_role";



GRANT ALL ON TABLE "public"."cari" TO "service_role";
GRANT SELECT ON TABLE "public"."cari" TO "authenticated";



GRANT INSERT("tenant_id") ON TABLE "public"."cari" TO "authenticated";



GRANT INSERT("tur"),UPDATE("tur") ON TABLE "public"."cari" TO "authenticated";



GRANT INSERT("unvan"),UPDATE("unvan") ON TABLE "public"."cari" TO "authenticated";



GRANT INSERT("kisa_ad"),UPDATE("kisa_ad") ON TABLE "public"."cari" TO "authenticated";



GRANT INSERT("vergi_dairesi"),UPDATE("vergi_dairesi") ON TABLE "public"."cari" TO "authenticated";



GRANT INSERT("vergi_no"),UPDATE("vergi_no") ON TABLE "public"."cari" TO "authenticated";



GRANT INSERT("efatura"),UPDATE("efatura") ON TABLE "public"."cari" TO "authenticated";



GRANT INSERT("senaryo"),UPDATE("senaryo") ON TABLE "public"."cari" TO "authenticated";



GRANT INSERT("e_irsaliye"),UPDATE("e_irsaliye") ON TABLE "public"."cari" TO "authenticated";



GRANT INSERT("bayi"),UPDATE("bayi") ON TABLE "public"."cari" TO "authenticated";



GRANT INSERT("sektor"),UPDATE("sektor") ON TABLE "public"."cari" TO "authenticated";



GRANT INSERT("web"),UPDATE("web") ON TABLE "public"."cari" TO "authenticated";



GRANT INSERT("ana_cari_id"),UPDATE("ana_cari_id") ON TABLE "public"."cari" TO "authenticated";



GRANT INSERT("kanal"),UPDATE("kanal") ON TABLE "public"."cari" TO "authenticated";



GRANT INSERT("teslim"),UPDATE("teslim") ON TABLE "public"."cari" TO "authenticated";



GRANT INSERT("uyari"),UPDATE("uyari") ON TABLE "public"."cari" TO "authenticated";



GRANT INSERT("roller"),UPDATE("roller") ON TABLE "public"."cari" TO "authenticated";



GRANT INSERT("grup"),UPDATE("grup") ON TABLE "public"."cari" TO "authenticated";



GRANT INSERT("para"),UPDATE("para") ON TABLE "public"."cari" TO "authenticated";



GRANT INSERT("sorumlu_id"),UPDATE("sorumlu_id") ON TABLE "public"."cari" TO "authenticated";



GRANT INSERT("etiket"),UPDATE("etiket") ON TABLE "public"."cari" TO "authenticated";



GRANT INSERT("aciklama"),UPDATE("aciklama") ON TABLE "public"."cari" TO "authenticated";



GRANT INSERT("pasif"),UPDATE("pasif") ON TABLE "public"."cari" TO "authenticated";



GRANT INSERT("fatura_unvan"),UPDATE("fatura_unvan") ON TABLE "public"."cari" TO "authenticated";



GRANT INSERT("fatura_eposta"),UPDATE("fatura_eposta") ON TABLE "public"."cari" TO "authenticated";



GRANT INSERT("fatura_etiket"),UPDATE("fatura_etiket") ON TABLE "public"."cari" TO "authenticated";



GRANT ALL ON TABLE "public"."cari_adres" TO "service_role";
GRANT SELECT,DELETE ON TABLE "public"."cari_adres" TO "authenticated";



GRANT INSERT("tenant_id") ON TABLE "public"."cari_adres" TO "authenticated";



GRANT INSERT("cari_id") ON TABLE "public"."cari_adres" TO "authenticated";



GRANT INSERT("tur"),UPDATE("tur") ON TABLE "public"."cari_adres" TO "authenticated";



GRANT INSERT("ad"),UPDATE("ad") ON TABLE "public"."cari_adres" TO "authenticated";



GRANT INSERT("adres"),UPDATE("adres") ON TABLE "public"."cari_adres" TO "authenticated";



GRANT INSERT("posta_kodu"),UPDATE("posta_kodu") ON TABLE "public"."cari_adres" TO "authenticated";



GRANT INSERT("ilce"),UPDATE("ilce") ON TABLE "public"."cari_adres" TO "authenticated";



GRANT INSERT("il"),UPDATE("il") ON TABLE "public"."cari_adres" TO "authenticated";



GRANT INSERT("ulke"),UPDATE("ulke") ON TABLE "public"."cari_adres" TO "authenticated";



GRANT INSERT("birincil"),UPDATE("birincil") ON TABLE "public"."cari_adres" TO "authenticated";



GRANT ALL ON TABLE "public"."cari_banka" TO "service_role";



GRANT ALL ON TABLE "public"."cari_finans" TO "service_role";



GRANT ALL ON TABLE "public"."cari_teminat" TO "service_role";



GRANT ALL ON TABLE "public"."cari_yetkili" TO "service_role";
GRANT SELECT,DELETE ON TABLE "public"."cari_yetkili" TO "authenticated";



GRANT INSERT("tenant_id") ON TABLE "public"."cari_yetkili" TO "authenticated";



GRANT INSERT("cari_id") ON TABLE "public"."cari_yetkili" TO "authenticated";



GRANT INSERT("ad"),UPDATE("ad") ON TABLE "public"."cari_yetkili" TO "authenticated";



GRANT INSERT("unvan"),UPDATE("unvan") ON TABLE "public"."cari_yetkili" TO "authenticated";



GRANT INSERT("tel"),UPDATE("tel") ON TABLE "public"."cari_yetkili" TO "authenticated";



GRANT INSERT("eposta"),UPDATE("eposta") ON TABLE "public"."cari_yetkili" TO "authenticated";



GRANT INSERT("birincil"),UPDATE("birincil") ON TABLE "public"."cari_yetkili" TO "authenticated";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."cart_items" TO "authenticated";
GRANT ALL ON TABLE "public"."cart_items" TO "service_role";



GRANT SELECT ON TABLE "public"."categories" TO "anon";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."categories" TO "authenticated";
GRANT ALL ON TABLE "public"."categories" TO "service_role";



GRANT SELECT ON TABLE "public"."category_mapping_rules" TO "authenticated";
GRANT ALL ON TABLE "public"."category_mapping_rules" TO "service_role";



GRANT SELECT ON TABLE "public"."client_errors" TO "authenticated";
GRANT ALL ON TABLE "public"."client_errors" TO "service_role";



GRANT ALL ON TABLE "public"."contact_messages" TO "service_role";
GRANT SELECT ON TABLE "public"."contact_messages" TO "authenticated";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."coupons" TO "authenticated";
GRANT ALL ON TABLE "public"."coupons" TO "service_role";



GRANT SELECT ON TABLE "public"."currency_rates" TO "anon";
GRANT SELECT ON TABLE "public"."currency_rates" TO "authenticated";
GRANT ALL ON TABLE "public"."currency_rates" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."data_subject_requests" TO "authenticated";
GRANT ALL ON TABLE "public"."data_subject_requests" TO "service_role";



GRANT INSERT("user_id") ON TABLE "public"."data_subject_requests" TO "authenticated";



GRANT INSERT("applicant_email") ON TABLE "public"."data_subject_requests" TO "authenticated";



GRANT INSERT("request_type") ON TABLE "public"."data_subject_requests" TO "authenticated";



GRANT ALL ON TABLE "public"."erp_sayac" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."error_groups" TO "authenticated";
GRANT ALL ON TABLE "public"."error_groups" TO "service_role";



GRANT ALL ON TABLE "public"."firma_ayar" TO "service_role";
GRANT SELECT ON TABLE "public"."firma_ayar" TO "authenticated";



GRANT INSERT("tenant_id") ON TABLE "public"."firma_ayar" TO "authenticated";



GRANT INSERT("alan") ON TABLE "public"."firma_ayar" TO "authenticated";



GRANT INSERT("deger"),UPDATE("deger") ON TABLE "public"."firma_ayar" TO "authenticated";



GRANT SELECT ON TABLE "public"."goods_receipts" TO "anon";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."goods_receipts" TO "authenticated";
GRANT ALL ON TABLE "public"."goods_receipts" TO "service_role";



GRANT ALL ON TABLE "public"."icerik_yasal" TO "service_role";



GRANT SELECT("id") ON TABLE "public"."icerik_yasal" TO "anon";
GRANT SELECT("id") ON TABLE "public"."icerik_yasal" TO "authenticated";



GRANT SELECT("tenant_id") ON TABLE "public"."icerik_yasal" TO "anon";
GRANT SELECT("tenant_id") ON TABLE "public"."icerik_yasal" TO "authenticated";



GRANT SELECT("kod") ON TABLE "public"."icerik_yasal" TO "anon";
GRANT SELECT("kod") ON TABLE "public"."icerik_yasal" TO "authenticated";



GRANT SELECT("baslik_tr") ON TABLE "public"."icerik_yasal" TO "anon";
GRANT SELECT("baslik_tr") ON TABLE "public"."icerik_yasal" TO "authenticated";



GRANT SELECT("baslik_en") ON TABLE "public"."icerik_yasal" TO "anon";
GRANT SELECT("baslik_en") ON TABLE "public"."icerik_yasal" TO "authenticated";



GRANT SELECT("govde_tr") ON TABLE "public"."icerik_yasal" TO "anon";
GRANT SELECT("govde_tr") ON TABLE "public"."icerik_yasal" TO "authenticated";



GRANT SELECT("govde_en") ON TABLE "public"."icerik_yasal" TO "anon";
GRANT SELECT("govde_en") ON TABLE "public"."icerik_yasal" TO "authenticated";



GRANT SELECT("surum") ON TABLE "public"."icerik_yasal" TO "anon";
GRANT SELECT("surum") ON TABLE "public"."icerik_yasal" TO "authenticated";



GRANT SELECT("yururluk") ON TABLE "public"."icerik_yasal" TO "anon";
GRANT SELECT("yururluk") ON TABLE "public"."icerik_yasal" TO "authenticated";



GRANT SELECT("durum") ON TABLE "public"."icerik_yasal" TO "anon";
GRANT SELECT("durum") ON TABLE "public"."icerik_yasal" TO "authenticated";



GRANT SELECT("created_at") ON TABLE "public"."icerik_yasal" TO "anon";
GRANT SELECT("created_at") ON TABLE "public"."icerik_yasal" TO "authenticated";



GRANT SELECT("updated_at") ON TABLE "public"."icerik_yasal" TO "anon";
GRANT SELECT("updated_at") ON TABLE "public"."icerik_yasal" TO "authenticated";



GRANT ALL ON TABLE "public"."icerik_yazi" TO "service_role";



GRANT SELECT("id") ON TABLE "public"."icerik_yazi" TO "anon";
GRANT SELECT("id") ON TABLE "public"."icerik_yazi" TO "authenticated";



GRANT SELECT("tenant_id") ON TABLE "public"."icerik_yazi" TO "anon";
GRANT SELECT("tenant_id") ON TABLE "public"."icerik_yazi" TO "authenticated";



GRANT SELECT("kod") ON TABLE "public"."icerik_yazi" TO "anon";
GRANT SELECT("kod") ON TABLE "public"."icerik_yazi" TO "authenticated";



GRANT SELECT("tur") ON TABLE "public"."icerik_yazi" TO "anon";
GRANT SELECT("tur") ON TABLE "public"."icerik_yazi" TO "authenticated";



GRANT SELECT("raf") ON TABLE "public"."icerik_yazi" TO "anon";
GRANT SELECT("raf") ON TABLE "public"."icerik_yazi" TO "authenticated";



GRANT SELECT("slug_tr") ON TABLE "public"."icerik_yazi" TO "anon";
GRANT SELECT("slug_tr") ON TABLE "public"."icerik_yazi" TO "authenticated";



GRANT SELECT("slug_en") ON TABLE "public"."icerik_yazi" TO "anon";
GRANT SELECT("slug_en") ON TABLE "public"."icerik_yazi" TO "authenticated";



GRANT SELECT("baslik_tr") ON TABLE "public"."icerik_yazi" TO "anon";
GRANT SELECT("baslik_tr") ON TABLE "public"."icerik_yazi" TO "authenticated";



GRANT SELECT("baslik_en") ON TABLE "public"."icerik_yazi" TO "anon";
GRANT SELECT("baslik_en") ON TABLE "public"."icerik_yazi" TO "authenticated";



GRANT SELECT("ozet_tr") ON TABLE "public"."icerik_yazi" TO "anon";
GRANT SELECT("ozet_tr") ON TABLE "public"."icerik_yazi" TO "authenticated";



GRANT SELECT("ozet_en") ON TABLE "public"."icerik_yazi" TO "anon";
GRANT SELECT("ozet_en") ON TABLE "public"."icerik_yazi" TO "authenticated";



GRANT SELECT("govde") ON TABLE "public"."icerik_yazi" TO "anon";
GRANT SELECT("govde") ON TABLE "public"."icerik_yazi" TO "authenticated";



GRANT SELECT("sss") ON TABLE "public"."icerik_yazi" TO "anon";
GRANT SELECT("sss") ON TABLE "public"."icerik_yazi" TO "authenticated";



GRANT SELECT("vurgu") ON TABLE "public"."icerik_yazi" TO "anon";
GRANT SELECT("vurgu") ON TABLE "public"."icerik_yazi" TO "authenticated";



GRANT SELECT("kaynaklar") ON TABLE "public"."icerik_yazi" TO "anon";
GRANT SELECT("kaynaklar") ON TABLE "public"."icerik_yazi" TO "authenticated";



GRANT SELECT("yayin_tarihi") ON TABLE "public"."icerik_yazi" TO "anon";
GRANT SELECT("yayin_tarihi") ON TABLE "public"."icerik_yazi" TO "authenticated";



GRANT SELECT("okuma_dk") ON TABLE "public"."icerik_yazi" TO "anon";
GRANT SELECT("okuma_dk") ON TABLE "public"."icerik_yazi" TO "authenticated";



GRANT SELECT("durum") ON TABLE "public"."icerik_yazi" TO "anon";
GRANT SELECT("durum") ON TABLE "public"."icerik_yazi" TO "authenticated";



GRANT SELECT("created_at") ON TABLE "public"."icerik_yazi" TO "anon";
GRANT SELECT("created_at") ON TABLE "public"."icerik_yazi" TO "authenticated";



GRANT SELECT("updated_at") ON TABLE "public"."icerik_yazi" TO "anon";
GRANT SELECT("updated_at") ON TABLE "public"."icerik_yazi" TO "authenticated";



GRANT SELECT("kart_ozeti_tr") ON TABLE "public"."icerik_yazi" TO "anon";
GRANT SELECT("kart_ozeti_tr") ON TABLE "public"."icerik_yazi" TO "authenticated";



GRANT SELECT("kart_ozeti_en") ON TABLE "public"."icerik_yazi" TO "anon";
GRANT SELECT("kart_ozeti_en") ON TABLE "public"."icerik_yazi" TO "authenticated";



GRANT SELECT("guncelleme_tarihi") ON TABLE "public"."icerik_yazi" TO "anon";
GRANT SELECT("guncelleme_tarihi") ON TABLE "public"."icerik_yazi" TO "authenticated";



GRANT SELECT("tarih_gizli") ON TABLE "public"."icerik_yazi" TO "anon";
GRANT SELECT("tarih_gizli") ON TABLE "public"."icerik_yazi" TO "authenticated";



GRANT ALL ON TABLE "public"."icerik_yazi_aile" TO "service_role";



GRANT SELECT("id") ON TABLE "public"."icerik_yazi_aile" TO "anon";
GRANT SELECT("id") ON TABLE "public"."icerik_yazi_aile" TO "authenticated";



GRANT SELECT("tenant_id") ON TABLE "public"."icerik_yazi_aile" TO "anon";
GRANT SELECT("tenant_id") ON TABLE "public"."icerik_yazi_aile" TO "authenticated";



GRANT SELECT("yazi_id") ON TABLE "public"."icerik_yazi_aile" TO "anon";
GRANT SELECT("yazi_id") ON TABLE "public"."icerik_yazi_aile" TO "authenticated";



GRANT SELECT("aile_id") ON TABLE "public"."icerik_yazi_aile" TO "anon";
GRANT SELECT("aile_id") ON TABLE "public"."icerik_yazi_aile" TO "authenticated";



GRANT SELECT("sira") ON TABLE "public"."icerik_yazi_aile" TO "anon";
GRANT SELECT("sira") ON TABLE "public"."icerik_yazi_aile" TO "authenticated";



GRANT SELECT("durum") ON TABLE "public"."icerik_yazi_aile" TO "anon";
GRANT SELECT("durum") ON TABLE "public"."icerik_yazi_aile" TO "authenticated";



GRANT SELECT("created_at") ON TABLE "public"."icerik_yazi_aile" TO "anon";
GRANT SELECT("created_at") ON TABLE "public"."icerik_yazi_aile" TO "authenticated";



GRANT SELECT("updated_at") ON TABLE "public"."icerik_yazi_aile" TO "anon";
GRANT SELECT("updated_at") ON TABLE "public"."icerik_yazi_aile" TO "authenticated";



GRANT SELECT ON TABLE "public"."inventory_movements" TO "authenticated";
GRANT ALL ON TABLE "public"."inventory_movements" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."inventory_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."inventory_settings" TO "service_role";



GRANT ALL ON TABLE "public"."product_costs" TO "service_role";
GRANT SELECT ON TABLE "public"."product_costs" TO "authenticated";



GRANT SELECT ON TABLE "public"."inventory_summary" TO "authenticated";
GRANT SELECT ON TABLE "public"."inventory_summary" TO "service_role";



GRANT SELECT ON TABLE "public"."venthub_order_items" TO "authenticated";
GRANT ALL ON TABLE "public"."venthub_order_items" TO "service_role";



GRANT SELECT ON TABLE "public"."inventory_velocity" TO "authenticated";
GRANT SELECT ON TABLE "public"."inventory_velocity" TO "service_role";



GRANT ALL ON TABLE "public"."katalog_aile" TO "service_role";



GRANT SELECT("id") ON TABLE "public"."katalog_aile" TO "anon";
GRANT SELECT("id") ON TABLE "public"."katalog_aile" TO "authenticated";



GRANT SELECT("tenant_id") ON TABLE "public"."katalog_aile" TO "anon";
GRANT SELECT("tenant_id") ON TABLE "public"."katalog_aile" TO "authenticated";



GRANT SELECT("marka_id") ON TABLE "public"."katalog_aile" TO "anon";
GRANT SELECT("marka_id") ON TABLE "public"."katalog_aile" TO "authenticated";



GRANT SELECT("kategori_id") ON TABLE "public"."katalog_aile" TO "anon";
GRANT SELECT("kategori_id") ON TABLE "public"."katalog_aile" TO "authenticated";



GRANT SELECT("ust_aile_id") ON TABLE "public"."katalog_aile" TO "anon";
GRANT SELECT("ust_aile_id") ON TABLE "public"."katalog_aile" TO "authenticated";



GRANT SELECT("kod") ON TABLE "public"."katalog_aile" TO "anon";
GRANT SELECT("kod") ON TABLE "public"."katalog_aile" TO "authenticated";



GRANT SELECT("seri_kodu") ON TABLE "public"."katalog_aile" TO "anon";
GRANT SELECT("seri_kodu") ON TABLE "public"."katalog_aile" TO "authenticated";



GRANT SELECT("ad_tr") ON TABLE "public"."katalog_aile" TO "anon";
GRANT SELECT("ad_tr") ON TABLE "public"."katalog_aile" TO "authenticated";



GRANT SELECT("ad_en") ON TABLE "public"."katalog_aile" TO "anon";
GRANT SELECT("ad_en") ON TABLE "public"."katalog_aile" TO "authenticated";



GRANT SELECT("kisa_ad_tr") ON TABLE "public"."katalog_aile" TO "anon";
GRANT SELECT("kisa_ad_tr") ON TABLE "public"."katalog_aile" TO "authenticated";



GRANT SELECT("kisa_ad_en") ON TABLE "public"."katalog_aile" TO "anon";
GRANT SELECT("kisa_ad_en") ON TABLE "public"."katalog_aile" TO "authenticated";



GRANT SELECT("slug_tr") ON TABLE "public"."katalog_aile" TO "anon";
GRANT SELECT("slug_tr") ON TABLE "public"."katalog_aile" TO "authenticated";



GRANT SELECT("slug_en") ON TABLE "public"."katalog_aile" TO "anon";
GRANT SELECT("slug_en") ON TABLE "public"."katalog_aile" TO "authenticated";



GRANT SELECT("aciklama_tr") ON TABLE "public"."katalog_aile" TO "anon";
GRANT SELECT("aciklama_tr") ON TABLE "public"."katalog_aile" TO "authenticated";



GRANT SELECT("aciklama_en") ON TABLE "public"."katalog_aile" TO "anon";
GRANT SELECT("aciklama_en") ON TABLE "public"."katalog_aile" TO "authenticated";



GRANT SELECT("kapak_gorsel_yol") ON TABLE "public"."katalog_aile" TO "anon";
GRANT SELECT("kapak_gorsel_yol") ON TABLE "public"."katalog_aile" TO "authenticated";



GRANT SELECT("sira") ON TABLE "public"."katalog_aile" TO "anon";
GRANT SELECT("sira") ON TABLE "public"."katalog_aile" TO "authenticated";



GRANT SELECT("durum") ON TABLE "public"."katalog_aile" TO "anon";
GRANT SELECT("durum") ON TABLE "public"."katalog_aile" TO "authenticated";



GRANT SELECT("created_at") ON TABLE "public"."katalog_aile" TO "anon";
GRANT SELECT("created_at") ON TABLE "public"."katalog_aile" TO "authenticated";



GRANT SELECT("updated_at") ON TABLE "public"."katalog_aile" TO "anon";
GRANT SELECT("updated_at") ON TABLE "public"."katalog_aile" TO "authenticated";



GRANT SELECT("seri_kaydi") ON TABLE "public"."katalog_aile" TO "anon";
GRANT SELECT("seri_kaydi") ON TABLE "public"."katalog_aile" TO "authenticated";



GRANT SELECT("olcu_cizimi") ON TABLE "public"."katalog_aile" TO "anon";
GRANT SELECT("olcu_cizimi") ON TABLE "public"."katalog_aile" TO "authenticated";



GRANT SELECT("tur_sira") ON TABLE "public"."katalog_aile" TO "anon";
GRANT SELECT("tur_sira") ON TABLE "public"."katalog_aile" TO "authenticated";



GRANT ALL ON TABLE "public"."katalog_aile_uygulama" TO "service_role";



GRANT SELECT("id") ON TABLE "public"."katalog_aile_uygulama" TO "anon";
GRANT SELECT("id") ON TABLE "public"."katalog_aile_uygulama" TO "authenticated";



GRANT SELECT("tenant_id") ON TABLE "public"."katalog_aile_uygulama" TO "anon";
GRANT SELECT("tenant_id") ON TABLE "public"."katalog_aile_uygulama" TO "authenticated";



GRANT SELECT("aile_id") ON TABLE "public"."katalog_aile_uygulama" TO "anon";
GRANT SELECT("aile_id") ON TABLE "public"."katalog_aile_uygulama" TO "authenticated";



GRANT SELECT("alan_id") ON TABLE "public"."katalog_aile_uygulama" TO "anon";
GRANT SELECT("alan_id") ON TABLE "public"."katalog_aile_uygulama" TO "authenticated";



GRANT SELECT("durum") ON TABLE "public"."katalog_aile_uygulama" TO "anon";
GRANT SELECT("durum") ON TABLE "public"."katalog_aile_uygulama" TO "authenticated";



GRANT SELECT("created_at") ON TABLE "public"."katalog_aile_uygulama" TO "anon";
GRANT SELECT("created_at") ON TABLE "public"."katalog_aile_uygulama" TO "authenticated";



GRANT SELECT("updated_at") ON TABLE "public"."katalog_aile_uygulama" TO "anon";
GRANT SELECT("updated_at") ON TABLE "public"."katalog_aile_uygulama" TO "authenticated";



GRANT ALL ON TABLE "public"."katalog_fiyat_listesi" TO "service_role";



GRANT SELECT("id") ON TABLE "public"."katalog_fiyat_listesi" TO "authenticated";



GRANT SELECT("tenant_id") ON TABLE "public"."katalog_fiyat_listesi" TO "authenticated";



GRANT SELECT("kod") ON TABLE "public"."katalog_fiyat_listesi" TO "authenticated";



GRANT SELECT("segment") ON TABLE "public"."katalog_fiyat_listesi" TO "authenticated";



GRANT SELECT("para_birimi") ON TABLE "public"."katalog_fiyat_listesi" TO "authenticated";



GRANT SELECT("gecerli_bas") ON TABLE "public"."katalog_fiyat_listesi" TO "authenticated";



GRANT SELECT("gecerli_bit") ON TABLE "public"."katalog_fiyat_listesi" TO "authenticated";



GRANT SELECT("aktif") ON TABLE "public"."katalog_fiyat_listesi" TO "authenticated";



GRANT SELECT("durum") ON TABLE "public"."katalog_fiyat_listesi" TO "authenticated";



GRANT SELECT("created_at") ON TABLE "public"."katalog_fiyat_listesi" TO "authenticated";



GRANT SELECT("updated_at") ON TABLE "public"."katalog_fiyat_listesi" TO "authenticated";



GRANT ALL ON TABLE "public"."katalog_kategori" TO "service_role";



GRANT SELECT("id") ON TABLE "public"."katalog_kategori" TO "anon";
GRANT SELECT("id") ON TABLE "public"."katalog_kategori" TO "authenticated";



GRANT SELECT("tenant_id") ON TABLE "public"."katalog_kategori" TO "anon";
GRANT SELECT("tenant_id") ON TABLE "public"."katalog_kategori" TO "authenticated";



GRANT SELECT("ust_id") ON TABLE "public"."katalog_kategori" TO "anon";
GRANT SELECT("ust_id") ON TABLE "public"."katalog_kategori" TO "authenticated";



GRANT SELECT("kademe") ON TABLE "public"."katalog_kategori" TO "anon";
GRANT SELECT("kademe") ON TABLE "public"."katalog_kategori" TO "authenticated";



GRANT SELECT("kod") ON TABLE "public"."katalog_kategori" TO "anon";
GRANT SELECT("kod") ON TABLE "public"."katalog_kategori" TO "authenticated";



GRANT SELECT("baslik") ON TABLE "public"."katalog_kategori" TO "anon";
GRANT SELECT("baslik") ON TABLE "public"."katalog_kategori" TO "authenticated";



GRANT SELECT("slug_tr") ON TABLE "public"."katalog_kategori" TO "anon";
GRANT SELECT("slug_tr") ON TABLE "public"."katalog_kategori" TO "authenticated";



GRANT SELECT("slug_en") ON TABLE "public"."katalog_kategori" TO "anon";
GRANT SELECT("slug_en") ON TABLE "public"."katalog_kategori" TO "authenticated";



GRANT SELECT("ad_tr") ON TABLE "public"."katalog_kategori" TO "anon";
GRANT SELECT("ad_tr") ON TABLE "public"."katalog_kategori" TO "authenticated";



GRANT SELECT("ad_en") ON TABLE "public"."katalog_kategori" TO "anon";
GRANT SELECT("ad_en") ON TABLE "public"."katalog_kategori" TO "authenticated";



GRANT SELECT("kisa_ad_tr") ON TABLE "public"."katalog_kategori" TO "anon";
GRANT SELECT("kisa_ad_tr") ON TABLE "public"."katalog_kategori" TO "authenticated";



GRANT SELECT("kisa_ad_en") ON TABLE "public"."katalog_kategori" TO "anon";
GRANT SELECT("kisa_ad_en") ON TABLE "public"."katalog_kategori" TO "authenticated";



GRANT SELECT("ikon") ON TABLE "public"."katalog_kategori" TO "anon";
GRANT SELECT("ikon") ON TABLE "public"."katalog_kategori" TO "authenticated";



GRANT SELECT("gorsel_yol") ON TABLE "public"."katalog_kategori" TO "anon";
GRANT SELECT("gorsel_yol") ON TABLE "public"."katalog_kategori" TO "authenticated";



GRANT SELECT("aciklama_tr") ON TABLE "public"."katalog_kategori" TO "anon";
GRANT SELECT("aciklama_tr") ON TABLE "public"."katalog_kategori" TO "authenticated";



GRANT SELECT("aciklama_en") ON TABLE "public"."katalog_kategori" TO "anon";
GRANT SELECT("aciklama_en") ON TABLE "public"."katalog_kategori" TO "authenticated";



GRANT SELECT("kart_kolonlari") ON TABLE "public"."katalog_kategori" TO "anon";
GRANT SELECT("kart_kolonlari") ON TABLE "public"."katalog_kategori" TO "authenticated";



GRANT SELECT("sira") ON TABLE "public"."katalog_kategori" TO "anon";
GRANT SELECT("sira") ON TABLE "public"."katalog_kategori" TO "authenticated";



GRANT SELECT("durum") ON TABLE "public"."katalog_kategori" TO "anon";
GRANT SELECT("durum") ON TABLE "public"."katalog_kategori" TO "authenticated";



GRANT SELECT("created_at") ON TABLE "public"."katalog_kategori" TO "anon";
GRANT SELECT("created_at") ON TABLE "public"."katalog_kategori" TO "authenticated";



GRANT SELECT("updated_at") ON TABLE "public"."katalog_kategori" TO "anon";
GRANT SELECT("updated_at") ON TABLE "public"."katalog_kategori" TO "authenticated";



GRANT ALL ON TABLE "public"."katalog_kategori_aile_baglanti" TO "service_role";



GRANT SELECT("id") ON TABLE "public"."katalog_kategori_aile_baglanti" TO "anon";
GRANT SELECT("id") ON TABLE "public"."katalog_kategori_aile_baglanti" TO "authenticated";



GRANT SELECT("tenant_id") ON TABLE "public"."katalog_kategori_aile_baglanti" TO "anon";
GRANT SELECT("tenant_id") ON TABLE "public"."katalog_kategori_aile_baglanti" TO "authenticated";



GRANT SELECT("kategori_id") ON TABLE "public"."katalog_kategori_aile_baglanti" TO "anon";
GRANT SELECT("kategori_id") ON TABLE "public"."katalog_kategori_aile_baglanti" TO "authenticated";



GRANT SELECT("aile_id") ON TABLE "public"."katalog_kategori_aile_baglanti" TO "anon";
GRANT SELECT("aile_id") ON TABLE "public"."katalog_kategori_aile_baglanti" TO "authenticated";



GRANT SELECT("sira") ON TABLE "public"."katalog_kategori_aile_baglanti" TO "anon";
GRANT SELECT("sira") ON TABLE "public"."katalog_kategori_aile_baglanti" TO "authenticated";



GRANT SELECT("durum") ON TABLE "public"."katalog_kategori_aile_baglanti" TO "anon";
GRANT SELECT("durum") ON TABLE "public"."katalog_kategori_aile_baglanti" TO "authenticated";



GRANT SELECT("created_at") ON TABLE "public"."katalog_kategori_aile_baglanti" TO "anon";
GRANT SELECT("created_at") ON TABLE "public"."katalog_kategori_aile_baglanti" TO "authenticated";



GRANT SELECT("updated_at") ON TABLE "public"."katalog_kategori_aile_baglanti" TO "anon";
GRANT SELECT("updated_at") ON TABLE "public"."katalog_kategori_aile_baglanti" TO "authenticated";



GRANT ALL ON TABLE "public"."katalog_kategori_baglanti" TO "service_role";



GRANT SELECT("id") ON TABLE "public"."katalog_kategori_baglanti" TO "anon";
GRANT SELECT("id") ON TABLE "public"."katalog_kategori_baglanti" TO "authenticated";



GRANT SELECT("tenant_id") ON TABLE "public"."katalog_kategori_baglanti" TO "anon";
GRANT SELECT("tenant_id") ON TABLE "public"."katalog_kategori_baglanti" TO "authenticated";



GRANT SELECT("kategori_id") ON TABLE "public"."katalog_kategori_baglanti" TO "anon";
GRANT SELECT("kategori_id") ON TABLE "public"."katalog_kategori_baglanti" TO "authenticated";



GRANT SELECT("ebeveyn_id") ON TABLE "public"."katalog_kategori_baglanti" TO "anon";
GRANT SELECT("ebeveyn_id") ON TABLE "public"."katalog_kategori_baglanti" TO "authenticated";



GRANT SELECT("sira") ON TABLE "public"."katalog_kategori_baglanti" TO "anon";
GRANT SELECT("sira") ON TABLE "public"."katalog_kategori_baglanti" TO "authenticated";



GRANT SELECT("durum") ON TABLE "public"."katalog_kategori_baglanti" TO "anon";
GRANT SELECT("durum") ON TABLE "public"."katalog_kategori_baglanti" TO "authenticated";



GRANT SELECT("created_at") ON TABLE "public"."katalog_kategori_baglanti" TO "anon";
GRANT SELECT("created_at") ON TABLE "public"."katalog_kategori_baglanti" TO "authenticated";



GRANT SELECT("updated_at") ON TABLE "public"."katalog_kategori_baglanti" TO "anon";
GRANT SELECT("updated_at") ON TABLE "public"."katalog_kategori_baglanti" TO "authenticated";



GRANT ALL ON TABLE "public"."katalog_kategori_sss" TO "service_role";



GRANT SELECT("id") ON TABLE "public"."katalog_kategori_sss" TO "anon";
GRANT SELECT("id") ON TABLE "public"."katalog_kategori_sss" TO "authenticated";



GRANT SELECT("tenant_id") ON TABLE "public"."katalog_kategori_sss" TO "anon";
GRANT SELECT("tenant_id") ON TABLE "public"."katalog_kategori_sss" TO "authenticated";



GRANT SELECT("kategori_id") ON TABLE "public"."katalog_kategori_sss" TO "anon";
GRANT SELECT("kategori_id") ON TABLE "public"."katalog_kategori_sss" TO "authenticated";



GRANT SELECT("sira") ON TABLE "public"."katalog_kategori_sss" TO "anon";
GRANT SELECT("sira") ON TABLE "public"."katalog_kategori_sss" TO "authenticated";



GRANT SELECT("soru_tr") ON TABLE "public"."katalog_kategori_sss" TO "anon";
GRANT SELECT("soru_tr") ON TABLE "public"."katalog_kategori_sss" TO "authenticated";



GRANT SELECT("soru_en") ON TABLE "public"."katalog_kategori_sss" TO "anon";
GRANT SELECT("soru_en") ON TABLE "public"."katalog_kategori_sss" TO "authenticated";



GRANT SELECT("cevap_tr") ON TABLE "public"."katalog_kategori_sss" TO "anon";
GRANT SELECT("cevap_tr") ON TABLE "public"."katalog_kategori_sss" TO "authenticated";



GRANT SELECT("cevap_en") ON TABLE "public"."katalog_kategori_sss" TO "anon";
GRANT SELECT("cevap_en") ON TABLE "public"."katalog_kategori_sss" TO "authenticated";



GRANT SELECT("durum") ON TABLE "public"."katalog_kategori_sss" TO "anon";
GRANT SELECT("durum") ON TABLE "public"."katalog_kategori_sss" TO "authenticated";



GRANT SELECT("created_at") ON TABLE "public"."katalog_kategori_sss" TO "anon";
GRANT SELECT("created_at") ON TABLE "public"."katalog_kategori_sss" TO "authenticated";



GRANT SELECT("updated_at") ON TABLE "public"."katalog_kategori_sss" TO "anon";
GRANT SELECT("updated_at") ON TABLE "public"."katalog_kategori_sss" TO "authenticated";



GRANT ALL ON TABLE "public"."katalog_marka" TO "service_role";



GRANT SELECT("id") ON TABLE "public"."katalog_marka" TO "anon";
GRANT SELECT("id") ON TABLE "public"."katalog_marka" TO "authenticated";



GRANT SELECT("tenant_id") ON TABLE "public"."katalog_marka" TO "anon";
GRANT SELECT("tenant_id") ON TABLE "public"."katalog_marka" TO "authenticated";



GRANT SELECT("kod") ON TABLE "public"."katalog_marka" TO "anon";
GRANT SELECT("kod") ON TABLE "public"."katalog_marka" TO "authenticated";



GRANT SELECT("ad") ON TABLE "public"."katalog_marka" TO "anon";
GRANT SELECT("ad") ON TABLE "public"."katalog_marka" TO "authenticated";



GRANT SELECT("slug") ON TABLE "public"."katalog_marka" TO "anon";
GRANT SELECT("slug") ON TABLE "public"."katalog_marka" TO "authenticated";



GRANT SELECT("logo_yol") ON TABLE "public"."katalog_marka" TO "anon";
GRANT SELECT("logo_yol") ON TABLE "public"."katalog_marka" TO "authenticated";



GRANT SELECT("foto_yollari") ON TABLE "public"."katalog_marka" TO "anon";
GRANT SELECT("foto_yollari") ON TABLE "public"."katalog_marka" TO "authenticated";



GRANT SELECT("mensei_tr") ON TABLE "public"."katalog_marka" TO "anon";
GRANT SELECT("mensei_tr") ON TABLE "public"."katalog_marka" TO "authenticated";



GRANT SELECT("mensei_en") ON TABLE "public"."katalog_marka" TO "anon";
GRANT SELECT("mensei_en") ON TABLE "public"."katalog_marka" TO "authenticated";



GRANT SELECT("kurulus_yili") ON TABLE "public"."katalog_marka" TO "anon";
GRANT SELECT("kurulus_yili") ON TABLE "public"."katalog_marka" TO "authenticated";



GRANT SELECT("merkez") ON TABLE "public"."katalog_marka" TO "anon";
GRANT SELECT("merkez") ON TABLE "public"."katalog_marka" TO "authenticated";



GRANT SELECT("grup") ON TABLE "public"."katalog_marka" TO "anon";
GRANT SELECT("grup") ON TABLE "public"."katalog_marka" TO "authenticated";



GRANT SELECT("web_url") ON TABLE "public"."katalog_marka" TO "anon";
GRANT SELECT("web_url") ON TABLE "public"."katalog_marka" TO "authenticated";



GRANT SELECT("yetkili_distributor") ON TABLE "public"."katalog_marka" TO "anon";
GRANT SELECT("yetkili_distributor") ON TABLE "public"."katalog_marka" TO "authenticated";



GRANT SELECT("sira") ON TABLE "public"."katalog_marka" TO "anon";
GRANT SELECT("sira") ON TABLE "public"."katalog_marka" TO "authenticated";



GRANT SELECT("durum") ON TABLE "public"."katalog_marka" TO "anon";
GRANT SELECT("durum") ON TABLE "public"."katalog_marka" TO "authenticated";



GRANT SELECT("created_at") ON TABLE "public"."katalog_marka" TO "anon";
GRANT SELECT("created_at") ON TABLE "public"."katalog_marka" TO "authenticated";



GRANT SELECT("updated_at") ON TABLE "public"."katalog_marka" TO "anon";
GRANT SELECT("updated_at") ON TABLE "public"."katalog_marka" TO "authenticated";



GRANT ALL ON TABLE "public"."katalog_model" TO "service_role";



GRANT SELECT("id") ON TABLE "public"."katalog_model" TO "anon";
GRANT SELECT("id") ON TABLE "public"."katalog_model" TO "authenticated";



GRANT SELECT("tenant_id") ON TABLE "public"."katalog_model" TO "anon";
GRANT SELECT("tenant_id") ON TABLE "public"."katalog_model" TO "authenticated";



GRANT SELECT("aile_id") ON TABLE "public"."katalog_model" TO "anon";
GRANT SELECT("aile_id") ON TABLE "public"."katalog_model" TO "authenticated";



GRANT SELECT("sku") ON TABLE "public"."katalog_model" TO "anon";
GRANT SELECT("sku") ON TABLE "public"."katalog_model" TO "authenticated";



GRANT SELECT("model_kodu") ON TABLE "public"."katalog_model" TO "anon";
GRANT SELECT("model_kodu") ON TABLE "public"."katalog_model" TO "authenticated";



GRANT SELECT("ad_tr") ON TABLE "public"."katalog_model" TO "anon";
GRANT SELECT("ad_tr") ON TABLE "public"."katalog_model" TO "authenticated";



GRANT SELECT("ad_en") ON TABLE "public"."katalog_model" TO "anon";
GRANT SELECT("ad_en") ON TABLE "public"."katalog_model" TO "authenticated";



GRANT SELECT("kisa_aciklama_tr") ON TABLE "public"."katalog_model" TO "anon";
GRANT SELECT("kisa_aciklama_tr") ON TABLE "public"."katalog_model" TO "authenticated";



GRANT SELECT("kisa_aciklama_en") ON TABLE "public"."katalog_model" TO "anon";
GRANT SELECT("kisa_aciklama_en") ON TABLE "public"."katalog_model" TO "authenticated";



GRANT SELECT("slug_tr") ON TABLE "public"."katalog_model" TO "anon";
GRANT SELECT("slug_tr") ON TABLE "public"."katalog_model" TO "authenticated";



GRANT SELECT("slug_en") ON TABLE "public"."katalog_model" TO "anon";
GRANT SELECT("slug_en") ON TABLE "public"."katalog_model" TO "authenticated";



GRANT SELECT("teknik") ON TABLE "public"."katalog_model" TO "anon";
GRANT SELECT("teknik") ON TABLE "public"."katalog_model" TO "authenticated";



GRANT SELECT("ekstra") ON TABLE "public"."katalog_model" TO "anon";
GRANT SELECT("ekstra") ON TABLE "public"."katalog_model" TO "authenticated";



GRANT SELECT("kontrol") ON TABLE "public"."katalog_model" TO "anon";
GRANT SELECT("kontrol") ON TABLE "public"."katalog_model" TO "authenticated";



GRANT SELECT("teklif_modu") ON TABLE "public"."katalog_model" TO "anon";
GRANT SELECT("teklif_modu") ON TABLE "public"."katalog_model" TO "authenticated";



GRANT SELECT("kdv_orani") ON TABLE "public"."katalog_model" TO "anon";
GRANT SELECT("kdv_orani") ON TABLE "public"."katalog_model" TO "authenticated";



GRANT SELECT("durum") ON TABLE "public"."katalog_model" TO "anon";
GRANT SELECT("durum") ON TABLE "public"."katalog_model" TO "authenticated";



GRANT SELECT("created_at") ON TABLE "public"."katalog_model" TO "anon";
GRANT SELECT("created_at") ON TABLE "public"."katalog_model" TO "authenticated";



GRANT SELECT("updated_at") ON TABLE "public"."katalog_model" TO "anon";
GRANT SELECT("updated_at") ON TABLE "public"."katalog_model" TO "authenticated";



GRANT SELECT("hiz_profili") ON TABLE "public"."katalog_model" TO "anon";
GRANT SELECT("hiz_profili") ON TABLE "public"."katalog_model" TO "authenticated";



GRANT SELECT("isi_egrisi") ON TABLE "public"."katalog_model" TO "anon";
GRANT SELECT("isi_egrisi") ON TABLE "public"."katalog_model" TO "authenticated";



GRANT SELECT("sira") ON TABLE "public"."katalog_model" TO "anon";
GRANT SELECT("sira") ON TABLE "public"."katalog_model" TO "authenticated";



GRANT ALL ON TABLE "public"."katalog_model_fiyat" TO "service_role";



GRANT SELECT("id") ON TABLE "public"."katalog_model_fiyat" TO "authenticated";



GRANT SELECT("tenant_id") ON TABLE "public"."katalog_model_fiyat" TO "authenticated";



GRANT SELECT("model_id") ON TABLE "public"."katalog_model_fiyat" TO "authenticated";



GRANT SELECT("liste_id") ON TABLE "public"."katalog_model_fiyat" TO "authenticated";



GRANT SELECT("para_birimi") ON TABLE "public"."katalog_model_fiyat" TO "authenticated";



GRANT SELECT("net") ON TABLE "public"."katalog_model_fiyat" TO "authenticated";



GRANT SELECT("kdv_orani") ON TABLE "public"."katalog_model_fiyat" TO "authenticated";



GRANT SELECT("brut") ON TABLE "public"."katalog_model_fiyat" TO "authenticated";



GRANT SELECT("gecerli_bas") ON TABLE "public"."katalog_model_fiyat" TO "authenticated";



GRANT SELECT("gecerli_bit") ON TABLE "public"."katalog_model_fiyat" TO "authenticated";



GRANT SELECT("turetilmis") ON TABLE "public"."katalog_model_fiyat" TO "authenticated";



GRANT SELECT("durum") ON TABLE "public"."katalog_model_fiyat" TO "authenticated";



GRANT SELECT("created_at") ON TABLE "public"."katalog_model_fiyat" TO "authenticated";



GRANT SELECT("updated_at") ON TABLE "public"."katalog_model_fiyat" TO "authenticated";



GRANT ALL ON TABLE "public"."katalog_model_gorsel" TO "service_role";



GRANT SELECT("id") ON TABLE "public"."katalog_model_gorsel" TO "anon";
GRANT SELECT("id") ON TABLE "public"."katalog_model_gorsel" TO "authenticated";



GRANT SELECT("tenant_id") ON TABLE "public"."katalog_model_gorsel" TO "anon";
GRANT SELECT("tenant_id") ON TABLE "public"."katalog_model_gorsel" TO "authenticated";



GRANT SELECT("model_id") ON TABLE "public"."katalog_model_gorsel" TO "anon";
GRANT SELECT("model_id") ON TABLE "public"."katalog_model_gorsel" TO "authenticated";



GRANT SELECT("yol") ON TABLE "public"."katalog_model_gorsel" TO "anon";
GRANT SELECT("yol") ON TABLE "public"."katalog_model_gorsel" TO "authenticated";



GRANT SELECT("foto_turu") ON TABLE "public"."katalog_model_gorsel" TO "anon";
GRANT SELECT("foto_turu") ON TABLE "public"."katalog_model_gorsel" TO "authenticated";



GRANT SELECT("sira") ON TABLE "public"."katalog_model_gorsel" TO "anon";
GRANT SELECT("sira") ON TABLE "public"."katalog_model_gorsel" TO "authenticated";



GRANT SELECT("alt_tr") ON TABLE "public"."katalog_model_gorsel" TO "anon";
GRANT SELECT("alt_tr") ON TABLE "public"."katalog_model_gorsel" TO "authenticated";



GRANT SELECT("alt_en") ON TABLE "public"."katalog_model_gorsel" TO "anon";
GRANT SELECT("alt_en") ON TABLE "public"."katalog_model_gorsel" TO "authenticated";



GRANT SELECT("durum") ON TABLE "public"."katalog_model_gorsel" TO "anon";
GRANT SELECT("durum") ON TABLE "public"."katalog_model_gorsel" TO "authenticated";



GRANT SELECT("created_at") ON TABLE "public"."katalog_model_gorsel" TO "anon";
GRANT SELECT("created_at") ON TABLE "public"."katalog_model_gorsel" TO "authenticated";



GRANT SELECT("updated_at") ON TABLE "public"."katalog_model_gorsel" TO "anon";
GRANT SELECT("updated_at") ON TABLE "public"."katalog_model_gorsel" TO "authenticated";



GRANT ALL ON TABLE "public"."katalog_model_kademe" TO "service_role";



GRANT SELECT("id") ON TABLE "public"."katalog_model_kademe" TO "anon";
GRANT SELECT("id") ON TABLE "public"."katalog_model_kademe" TO "authenticated";



GRANT SELECT("tenant_id") ON TABLE "public"."katalog_model_kademe" TO "anon";
GRANT SELECT("tenant_id") ON TABLE "public"."katalog_model_kademe" TO "authenticated";



GRANT SELECT("model_id") ON TABLE "public"."katalog_model_kademe" TO "anon";
GRANT SELECT("model_id") ON TABLE "public"."katalog_model_kademe" TO "authenticated";



GRANT SELECT("kademe_no") ON TABLE "public"."katalog_model_kademe" TO "anon";
GRANT SELECT("kademe_no") ON TABLE "public"."katalog_model_kademe" TO "authenticated";



GRANT SELECT("etiket_tr") ON TABLE "public"."katalog_model_kademe" TO "anon";
GRANT SELECT("etiket_tr") ON TABLE "public"."katalog_model_kademe" TO "authenticated";



GRANT SELECT("etiket_en") ON TABLE "public"."katalog_model_kademe" TO "anon";
GRANT SELECT("etiket_en") ON TABLE "public"."katalog_model_kademe" TO "authenticated";



GRANT SELECT("guc_w") ON TABLE "public"."katalog_model_kademe" TO "anon";
GRANT SELECT("guc_w") ON TABLE "public"."katalog_model_kademe" TO "authenticated";



GRANT SELECT("akim_a") ON TABLE "public"."katalog_model_kademe" TO "anon";
GRANT SELECT("akim_a") ON TABLE "public"."katalog_model_kademe" TO "authenticated";



GRANT SELECT("devir_dk") ON TABLE "public"."katalog_model_kademe" TO "anon";
GRANT SELECT("devir_dk") ON TABLE "public"."katalog_model_kademe" TO "authenticated";



GRANT SELECT("debi_m3h") ON TABLE "public"."katalog_model_kademe" TO "anon";
GRANT SELECT("debi_m3h") ON TABLE "public"."katalog_model_kademe" TO "authenticated";



GRANT SELECT("basinc_pa") ON TABLE "public"."katalog_model_kademe" TO "anon";
GRANT SELECT("basinc_pa") ON TABLE "public"."katalog_model_kademe" TO "authenticated";



GRANT SELECT("ses_lp_dba") ON TABLE "public"."katalog_model_kademe" TO "anon";
GRANT SELECT("ses_lp_dba") ON TABLE "public"."katalog_model_kademe" TO "authenticated";



GRANT SELECT("egri_pq") ON TABLE "public"."katalog_model_kademe" TO "anon";
GRANT SELECT("egri_pq") ON TABLE "public"."katalog_model_kademe" TO "authenticated";



GRANT SELECT("egri_pw") ON TABLE "public"."katalog_model_kademe" TO "anon";
GRANT SELECT("egri_pw") ON TABLE "public"."katalog_model_kademe" TO "authenticated";



GRANT SELECT("ses_lw") ON TABLE "public"."katalog_model_kademe" TO "anon";
GRANT SELECT("ses_lw") ON TABLE "public"."katalog_model_kademe" TO "authenticated";



GRANT SELECT("ses_lp") ON TABLE "public"."katalog_model_kademe" TO "anon";
GRANT SELECT("ses_lp") ON TABLE "public"."katalog_model_kademe" TO "authenticated";



GRANT SELECT("basinc_turu") ON TABLE "public"."katalog_model_kademe" TO "anon";
GRANT SELECT("basinc_turu") ON TABLE "public"."katalog_model_kademe" TO "authenticated";



GRANT SELECT("kalite") ON TABLE "public"."katalog_model_kademe" TO "anon";
GRANT SELECT("kalite") ON TABLE "public"."katalog_model_kademe" TO "authenticated";



GRANT SELECT("durum") ON TABLE "public"."katalog_model_kademe" TO "anon";
GRANT SELECT("durum") ON TABLE "public"."katalog_model_kademe" TO "authenticated";



GRANT SELECT("created_at") ON TABLE "public"."katalog_model_kademe" TO "anon";
GRANT SELECT("created_at") ON TABLE "public"."katalog_model_kademe" TO "authenticated";



GRANT SELECT("updated_at") ON TABLE "public"."katalog_model_kademe" TO "anon";
GRANT SELECT("updated_at") ON TABLE "public"."katalog_model_kademe" TO "authenticated";



GRANT SELECT("ses_lp_mesafe_m") ON TABLE "public"."katalog_model_kademe" TO "anon";
GRANT SELECT("ses_lp_mesafe_m") ON TABLE "public"."katalog_model_kademe" TO "authenticated";



GRANT SELECT("ses_lp_olcut") ON TABLE "public"."katalog_model_kademe" TO "anon";
GRANT SELECT("ses_lp_olcut") ON TABLE "public"."katalog_model_kademe" TO "authenticated";



GRANT SELECT,INSERT,REFERENCES,DELETE,TRIGGER,MAINTAIN,UPDATE ON TABLE "public"."katalog_model_stok" TO "service_role";



GRANT SELECT("model_id") ON TABLE "public"."katalog_model_stok" TO "authenticated";



GRANT SELECT("tenant_id") ON TABLE "public"."katalog_model_stok" TO "authenticated";



GRANT SELECT("stok_adedi") ON TABLE "public"."katalog_model_stok" TO "authenticated";



GRANT SELECT("dusuk_stok_esigi") ON TABLE "public"."katalog_model_stok" TO "authenticated";



GRANT SELECT("depo_yeri") ON TABLE "public"."katalog_model_stok" TO "authenticated";



GRANT SELECT("barkod") ON TABLE "public"."katalog_model_stok" TO "authenticated";



GRANT SELECT("created_at") ON TABLE "public"."katalog_model_stok" TO "authenticated";



GRANT SELECT("updated_at") ON TABLE "public"."katalog_model_stok" TO "authenticated";



GRANT ALL ON TABLE "public"."katalog_ozellik" TO "service_role";



GRANT SELECT("id") ON TABLE "public"."katalog_ozellik" TO "anon";
GRANT SELECT("id") ON TABLE "public"."katalog_ozellik" TO "authenticated";



GRANT SELECT("tenant_id") ON TABLE "public"."katalog_ozellik" TO "anon";
GRANT SELECT("tenant_id") ON TABLE "public"."katalog_ozellik" TO "authenticated";



GRANT SELECT("anahtar") ON TABLE "public"."katalog_ozellik" TO "anon";
GRANT SELECT("anahtar") ON TABLE "public"."katalog_ozellik" TO "authenticated";



GRANT SELECT("etiket_tr") ON TABLE "public"."katalog_ozellik" TO "anon";
GRANT SELECT("etiket_tr") ON TABLE "public"."katalog_ozellik" TO "authenticated";



GRANT SELECT("etiket_en") ON TABLE "public"."katalog_ozellik" TO "anon";
GRANT SELECT("etiket_en") ON TABLE "public"."katalog_ozellik" TO "authenticated";



GRANT SELECT("grup") ON TABLE "public"."katalog_ozellik" TO "anon";
GRANT SELECT("grup") ON TABLE "public"."katalog_ozellik" TO "authenticated";



GRANT SELECT("birim") ON TABLE "public"."katalog_ozellik" TO "anon";
GRANT SELECT("birim") ON TABLE "public"."katalog_ozellik" TO "authenticated";



GRANT SELECT("sira") ON TABLE "public"."katalog_ozellik" TO "anon";
GRANT SELECT("sira") ON TABLE "public"."katalog_ozellik" TO "authenticated";



GRANT SELECT("bicim") ON TABLE "public"."katalog_ozellik" TO "anon";
GRANT SELECT("bicim") ON TABLE "public"."katalog_ozellik" TO "authenticated";



GRANT SELECT("durum") ON TABLE "public"."katalog_ozellik" TO "anon";
GRANT SELECT("durum") ON TABLE "public"."katalog_ozellik" TO "authenticated";



GRANT SELECT("created_at") ON TABLE "public"."katalog_ozellik" TO "anon";
GRANT SELECT("created_at") ON TABLE "public"."katalog_ozellik" TO "authenticated";



GRANT SELECT("updated_at") ON TABLE "public"."katalog_ozellik" TO "anon";
GRANT SELECT("updated_at") ON TABLE "public"."katalog_ozellik" TO "authenticated";



GRANT ALL ON TABLE "public"."katalog_ozellik_deger" TO "service_role";



GRANT SELECT("id") ON TABLE "public"."katalog_ozellik_deger" TO "anon";
GRANT SELECT("id") ON TABLE "public"."katalog_ozellik_deger" TO "authenticated";



GRANT SELECT("tenant_id") ON TABLE "public"."katalog_ozellik_deger" TO "anon";
GRANT SELECT("tenant_id") ON TABLE "public"."katalog_ozellik_deger" TO "authenticated";



GRANT SELECT("ozellik_id") ON TABLE "public"."katalog_ozellik_deger" TO "anon";
GRANT SELECT("ozellik_id") ON TABLE "public"."katalog_ozellik_deger" TO "authenticated";



GRANT SELECT("kod") ON TABLE "public"."katalog_ozellik_deger" TO "anon";
GRANT SELECT("kod") ON TABLE "public"."katalog_ozellik_deger" TO "authenticated";



GRANT SELECT("etiket_tr") ON TABLE "public"."katalog_ozellik_deger" TO "anon";
GRANT SELECT("etiket_tr") ON TABLE "public"."katalog_ozellik_deger" TO "authenticated";



GRANT SELECT("etiket_en") ON TABLE "public"."katalog_ozellik_deger" TO "anon";
GRANT SELECT("etiket_en") ON TABLE "public"."katalog_ozellik_deger" TO "authenticated";



GRANT SELECT("sira") ON TABLE "public"."katalog_ozellik_deger" TO "anon";
GRANT SELECT("sira") ON TABLE "public"."katalog_ozellik_deger" TO "authenticated";



GRANT SELECT("durum") ON TABLE "public"."katalog_ozellik_deger" TO "anon";
GRANT SELECT("durum") ON TABLE "public"."katalog_ozellik_deger" TO "authenticated";



GRANT SELECT("created_at") ON TABLE "public"."katalog_ozellik_deger" TO "anon";
GRANT SELECT("created_at") ON TABLE "public"."katalog_ozellik_deger" TO "authenticated";



GRANT SELECT("updated_at") ON TABLE "public"."katalog_ozellik_deger" TO "anon";
GRANT SELECT("updated_at") ON TABLE "public"."katalog_ozellik_deger" TO "authenticated";



GRANT ALL ON TABLE "public"."katalog_ozellik_grup" TO "service_role";



GRANT SELECT("id") ON TABLE "public"."katalog_ozellik_grup" TO "anon";
GRANT SELECT("id") ON TABLE "public"."katalog_ozellik_grup" TO "authenticated";



GRANT SELECT("tenant_id") ON TABLE "public"."katalog_ozellik_grup" TO "anon";
GRANT SELECT("tenant_id") ON TABLE "public"."katalog_ozellik_grup" TO "authenticated";



GRANT SELECT("kod") ON TABLE "public"."katalog_ozellik_grup" TO "anon";
GRANT SELECT("kod") ON TABLE "public"."katalog_ozellik_grup" TO "authenticated";



GRANT SELECT("etiket_tr") ON TABLE "public"."katalog_ozellik_grup" TO "anon";
GRANT SELECT("etiket_tr") ON TABLE "public"."katalog_ozellik_grup" TO "authenticated";



GRANT SELECT("etiket_en") ON TABLE "public"."katalog_ozellik_grup" TO "anon";
GRANT SELECT("etiket_en") ON TABLE "public"."katalog_ozellik_grup" TO "authenticated";



GRANT SELECT("sira") ON TABLE "public"."katalog_ozellik_grup" TO "anon";
GRANT SELECT("sira") ON TABLE "public"."katalog_ozellik_grup" TO "authenticated";



GRANT SELECT("durum") ON TABLE "public"."katalog_ozellik_grup" TO "anon";
GRANT SELECT("durum") ON TABLE "public"."katalog_ozellik_grup" TO "authenticated";



GRANT SELECT("created_at") ON TABLE "public"."katalog_ozellik_grup" TO "anon";
GRANT SELECT("created_at") ON TABLE "public"."katalog_ozellik_grup" TO "authenticated";



GRANT SELECT("updated_at") ON TABLE "public"."katalog_ozellik_grup" TO "anon";
GRANT SELECT("updated_at") ON TABLE "public"."katalog_ozellik_grup" TO "authenticated";



GRANT ALL ON TABLE "public"."katalog_tazeleme_kuyrugu" TO "service_role";



GRANT ALL ON SEQUENCE "public"."katalog_tazeleme_kuyrugu_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."katalog_ust_aile" TO "service_role";



GRANT SELECT("id") ON TABLE "public"."katalog_ust_aile" TO "anon";
GRANT SELECT("id") ON TABLE "public"."katalog_ust_aile" TO "authenticated";



GRANT SELECT("tenant_id") ON TABLE "public"."katalog_ust_aile" TO "anon";
GRANT SELECT("tenant_id") ON TABLE "public"."katalog_ust_aile" TO "authenticated";



GRANT SELECT("marka_id") ON TABLE "public"."katalog_ust_aile" TO "anon";
GRANT SELECT("marka_id") ON TABLE "public"."katalog_ust_aile" TO "authenticated";



GRANT SELECT("kod") ON TABLE "public"."katalog_ust_aile" TO "anon";
GRANT SELECT("kod") ON TABLE "public"."katalog_ust_aile" TO "authenticated";



GRANT SELECT("ad") ON TABLE "public"."katalog_ust_aile" TO "anon";
GRANT SELECT("ad") ON TABLE "public"."katalog_ust_aile" TO "authenticated";



GRANT SELECT("slug_tr") ON TABLE "public"."katalog_ust_aile" TO "anon";
GRANT SELECT("slug_tr") ON TABLE "public"."katalog_ust_aile" TO "authenticated";



GRANT SELECT("slug_en") ON TABLE "public"."katalog_ust_aile" TO "anon";
GRANT SELECT("slug_en") ON TABLE "public"."katalog_ust_aile" TO "authenticated";



GRANT SELECT("sira") ON TABLE "public"."katalog_ust_aile" TO "anon";
GRANT SELECT("sira") ON TABLE "public"."katalog_ust_aile" TO "authenticated";



GRANT SELECT("durum") ON TABLE "public"."katalog_ust_aile" TO "anon";
GRANT SELECT("durum") ON TABLE "public"."katalog_ust_aile" TO "authenticated";



GRANT SELECT("created_at") ON TABLE "public"."katalog_ust_aile" TO "anon";
GRANT SELECT("created_at") ON TABLE "public"."katalog_ust_aile" TO "authenticated";



GRANT SELECT("updated_at") ON TABLE "public"."katalog_ust_aile" TO "anon";
GRANT SELECT("updated_at") ON TABLE "public"."katalog_ust_aile" TO "authenticated";



GRANT SELECT("icerik") ON TABLE "public"."katalog_ust_aile" TO "anon";
GRANT SELECT("icerik") ON TABLE "public"."katalog_ust_aile" TO "authenticated";



GRANT SELECT,REFERENCES,TRIGGER,MAINTAIN ON TABLE "public"."kullanici_riza" TO "service_role";



GRANT ALL ON SEQUENCE "public"."kullanici_riza_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."kullanici_rol" TO "service_role";
GRANT SELECT ON TABLE "public"."kullanici_rol" TO "authenticated";



GRANT ALL ON TABLE "public"."kullanici_tercih" TO "service_role";
GRANT SELECT,DELETE ON TABLE "public"."kullanici_tercih" TO "authenticated";



GRANT INSERT("tenant_id") ON TABLE "public"."kullanici_tercih" TO "authenticated";



GRANT INSERT("kullanici_id") ON TABLE "public"."kullanici_tercih" TO "authenticated";



GRANT INSERT("anahtar") ON TABLE "public"."kullanici_tercih" TO "authenticated";



GRANT INSERT("deger"),UPDATE("deger") ON TABLE "public"."kullanici_tercih" TO "authenticated";



GRANT ALL ON TABLE "public"."misafir_sepet" TO "service_role";



GRANT SELECT ON TABLE "public"."order_attachments" TO "authenticated";
GRANT ALL ON TABLE "public"."order_attachments" TO "service_role";



GRANT SELECT ON TABLE "public"."order_email_events" TO "authenticated";
GRANT ALL ON TABLE "public"."order_email_events" TO "service_role";



GRANT SELECT ON TABLE "public"."order_invoices" TO "anon";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."order_invoices" TO "authenticated";
GRANT ALL ON TABLE "public"."order_invoices" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."order_notes" TO "authenticated";
GRANT ALL ON TABLE "public"."order_notes" TO "service_role";



GRANT ALL ON TABLE "public"."order_number_counters" TO "service_role";



GRANT SELECT ON TABLE "public"."order_refund_events" TO "authenticated";
GRANT ALL ON TABLE "public"."order_refund_events" TO "service_role";



GRANT SELECT ON TABLE "public"."organizations" TO "authenticated";
GRANT ALL ON TABLE "public"."organizations" TO "service_role";



GRANT SELECT ON TABLE "public"."payment_transactions" TO "authenticated";
GRANT ALL ON TABLE "public"."payment_transactions" TO "service_role";



GRANT SELECT ON TABLE "public"."price_lists" TO "anon";
GRANT SELECT ON TABLE "public"."price_lists" TO "authenticated";
GRANT ALL ON TABLE "public"."price_lists" TO "service_role";



GRANT SELECT ON TABLE "public"."pricing_policy" TO "anon";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."pricing_policy" TO "authenticated";
GRANT ALL ON TABLE "public"."pricing_policy" TO "service_role";



GRANT SELECT ON TABLE "public"."pricing_rule" TO "anon";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."pricing_rule" TO "authenticated";
GRANT ALL ON TABLE "public"."pricing_rule" TO "service_role";



GRANT SELECT ON TABLE "public"."product_authorities" TO "authenticated";
GRANT ALL ON TABLE "public"."product_authorities" TO "service_role";



GRANT SELECT ON TABLE "public"."product_families" TO "anon";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."product_families" TO "authenticated";
GRANT ALL ON TABLE "public"."product_families" TO "service_role";



GRANT SELECT ON TABLE "public"."product_images" TO "anon";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."product_images" TO "authenticated";
GRANT ALL ON TABLE "public"."product_images" TO "service_role";



GRANT SELECT ON TABLE "public"."product_prices" TO "anon";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."product_prices" TO "authenticated";
GRANT ALL ON TABLE "public"."product_prices" TO "service_role";



GRANT ALL ON TABLE "public"."product_search_index" TO "service_role";
GRANT SELECT ON TABLE "public"."product_search_index" TO "anon";
GRANT SELECT ON TABLE "public"."product_search_index" TO "authenticated";



GRANT ALL ON TABLE "public"."proje" TO "service_role";
GRANT SELECT ON TABLE "public"."proje" TO "authenticated";



GRANT INSERT("tenant_id") ON TABLE "public"."proje" TO "authenticated";



GRANT INSERT("ad"),UPDATE("ad") ON TABLE "public"."proje" TO "authenticated";



GRANT INSERT("aciklama"),UPDATE("aciklama") ON TABLE "public"."proje" TO "authenticated";



GRANT INSERT("asama"),UPDATE("asama") ON TABLE "public"."proje" TO "authenticated";



GRANT UPDATE("durum") ON TABLE "public"."proje" TO "authenticated";



GRANT INSERT("sorumlu_id"),UPDATE("sorumlu_id") ON TABLE "public"."proje" TO "authenticated";



GRANT INSERT("kapanis"),UPDATE("kapanis") ON TABLE "public"."proje" TO "authenticated";



GRANT ALL ON TABLE "public"."proje_yer" TO "service_role";
GRANT SELECT,DELETE ON TABLE "public"."proje_yer" TO "authenticated";



GRANT INSERT("tenant_id") ON TABLE "public"."proje_yer" TO "authenticated";



GRANT INSERT("proje_id") ON TABLE "public"."proje_yer" TO "authenticated";



GRANT INSERT("yer_id") ON TABLE "public"."proje_yer" TO "authenticated";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."project_items" TO "authenticated";
GRANT ALL ON TABLE "public"."project_items" TO "service_role";



GRANT SELECT ON TABLE "public"."purchase_order_items" TO "anon";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."purchase_order_items" TO "authenticated";
GRANT ALL ON TABLE "public"."purchase_order_items" TO "service_role";



GRANT SELECT ON TABLE "public"."purchase_orders" TO "anon";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."purchase_orders" TO "authenticated";
GRANT ALL ON TABLE "public"."purchase_orders" TO "service_role";



GRANT SELECT ON TABLE "public"."quote_email_events" TO "anon";
GRANT SELECT ON TABLE "public"."quote_email_events" TO "authenticated";
GRANT ALL ON TABLE "public"."quote_email_events" TO "service_role";



GRANT ALL ON TABLE "public"."quote_number_counters" TO "service_role";



GRANT ALL ON TABLE "public"."rate_limits" TO "service_role";



GRANT SELECT ON TABLE "public"."refund_attempts" TO "anon";
GRANT SELECT ON TABLE "public"."refund_attempts" TO "authenticated";
GRANT ALL ON TABLE "public"."refund_attempts" TO "service_role";



GRANT SELECT ON TABLE "public"."reserved_orders" TO "authenticated";
GRANT SELECT ON TABLE "public"."reserved_orders" TO "service_role";



GRANT SELECT ON TABLE "public"."returns_webhook_events" TO "authenticated";
GRANT ALL ON TABLE "public"."returns_webhook_events" TO "service_role";



GRANT ALL ON SEQUENCE "public"."returns_webhook_events_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."returns_webhook_events_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."returns_webhook_events_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."role_permissions" TO "service_role";
GRANT SELECT ON TABLE "public"."role_permissions" TO "authenticated";



GRANT ALL ON TABLE "public"."satis_talep" TO "service_role";
GRANT SELECT ON TABLE "public"."satis_talep" TO "authenticated";



GRANT SELECT ON TABLE "public"."satis_talep_imha_gunlugu" TO "authenticated";
GRANT SELECT ON TABLE "public"."satis_talep_imha_gunlugu" TO "service_role";



GRANT SELECT ON TABLE "public"."satis_talep_silme_gunlugu" TO "authenticated";
GRANT SELECT ON TABLE "public"."satis_talep_silme_gunlugu" TO "service_role";



GRANT ALL ON TABLE "public"."search_reindex_queue" TO "service_role";



GRANT ALL ON SEQUENCE "public"."search_reindex_queue_id_seq" TO "service_role";



GRANT SELECT ON TABLE "public"."shipping_email_events" TO "authenticated";
GRANT ALL ON TABLE "public"."shipping_email_events" TO "service_role";



GRANT SELECT ON TABLE "public"."shipping_idempotency" TO "authenticated";
GRANT ALL ON TABLE "public"."shipping_idempotency" TO "service_role";



GRANT SELECT ON TABLE "public"."shipping_webhook_events" TO "authenticated";
GRANT ALL ON TABLE "public"."shipping_webhook_events" TO "service_role";



GRANT ALL ON SEQUENCE "public"."shipping_webhook_events_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."shipping_webhook_events_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."shipping_webhook_events_id_seq" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."shopping_carts" TO "authenticated";
GRANT ALL ON TABLE "public"."shopping_carts" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."site_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."site_settings" TO "service_role";



GRANT SELECT ON TABLE "public"."suppliers" TO "anon";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."suppliers" TO "authenticated";
GRANT ALL ON TABLE "public"."suppliers" TO "service_role";



GRANT SELECT ON TABLE "public"."teklif_kabul_kaniti" TO "service_role";



GRANT ALL ON TABLE "public"."tenant_modules" TO "service_role";
GRANT SELECT ON TABLE "public"."tenant_modules" TO "authenticated";



GRANT ALL ON TABLE "public"."tenant_roles" TO "service_role";
GRANT SELECT ON TABLE "public"."tenant_roles" TO "authenticated";



GRANT SELECT ON TABLE "public"."tenants" TO "anon";
GRANT SELECT ON TABLE "public"."tenants" TO "authenticated";
GRANT ALL ON TABLE "public"."tenants" TO "service_role";



GRANT ALL ON TABLE "public"."url_takma_adlari" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."user_addresses" TO "authenticated";
GRANT ALL ON TABLE "public"."user_addresses" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."user_invoice_profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."user_invoice_profiles" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."user_projects" TO "authenticated";
GRANT ALL ON TABLE "public"."user_projects" TO "service_role";



GRANT ALL ON TABLE "public"."uygulama_alani" TO "service_role";



GRANT SELECT("id") ON TABLE "public"."uygulama_alani" TO "anon";
GRANT SELECT("id") ON TABLE "public"."uygulama_alani" TO "authenticated";



GRANT SELECT("tenant_id") ON TABLE "public"."uygulama_alani" TO "anon";
GRANT SELECT("tenant_id") ON TABLE "public"."uygulama_alani" TO "authenticated";



GRANT SELECT("kume_id") ON TABLE "public"."uygulama_alani" TO "anon";
GRANT SELECT("kume_id") ON TABLE "public"."uygulama_alani" TO "authenticated";



GRANT SELECT("kod") ON TABLE "public"."uygulama_alani" TO "anon";
GRANT SELECT("kod") ON TABLE "public"."uygulama_alani" TO "authenticated";



GRANT SELECT("sira") ON TABLE "public"."uygulama_alani" TO "anon";
GRANT SELECT("sira") ON TABLE "public"."uygulama_alani" TO "authenticated";



GRANT SELECT("ad_tr") ON TABLE "public"."uygulama_alani" TO "anon";
GRANT SELECT("ad_tr") ON TABLE "public"."uygulama_alani" TO "authenticated";



GRANT SELECT("ad_en") ON TABLE "public"."uygulama_alani" TO "anon";
GRANT SELECT("ad_en") ON TABLE "public"."uygulama_alani" TO "authenticated";



GRANT SELECT("adres_tr") ON TABLE "public"."uygulama_alani" TO "anon";
GRANT SELECT("adres_tr") ON TABLE "public"."uygulama_alani" TO "authenticated";



GRANT SELECT("adres_en") ON TABLE "public"."uygulama_alani" TO "anon";
GRANT SELECT("adres_en") ON TABLE "public"."uygulama_alani" TO "authenticated";



GRANT SELECT("durum") ON TABLE "public"."uygulama_alani" TO "anon";
GRANT SELECT("durum") ON TABLE "public"."uygulama_alani" TO "authenticated";



GRANT SELECT("created_at") ON TABLE "public"."uygulama_alani" TO "anon";
GRANT SELECT("created_at") ON TABLE "public"."uygulama_alani" TO "authenticated";



GRANT SELECT("updated_at") ON TABLE "public"."uygulama_alani" TO "anon";
GRANT SELECT("updated_at") ON TABLE "public"."uygulama_alani" TO "authenticated";



GRANT ALL ON TABLE "public"."uygulama_bolum_kalemi" TO "service_role";



GRANT SELECT("id") ON TABLE "public"."uygulama_bolum_kalemi" TO "anon";
GRANT SELECT("id") ON TABLE "public"."uygulama_bolum_kalemi" TO "authenticated";



GRANT SELECT("tenant_id") ON TABLE "public"."uygulama_bolum_kalemi" TO "anon";
GRANT SELECT("tenant_id") ON TABLE "public"."uygulama_bolum_kalemi" TO "authenticated";



GRANT SELECT("bolum_id") ON TABLE "public"."uygulama_bolum_kalemi" TO "anon";
GRANT SELECT("bolum_id") ON TABLE "public"."uygulama_bolum_kalemi" TO "authenticated";



GRANT SELECT("aile_id") ON TABLE "public"."uygulama_bolum_kalemi" TO "anon";
GRANT SELECT("aile_id") ON TABLE "public"."uygulama_bolum_kalemi" TO "authenticated";



GRANT SELECT("sira") ON TABLE "public"."uygulama_bolum_kalemi" TO "anon";
GRANT SELECT("sira") ON TABLE "public"."uygulama_bolum_kalemi" TO "authenticated";



GRANT SELECT("haric") ON TABLE "public"."uygulama_bolum_kalemi" TO "anon";
GRANT SELECT("haric") ON TABLE "public"."uygulama_bolum_kalemi" TO "authenticated";



GRANT SELECT("kosul_tr") ON TABLE "public"."uygulama_bolum_kalemi" TO "anon";
GRANT SELECT("kosul_tr") ON TABLE "public"."uygulama_bolum_kalemi" TO "authenticated";



GRANT SELECT("kosul_en") ON TABLE "public"."uygulama_bolum_kalemi" TO "anon";
GRANT SELECT("kosul_en") ON TABLE "public"."uygulama_bolum_kalemi" TO "authenticated";



GRANT SELECT("durum") ON TABLE "public"."uygulama_bolum_kalemi" TO "anon";
GRANT SELECT("durum") ON TABLE "public"."uygulama_bolum_kalemi" TO "authenticated";



GRANT SELECT("created_at") ON TABLE "public"."uygulama_bolum_kalemi" TO "anon";
GRANT SELECT("created_at") ON TABLE "public"."uygulama_bolum_kalemi" TO "authenticated";



GRANT SELECT("updated_at") ON TABLE "public"."uygulama_bolum_kalemi" TO "anon";
GRANT SELECT("updated_at") ON TABLE "public"."uygulama_bolum_kalemi" TO "authenticated";



GRANT ALL ON TABLE "public"."uygulama_bolumu" TO "service_role";



GRANT SELECT("id") ON TABLE "public"."uygulama_bolumu" TO "anon";
GRANT SELECT("id") ON TABLE "public"."uygulama_bolumu" TO "authenticated";



GRANT SELECT("tenant_id") ON TABLE "public"."uygulama_bolumu" TO "anon";
GRANT SELECT("tenant_id") ON TABLE "public"."uygulama_bolumu" TO "authenticated";



GRANT SELECT("alan_id") ON TABLE "public"."uygulama_bolumu" TO "anon";
GRANT SELECT("alan_id") ON TABLE "public"."uygulama_bolumu" TO "authenticated";



GRANT SELECT("kod") ON TABLE "public"."uygulama_bolumu" TO "anon";
GRANT SELECT("kod") ON TABLE "public"."uygulama_bolumu" TO "authenticated";



GRANT SELECT("sira") ON TABLE "public"."uygulama_bolumu" TO "anon";
GRANT SELECT("sira") ON TABLE "public"."uygulama_bolumu" TO "authenticated";



GRANT SELECT("ad_tr") ON TABLE "public"."uygulama_bolumu" TO "anon";
GRANT SELECT("ad_tr") ON TABLE "public"."uygulama_bolumu" TO "authenticated";



GRANT SELECT("ad_en") ON TABLE "public"."uygulama_bolumu" TO "anon";
GRANT SELECT("ad_en") ON TABLE "public"."uygulama_bolumu" TO "authenticated";



GRANT SELECT("kural_etiket") ON TABLE "public"."uygulama_bolumu" TO "anon";
GRANT SELECT("kural_etiket") ON TABLE "public"."uygulama_bolumu" TO "authenticated";



GRANT SELECT("kural_tur") ON TABLE "public"."uygulama_bolumu" TO "anon";
GRANT SELECT("kural_tur") ON TABLE "public"."uygulama_bolumu" TO "authenticated";



GRANT SELECT("ana_sayfa") ON TABLE "public"."uygulama_bolumu" TO "anon";
GRANT SELECT("ana_sayfa") ON TABLE "public"."uygulama_bolumu" TO "authenticated";



GRANT SELECT("durum") ON TABLE "public"."uygulama_bolumu" TO "anon";
GRANT SELECT("durum") ON TABLE "public"."uygulama_bolumu" TO "authenticated";



GRANT SELECT("created_at") ON TABLE "public"."uygulama_bolumu" TO "anon";
GRANT SELECT("created_at") ON TABLE "public"."uygulama_bolumu" TO "authenticated";



GRANT SELECT("updated_at") ON TABLE "public"."uygulama_bolumu" TO "anon";
GRANT SELECT("updated_at") ON TABLE "public"."uygulama_bolumu" TO "authenticated";



GRANT ALL ON TABLE "public"."uygulama_kumesi" TO "service_role";



GRANT SELECT("id") ON TABLE "public"."uygulama_kumesi" TO "anon";
GRANT SELECT("id") ON TABLE "public"."uygulama_kumesi" TO "authenticated";



GRANT SELECT("tenant_id") ON TABLE "public"."uygulama_kumesi" TO "anon";
GRANT SELECT("tenant_id") ON TABLE "public"."uygulama_kumesi" TO "authenticated";



GRANT SELECT("kod") ON TABLE "public"."uygulama_kumesi" TO "anon";
GRANT SELECT("kod") ON TABLE "public"."uygulama_kumesi" TO "authenticated";



GRANT SELECT("durum") ON TABLE "public"."uygulama_kumesi" TO "anon";
GRANT SELECT("durum") ON TABLE "public"."uygulama_kumesi" TO "authenticated";



GRANT SELECT("created_at") ON TABLE "public"."uygulama_kumesi" TO "anon";
GRANT SELECT("created_at") ON TABLE "public"."uygulama_kumesi" TO "authenticated";



GRANT SELECT("updated_at") ON TABLE "public"."uygulama_kumesi" TO "anon";
GRANT SELECT("updated_at") ON TABLE "public"."uygulama_kumesi" TO "authenticated";



GRANT ALL ON TABLE "public"."uygulama_mahal" TO "service_role";



GRANT SELECT("id") ON TABLE "public"."uygulama_mahal" TO "anon";
GRANT SELECT("id") ON TABLE "public"."uygulama_mahal" TO "authenticated";



GRANT SELECT("tenant_id") ON TABLE "public"."uygulama_mahal" TO "anon";
GRANT SELECT("tenant_id") ON TABLE "public"."uygulama_mahal" TO "authenticated";



GRANT SELECT("kod") ON TABLE "public"."uygulama_mahal" TO "anon";
GRANT SELECT("kod") ON TABLE "public"."uygulama_mahal" TO "authenticated";



GRANT SELECT("tip") ON TABLE "public"."uygulama_mahal" TO "anon";
GRANT SELECT("tip") ON TABLE "public"."uygulama_mahal" TO "authenticated";



GRANT SELECT("ad_tr") ON TABLE "public"."uygulama_mahal" TO "anon";
GRANT SELECT("ad_tr") ON TABLE "public"."uygulama_mahal" TO "authenticated";



GRANT SELECT("ad_en") ON TABLE "public"."uygulama_mahal" TO "anon";
GRANT SELECT("ad_en") ON TABLE "public"."uygulama_mahal" TO "authenticated";



GRANT SELECT("mekanlar") ON TABLE "public"."uygulama_mahal" TO "anon";
GRANT SELECT("mekanlar") ON TABLE "public"."uygulama_mahal" TO "authenticated";



GRANT SELECT("baslik_tr") ON TABLE "public"."uygulama_mahal" TO "anon";
GRANT SELECT("baslik_tr") ON TABLE "public"."uygulama_mahal" TO "authenticated";



GRANT SELECT("baslik_en") ON TABLE "public"."uygulama_mahal" TO "anon";
GRANT SELECT("baslik_en") ON TABLE "public"."uygulama_mahal" TO "authenticated";



GRANT SELECT("alt_tr") ON TABLE "public"."uygulama_mahal" TO "anon";
GRANT SELECT("alt_tr") ON TABLE "public"."uygulama_mahal" TO "authenticated";



GRANT SELECT("alt_en") ON TABLE "public"."uygulama_mahal" TO "anon";
GRANT SELECT("alt_en") ON TABLE "public"."uygulama_mahal" TO "authenticated";



GRANT SELECT("adres_tr") ON TABLE "public"."uygulama_mahal" TO "anon";
GRANT SELECT("adres_tr") ON TABLE "public"."uygulama_mahal" TO "authenticated";



GRANT SELECT("adres_en") ON TABLE "public"."uygulama_mahal" TO "anon";
GRANT SELECT("adres_en") ON TABLE "public"."uygulama_mahal" TO "authenticated";



GRANT SELECT("hikaye_gorsel") ON TABLE "public"."uygulama_mahal" TO "anon";
GRANT SELECT("hikaye_gorsel") ON TABLE "public"."uygulama_mahal" TO "authenticated";



GRANT SELECT("hikaye_ust_tr") ON TABLE "public"."uygulama_mahal" TO "anon";
GRANT SELECT("hikaye_ust_tr") ON TABLE "public"."uygulama_mahal" TO "authenticated";



GRANT SELECT("hikaye_ust_en") ON TABLE "public"."uygulama_mahal" TO "anon";
GRANT SELECT("hikaye_ust_en") ON TABLE "public"."uygulama_mahal" TO "authenticated";



GRANT SELECT("hikaye_baslik_tr") ON TABLE "public"."uygulama_mahal" TO "anon";
GRANT SELECT("hikaye_baslik_tr") ON TABLE "public"."uygulama_mahal" TO "authenticated";



GRANT SELECT("hikaye_baslik_en") ON TABLE "public"."uygulama_mahal" TO "anon";
GRANT SELECT("hikaye_baslik_en") ON TABLE "public"."uygulama_mahal" TO "authenticated";



GRANT SELECT("hikaye_metin_tr") ON TABLE "public"."uygulama_mahal" TO "anon";
GRANT SELECT("hikaye_metin_tr") ON TABLE "public"."uygulama_mahal" TO "authenticated";



GRANT SELECT("hikaye_metin_en") ON TABLE "public"."uygulama_mahal" TO "anon";
GRANT SELECT("hikaye_metin_en") ON TABLE "public"."uygulama_mahal" TO "authenticated";



GRANT SELECT("hikaye_tam") ON TABLE "public"."uygulama_mahal" TO "anon";
GRANT SELECT("hikaye_tam") ON TABLE "public"."uygulama_mahal" TO "authenticated";



GRANT SELECT("durum") ON TABLE "public"."uygulama_mahal" TO "anon";
GRANT SELECT("durum") ON TABLE "public"."uygulama_mahal" TO "authenticated";



GRANT SELECT("created_at") ON TABLE "public"."uygulama_mahal" TO "anon";
GRANT SELECT("created_at") ON TABLE "public"."uygulama_mahal" TO "authenticated";



GRANT SELECT("updated_at") ON TABLE "public"."uygulama_mahal" TO "anon";
GRANT SELECT("updated_at") ON TABLE "public"."uygulama_mahal" TO "authenticated";



GRANT ALL ON TABLE "public"."uygulama_mahal_parca" TO "service_role";



GRANT SELECT("id") ON TABLE "public"."uygulama_mahal_parca" TO "anon";
GRANT SELECT("id") ON TABLE "public"."uygulama_mahal_parca" TO "authenticated";



GRANT SELECT("tenant_id") ON TABLE "public"."uygulama_mahal_parca" TO "anon";
GRANT SELECT("tenant_id") ON TABLE "public"."uygulama_mahal_parca" TO "authenticated";



GRANT SELECT("mahal_id") ON TABLE "public"."uygulama_mahal_parca" TO "anon";
GRANT SELECT("mahal_id") ON TABLE "public"."uygulama_mahal_parca" TO "authenticated";



GRANT SELECT("bolum_id") ON TABLE "public"."uygulama_mahal_parca" TO "anon";
GRANT SELECT("bolum_id") ON TABLE "public"."uygulama_mahal_parca" TO "authenticated";



GRANT SELECT("sira") ON TABLE "public"."uygulama_mahal_parca" TO "anon";
GRANT SELECT("sira") ON TABLE "public"."uygulama_mahal_parca" TO "authenticated";



GRANT SELECT("durum") ON TABLE "public"."uygulama_mahal_parca" TO "anon";
GRANT SELECT("durum") ON TABLE "public"."uygulama_mahal_parca" TO "authenticated";



GRANT SELECT("created_at") ON TABLE "public"."uygulama_mahal_parca" TO "anon";
GRANT SELECT("created_at") ON TABLE "public"."uygulama_mahal_parca" TO "authenticated";



GRANT SELECT("updated_at") ON TABLE "public"."uygulama_mahal_parca" TO "anon";
GRANT SELECT("updated_at") ON TABLE "public"."uygulama_mahal_parca" TO "authenticated";



GRANT SELECT ON TABLE "public"."venthub_quote_items" TO "authenticated";
GRANT ALL ON TABLE "public"."venthub_quote_items" TO "service_role";



GRANT INSERT("quote_id") ON TABLE "public"."venthub_quote_items" TO "authenticated";



GRANT INSERT("product_id") ON TABLE "public"."venthub_quote_items" TO "authenticated";



GRANT INSERT("product_name") ON TABLE "public"."venthub_quote_items" TO "authenticated";



GRANT INSERT("qty") ON TABLE "public"."venthub_quote_items" TO "authenticated";



GRANT INSERT("note") ON TABLE "public"."venthub_quote_items" TO "authenticated";



GRANT UPDATE("unit_price") ON TABLE "public"."venthub_quote_items" TO "authenticated";



GRANT UPDATE("currency") ON TABLE "public"."venthub_quote_items" TO "authenticated";



GRANT UPDATE("valid_until") ON TABLE "public"."venthub_quote_items" TO "authenticated";



GRANT INSERT("tenant_id") ON TABLE "public"."venthub_quote_items" TO "authenticated";



GRANT INSERT("line_no"),UPDATE("line_no") ON TABLE "public"."venthub_quote_items" TO "authenticated";



GRANT UPDATE("discount_rate") ON TABLE "public"."venthub_quote_items" TO "authenticated";



GRANT UPDATE("tax_rate") ON TABLE "public"."venthub_quote_items" TO "authenticated";



GRANT UPDATE("line_total") ON TABLE "public"."venthub_quote_items" TO "authenticated";



GRANT INSERT("group_label"),UPDATE("group_label") ON TABLE "public"."venthub_quote_items" TO "authenticated";



GRANT SELECT ON TABLE "public"."venthub_quotes" TO "authenticated";
GRANT ALL ON TABLE "public"."venthub_quotes" TO "service_role";



GRANT INSERT("user_id") ON TABLE "public"."venthub_quotes" TO "authenticated";



GRANT INSERT("source") ON TABLE "public"."venthub_quotes" TO "authenticated";



GRANT INSERT("source_project_id") ON TABLE "public"."venthub_quotes" TO "authenticated";



GRANT INSERT("status"),UPDATE("status") ON TABLE "public"."venthub_quotes" TO "authenticated";



GRANT INSERT("tenant_id") ON TABLE "public"."venthub_quotes" TO "authenticated";



GRANT INSERT("contact_name") ON TABLE "public"."venthub_quotes" TO "authenticated";



GRANT INSERT("contact_email") ON TABLE "public"."venthub_quotes" TO "authenticated";



GRANT INSERT("contact_phone") ON TABLE "public"."venthub_quotes" TO "authenticated";



GRANT INSERT,DELETE,UPDATE ON TABLE "public"."venthub_returns" TO "authenticated";
GRANT ALL ON TABLE "public"."venthub_returns" TO "service_role";



GRANT SELECT("id") ON TABLE "public"."venthub_returns" TO "authenticated";



GRANT SELECT("user_id") ON TABLE "public"."venthub_returns" TO "authenticated";



GRANT SELECT("order_id") ON TABLE "public"."venthub_returns" TO "authenticated";



GRANT SELECT("status") ON TABLE "public"."venthub_returns" TO "authenticated";



GRANT SELECT("reason") ON TABLE "public"."venthub_returns" TO "authenticated";



GRANT SELECT("description") ON TABLE "public"."venthub_returns" TO "authenticated";



GRANT SELECT("requested_at") ON TABLE "public"."venthub_returns" TO "authenticated";



GRANT SELECT("approved_at") ON TABLE "public"."venthub_returns" TO "authenticated";



GRANT SELECT("processed_at") ON TABLE "public"."venthub_returns" TO "authenticated";



GRANT SELECT("completed_at") ON TABLE "public"."venthub_returns" TO "authenticated";



GRANT SELECT("created_at") ON TABLE "public"."venthub_returns" TO "authenticated";



GRANT SELECT("updated_at") ON TABLE "public"."venthub_returns" TO "authenticated";



GRANT SELECT("tenant_id") ON TABLE "public"."venthub_returns" TO "authenticated";



GRANT SELECT ON TABLE "public"."view_admin_orders" TO "authenticated";
GRANT SELECT ON TABLE "public"."view_admin_orders" TO "service_role";



GRANT SELECT ON TABLE "public"."view_admin_returns" TO "authenticated";
GRANT SELECT ON TABLE "public"."view_admin_returns" TO "service_role";



GRANT SELECT ON TABLE "public"."view_admin_uninvoiced_orders" TO "authenticated";
GRANT SELECT ON TABLE "public"."view_admin_uninvoiced_orders" TO "service_role";



GRANT ALL ON TABLE "public"."vitrin_ayari" TO "service_role";



GRANT SELECT("id") ON TABLE "public"."vitrin_ayari" TO "anon";
GRANT SELECT("id") ON TABLE "public"."vitrin_ayari" TO "authenticated";



GRANT SELECT("tenant_id") ON TABLE "public"."vitrin_ayari" TO "anon";
GRANT SELECT("tenant_id") ON TABLE "public"."vitrin_ayari" TO "authenticated";



GRANT SELECT("garanti_yil") ON TABLE "public"."vitrin_ayari" TO "anon";
GRANT SELECT("garanti_yil") ON TABLE "public"."vitrin_ayari" TO "authenticated";



GRANT SELECT("stok_gosterimi") ON TABLE "public"."vitrin_ayari" TO "anon";
GRANT SELECT("stok_gosterimi") ON TABLE "public"."vitrin_ayari" TO "authenticated";



GRANT SELECT("durum") ON TABLE "public"."vitrin_ayari" TO "anon";
GRANT SELECT("durum") ON TABLE "public"."vitrin_ayari" TO "authenticated";



GRANT SELECT("created_at") ON TABLE "public"."vitrin_ayari" TO "anon";
GRANT SELECT("created_at") ON TABLE "public"."vitrin_ayari" TO "authenticated";



GRANT SELECT("updated_at") ON TABLE "public"."vitrin_ayari" TO "anon";
GRANT SELECT("updated_at") ON TABLE "public"."vitrin_ayari" TO "authenticated";



GRANT SELECT("sosyal") ON TABLE "public"."vitrin_ayari" TO "anon";
GRANT SELECT("sosyal") ON TABLE "public"."vitrin_ayari" TO "authenticated";



GRANT ALL ON TABLE "public"."webhook_olaylari" TO "service_role";



GRANT SELECT ON TABLE "public"."wizard_selections" TO "authenticated";
GRANT ALL ON TABLE "public"."wizard_selections" TO "service_role";



GRANT ALL ON TABLE "public"."yer" TO "service_role";
GRANT SELECT,DELETE ON TABLE "public"."yer" TO "authenticated";



GRANT INSERT("tenant_id") ON TABLE "public"."yer" TO "authenticated";



GRANT INSERT("ad"),UPDATE("ad") ON TABLE "public"."yer" TO "authenticated";



GRANT INSERT("tur"),UPDATE("tur") ON TABLE "public"."yer" TO "authenticated";



GRANT INSERT("ust_id"),UPDATE("ust_id") ON TABLE "public"."yer" TO "authenticated";



GRANT INSERT("il"),UPDATE("il") ON TABLE "public"."yer" TO "authenticated";



GRANT INSERT("ilce"),UPDATE("ilce") ON TABLE "public"."yer" TO "authenticated";



GRANT INSERT("adres"),UPDATE("adres") ON TABLE "public"."yer" TO "authenticated";



GRANT INSERT("aciklama"),UPDATE("aciklama") ON TABLE "public"."yer" TO "authenticated";









ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT SELECT ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT SELECT,INSERT,DELETE,UPDATE ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";































