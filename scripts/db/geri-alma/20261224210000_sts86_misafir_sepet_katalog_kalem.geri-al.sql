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
drop function if exists public.misafir_siparis_olustur(uuid, uuid, uuid, text, text, text, jsonb, jsonb, jsonb, text, jsonb, text, text, text);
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
  if to_regprocedure('public.vitrin_fiyat(uuid[])') is not null or to_regprocedure('public.misafir_sepet_temizle(integer,integer)') is not null then
    raise exception 'STS-86 geri alma: STS-86 islevleri kaldi';
  end if;
end
$g$;

commit;
