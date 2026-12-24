-- STS-86 P1 GERİ ALMA — 20261224210000_sts86_misafir_sepet_katalog_kalem.sql'i geri alır.
--
-- ÖNKOŞUL (sıra): ÖNCE uç kapatılır (Edge önceki sürüm; sepet-dogrula ve iyzico-payment sepet dalı kalkar, satış kipi kapalı kalır), SONRA bu betik.
-- Açık formların callback'i (iyzico-callback) çalışmaya devam eder; bu betik callback'e dokunmaz.
--
-- İLK MİSAFİR SİPARİŞİNDEN / KATALOG KALEMLİ SİPARİŞTEN SONRA TAM GERİ ALMA İMKÂNSIZDIR: user_id ve product_id SET NOT NULL geri dönülemez (NULL değerli
-- satır varken uygulanamaz) ve misafir_sepet silinirse siparişin kaynağı kaybolur. Bu yüzden betik ÖNCE tablo kilidi (ACCESS EXCLUSIVE) altında sayar:
--   · misafir = true olan sipariş                       · misafir_sepet_id dolu sipariş            · user_id NULL olan sipariş
--   · katalog_model_id dolu sipariş KALEMİ (oturumlu müşteri de sepet yolundan katalog kalemi yazar, Y5)
--   · on_bilgi_kopyasi ya da yasal_onay_kaydi dolu sipariş (yasal kanıt kolonlarla birlikte SİLİNİR)
--   · kullanildi durumunda misafir_sepet satırı
-- Bunlardan HERHANGİ BİRİ varsa betik HİÇBİR ŞEY yapmadan, açıklayıcı hata ile DURUR (atomik; veri yerinde). Hiçbiri yoksa geri alır:
-- işlevler, cron işi, kolonlar, kısıtlar ve misafir_sepet kaldırılır, NOT NULL'lar döner, process_order_stock_reduction ESKİ gövdesine döner.
-- (hazir/iptal durumundaki sepetler geçicidir; tablo ile birlikte silinir.)
--
-- ALT-419 İLE SIRA (O3): scripts/db/geri-alma/20261224200000_siparis_kolon_yetki_daraltma.geri-al.sql authenticated'e venthub_orders üzerinde TABLO DÜZEYİ SELECT
-- GERİ VERİR. O betik STS-86 kolonları (checkout_form_url, onceki_odeme_tokenlari, form_kilidi_sahibi, form_kilidi_at, form_acildi_at, misafir_sepet_id,
-- on_bilgi_kopyasi, yasal_onay_kaydi, misafir, kargo_tutari, anonimlestirildi_at) tabloda VARKEN koşarsa bu iç alanlar müşteri oturumundan okunur hale gelir.
-- Bu yüzden iki geri almanın sırası SABİTTİR: ÖNCE bu betik (STS-86 kolonları silinir), SONRA ALT-419 geri almasının (gerekirse). Tersi yasaktır.

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

do $g$
declare
  v_say bigint;
begin
  if to_regclass('public.venthub_orders') is null or to_regclass('public.venthub_order_items') is null then
    raise exception 'STS-86 geri alma: venthub_orders / venthub_order_items bulunamadi';
  end if;

  -- sayımla geri alma arasında yeni satır girmesin
  execute 'lock table public.venthub_orders in access exclusive mode';
  execute 'lock table public.venthub_order_items in access exclusive mode';
  if to_regclass('public.misafir_sepet') is not null then
    execute 'lock table public.misafir_sepet in access exclusive mode';
  end if;

  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'venthub_orders' and column_name = 'misafir') then
    execute 'select count(*) from public.venthub_orders where misafir' into v_say;
    if v_say > 0 then
      raise exception 'STS-86 geri alma DURDU: % misafir siparisi var (misafir = true); tam geri alma imkansiz, tablo ve kolonlar KALIR', v_say;
    end if;
    execute 'select count(*) from public.venthub_orders where misafir_sepet_id is not null' into v_say;
    if v_say > 0 then
      raise exception 'STS-86 geri alma DURDU: % siparis misafir_sepet_id tasiyor; tam geri alma imkansiz, tablo ve kolonlar KALIR', v_say;
    end if;
    -- B6: ödeme/KVKK iz kolonları dolu satır varsa kolonlarla birlikte SİLİNİRDİ: DUR
    execute 'select count(*) from public.venthub_orders where cardinality(onceki_odeme_tokenlari) > 0 or checkout_form_url is not null or anonimlestirildi_at is not null' into v_say;
    if v_say > 0 then
      raise exception 'STS-86 geri alma DURDU: % siparis onceki_odeme_tokenlari / checkout_form_url / anonimlestirildi_at tasiyor (kolonla birlikte silinirdi); tablo ve kolonlar KALIR', v_say;
    end if;
    execute 'select count(*) from public.venthub_orders where on_bilgi_kopyasi is not null or yasal_onay_kaydi is not null' into v_say;
    if v_say > 0 then
      raise exception 'STS-86 geri alma DURDU: % siparis yasal onay kaydi / on bilgi kopyasi tasiyor (kolonla birlikte silinirdi); tablo ve kolonlar KALIR', v_say;
    end if;
  end if;

  execute 'select count(*) from public.venthub_orders where user_id is null' into v_say;
  if v_say > 0 then
    raise exception 'STS-86 geri alma DURDU: % siparisin user_id degeri NULL; user_id SET NOT NULL uygulanamaz, tablo ve kolonlar KALIR', v_say;
  end if;

  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'venthub_order_items' and column_name = 'katalog_model_id') then
    execute 'select count(*) from public.venthub_order_items where katalog_model_id is not null' into v_say;
    if v_say > 0 then
      raise exception 'STS-86 geri alma DURDU: % siparis kaleminde katalog_model_id dolu (oturumlu musteri dahil); tam geri alma imkansiz, tablo ve kolonlar KALIR', v_say;
    end if;
  end if;

  execute 'select count(*) from public.venthub_order_items where product_id is null' into v_say;
  if v_say > 0 then
    raise exception 'STS-86 geri alma DURDU: % siparis kaleminin product_id degeri NULL; product_id SET NOT NULL uygulanamaz, tablo ve kolonlar KALIR', v_say;
  end if;

  if to_regclass('public.misafir_sepet') is not null then
    execute 'select count(*) from public.misafir_sepet where durum = ''kullanildi''' into v_say;
    if v_say > 0 then
      raise exception 'STS-86 geri alma DURDU: % misafir_sepet kaydi kullanildi durumunda (siparisin kaynagi); tablo KALIR', v_say;
    end if;
  end if;
end
$g$;

-- cron işi
do $cron$
begin
  if to_regprocedure('cron.unschedule(text)') is not null then
    perform cron.unschedule('misafir-sepet-temizle')
      where exists (select 1 from cron.job where jobname = 'misafir-sepet-temizle');
  end if;
end
$cron$;

-- işlevler
drop function if exists public.payment_debug_izin_listesi(jsonb);
drop function if exists public.misafir_siparis_anonimlestir(uuid, uuid, text, boolean, integer, boolean, text, text);
drop function if exists public.misafir_siparis_olustur(uuid, uuid, text, uuid, text, text, text, jsonb, jsonb, jsonb, text, jsonb, text, text, text);
drop function if exists public.misafir_sepet_temizle(integer, integer);
drop function if exists public.vitrin_fiyat(uuid[]);
drop function if exists public.vitrin_fiyat_kiraci(uuid, uuid[]);
drop function if exists public.misafir_kargo_kurus_ayir(bigint, numeric);
drop function if exists public.misafir_kurus(numeric);

-- stok düşümü ESKİ gövdesine döner (2026-12-24 tabanı; imza aynı, ACL: yalnız service_role)
create or replace function public.process_order_stock_reduction(p_order_id text)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog, public'
as $f$
declare
  v_order_uuid uuid;
  v_order_exists boolean := false;
  v_processed_count int := 0;
  v_failed_products text[] := '{}';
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

  -- Idempotenslik: bu siparis icin zaten `order_sale` hareketi varsa tekrar dusme.
  if exists(
    select 1 from public.inventory_movements
    where (order_id = v_order_uuid or batch_id = v_order_uuid)
      and reason = 'order_sale'
  ) then
    return jsonb_build_object(
      'success', true,
      'message', 'Stock already reduced for this order',
      'processed_count', 0,
      'order_id', p_order_id
    );
  end if;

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
$f$;

revoke all on function public.process_order_stock_reduction(text) from public, anon, authenticated;
grant execute on function public.process_order_stock_reduction(text) to service_role;

-- KVKK: anonymize_user_personal_data 2026-12-24 TABANINDAKİ (ALT-355 kiracı kapılı) gövdesine döner; gövde tabandan BİREBİR alınmıştır.
-- İmza ve ACL aynı kalır (service_role). STS-86'nın eklediği kolonlar/kuralları (payment_token, legal_consents, order_email_events, p_dry_run NULL kapısı) gider.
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
  v_adres int; v_fatura_profil int; v_sepet int; v_proje int; v_sihirbaz int; v_iletisim int;
  v_erp jsonb;                   -- ALT-307 ERP-1b: erp_kvkk_temizle sayıları
  v_hedef_kiraci uuid;           -- ALT-355: hedef kullanıcının profil kiracısı (profil yoksa null)
  v_cagiran_kiraci uuid := public.jwt_tenant_id();   -- ALT-355: çağıranın kiracısı (service_role ve claim yoksa varsayılan kiracı)
begin
  if p_user_id is null then
    raise exception 'p_user_id zorunlu';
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
  update public.venthub_orders
     set customer_name  = '[ANONİMLEŞTİRİLDİ]',
         customer_email = null,
         customer_phone = null,
         shipping_address = jsonb_build_object('anonim', true),
         billing_address  = jsonb_build_object('anonim', true),
         invoice_info     = jsonb_build_object('anonim', true),
         updated_at = now()
   where user_id = p_user_id and created_at < v_cutoff and tenant_id = v_cagiran_kiraci;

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

revoke all on function public.anonymize_user_personal_data(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.anonymize_user_personal_data(uuid, uuid, boolean) to service_role;

-- kısıtlar ve indeksler
alter table public.venthub_order_items drop constraint if exists venthub_order_items_katalog_model_fk;
alter table public.venthub_order_items drop constraint if exists venthub_order_items_kaynak_ck;
drop index if exists public.venthub_order_items_katalog_model_idx;
alter table public.venthub_orders drop constraint if exists venthub_orders_sahip_ck;
alter table public.venthub_orders drop constraint if exists venthub_orders_kargo_tutari_ck;
alter table public.venthub_orders drop constraint if exists venthub_orders_yasal_onay_kaydi_ck;
alter table public.venthub_orders drop constraint if exists venthub_orders_misafir_sepet_fk;
drop index if exists public.venthub_orders_misafir_sepet_id_uq;

-- kolonlar
alter table public.venthub_order_items drop column if exists katalog_model_id;
alter table public.venthub_orders drop column if exists misafir;
alter table public.venthub_orders drop column if exists misafir_sepet_id;
alter table public.venthub_orders drop column if exists kargo_tutari;
alter table public.venthub_orders drop column if exists anonimlestirildi_at;
alter table public.venthub_orders drop column if exists checkout_form_url;
alter table public.venthub_orders drop column if exists form_acildi_at;
alter table public.venthub_orders drop column if exists form_kilidi_at;
alter table public.venthub_orders drop column if exists form_kilidi_sahibi;
alter table public.venthub_orders drop column if exists onceki_odeme_tokenlari;
alter table public.venthub_orders drop column if exists on_bilgi_kopyasi;
alter table public.venthub_orders drop column if exists yasal_onay_kaydi;

-- NOT NULL geri (yukarıdaki sayım NULL satır olmadığını kanıtladı)
alter table public.venthub_orders alter column user_id set not null;
alter table public.venthub_order_items alter column product_id set not null;

-- sepet tablosu
drop table if exists public.misafir_sepet;

do $g$
begin
  if to_regclass('public.misafir_sepet') is not null then
    raise exception 'STS-86 geri alma: misafir_sepet kaldi';
  end if;
  if exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'venthub_orders'
       and column_name in ('misafir', 'misafir_sepet_id', 'kargo_tutari', 'anonimlestirildi_at', 'checkout_form_url', 'form_acildi_at',
                           'form_kilidi_at', 'form_kilidi_sahibi', 'onceki_odeme_tokenlari', 'on_bilgi_kopyasi', 'yasal_onay_kaydi')
  ) or exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'venthub_order_items' and column_name = 'katalog_model_id'
  ) then
    raise exception 'STS-86 geri alma: STS-86 kolonlari kaldi';
  end if;
  if to_regprocedure('public.misafir_siparis_anonimlestir(uuid,uuid,text,boolean,integer,boolean,text,text)') is not null or to_regprocedure('public.vitrin_fiyat(uuid[])') is not null or to_regprocedure('public.misafir_sepet_temizle(integer,integer)') is not null then
    raise exception 'STS-86 geri alma: STS-86 islevleri kaldi';
  end if;
end
$g$;

commit;
