-- ALT-419 · kolon yetkisi daraltma: venthub_orders (payment_token, payment_debug) + view_admin_orders
--
-- ═════════════════════════════════════════════════════════════════════════════
-- NİÇİN (cetvel: docs/standards/rls-yetki-karari-standard.md, migration-safety-standard.md, db-grant-hygiene-standard.md)
-- ═════════════════════════════════════════════════════════════════════════════
-- Sipariş tablosu `authenticated` için tablo düzeyinde SELECT taşıyordu; satır kapısı (RLS) müşteriye KENDİ satırını verdiği için ödeme sağlayıcısına
-- ait iki iç alan (payment_token, payment_debug) müşterinin oturumundan okunabiliyordu. Kolon düzeyi kapı yok. Emsal: 20261224180000_iade_kolon_yetki_daraltma.sql.
--
-- TASARIM
--   1) Tablo: authenticated için tablo düzeyi SELECT KALDIRILIR; yerine payment_token ve payment_debug HARİÇ tüm kolonlara kolon düzeyi SELECT verilir.
--      INSERT/UPDATE/DELETE aynen kalır (yalnız SELECT daralır); service_role dokunulmaz. Edge fonksiyonları service_role ile okur.
--      Not (yeni kolon): tabloya sonradan eklenen kolon varsayılan olarak authenticated için OKUNAMAZ kalır; müşteri/yönetici ekranı okuyacaksa o kolon bu listeye
--      eklenmelidir (bekçi: INV-ALT419-SIPARIS-KOLON-1 tablo Row tipiyle bu listeyi eşitler).
--   2) view_admin_orders: security_invoker=true görünüm, tanımındaki HER kolon için çağıranın yetkisini ister; tanımda o.payment_token ve o.payment_debug
--      olduğu için madde 1 sonrası görünümden yalnız izinli kolon seçilse bile "permission denied for table" döner (yerel PostgreSQL 17 ile ölçüldü).
--      Bu yüzden görünüm iki kolonsuz yeniden tanımlanır. Kolon çıkarıldığı için CREATE OR REPLACE olmaz: DROP + CREATE. security_invoker=true KORUNUR
--      (RLS çağırana göre uygulanır; yönetici kiracı süzgeci ve yönetici politikası tablodaki politikalardan gelir). Bağlı görünüm yok (ölçüldü: başka görünüm bu
--      görünümü kaynak almıyor). CREATE sonrası yetkiler db-view-grant-hygiene kalıbıyla yeniden kurulur.
--   3) Okuyucular (eski canlı site): hiçbir istemci ve Edge okuyucusu iki kolonu adıyla istemez, `select('*')` yoktur (ölçüm: ALT-419 kartı).
--      fn_admin_get_orders SECURITY DEFINER'dır, bu değişiklikten etkilenmez.
--
-- GERİ ALMA: scripts/db/geri-alma/20261224200000_siparis_kolon_yetki_daraltma.geri-al.sql
-- TİP/TABAN: venthub_orders Row tipi DEĞİŞMEZ; view_admin_orders Row tipinden payment_token ve payment_debug çıkar (aynı değişiklikte güncellenir). Şema tabanı yenilenir (INV-TABAN-TAZE-1).
-- ⛔ Kural 13: migration'lı PR yalnız Recep onayıyla birleşir (master'a girince prod'a otomatik uygulanır).

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

-- ─── 1) Tablo: iç ödeme alanları müşteri oturumundan okunamaz ───────────────
revoke select on table public.venthub_orders from authenticated;
grant select (
  id, order_number, user_id, status, total_amount, shipping_method, shipping_address, billing_address, invoice_profile, payment_method, payment_status,
  conversation_id, shipping_carrier, shipping_tracking_number, shipped_at, delivered_at, created_at, updated_at, customer_name, customer_email, carrier,
  tracking_url, subtotal_snapshot, legal_consents, invoice_type, invoice_info, customer_phone, tracking_number, coupon_code, coupon_discount, locale,
  tenant_id, paid_at, paid_email_sent_at, currency
) on table public.venthub_orders to authenticated;

-- ─── 2) Görünüm: iki iç alan olmadan yeniden tanımlanır (invoker korunur) ────
drop view public.view_admin_orders;

create view public.view_admin_orders with (security_invoker = true) as
select
  o.id,
  o.order_number,
  o.user_id,
  o.status,
  o.total_amount,
  o.shipping_method,
  o.shipping_address,
  o.billing_address,
  o.invoice_profile,
  o.payment_method,
  o.payment_status,
  o.conversation_id,
  o.shipping_carrier,
  o.shipping_tracking_number,
  o.shipped_at,
  o.delivered_at,
  o.created_at,
  o.updated_at,
  o.customer_name,
  o.customer_email,
  o.carrier,
  o.tracking_url,
  o.subtotal_snapshot,
  o.legal_consents,
  o.invoice_type,
  o.invoice_info,
  o.customer_phone,
  o.tracking_number,
  o.coupon_code,
  o.coupon_discount,
  o.locale,
  o.tenant_id,
  o.id::text as id_text,
  o.conversation_id as conversation_id_text,
  coalesce(o.id::text, '') || ' ' ||
  coalesce(o.conversation_id, '') || ' ' ||
  coalesce(o.order_number, '') || ' ' ||
  coalesce(o.customer_email, '') || ' ' ||
  coalesce(o.customer_name, '') || ' ' ||
  coalesce(o.customer_phone, '') || ' ' ||
  coalesce(o.invoice_info::text, '') || ' ' ||
  coalesce(o.billing_address::text, '') || ' ' ||
  coalesce(o.shipping_address::text, '') || ' ' ||
  coalesce(p.full_name, '') as search_text
from public.venthub_orders o
left join public.user_profiles p on o.user_id = p.id;

alter view public.view_admin_orders owner to postgres;

comment on view public.view_admin_orders is 'Admin siparis listesinin okuma yuzeyi. security_invoker=true: RLS cagirana gore uygulanir. payment_token ve payment_debug kolonlari bilerek YOK (authenticated icin okunamaz, ALT-419). Yazma yolu DEGIL.';

revoke all on public.view_admin_orders from public, anon, authenticated, service_role;
grant select on public.view_admin_orders to authenticated, service_role;

-- ─── 3) Doğrulama bloğu ─────────────────────────────────────────────────────
do $guard$
declare
  v_secenek text[];
  v_kolon text;
begin
  if has_column_privilege('authenticated', 'public.venthub_orders', 'payment_token', 'select')
     or has_column_privilege('authenticated', 'public.venthub_orders', 'payment_debug', 'select') then
    raise exception 'ALT-419 guard: authenticated iç ödeme kolonlarını hâlâ okuyabiliyor';
  end if;
  if has_table_privilege('authenticated', 'public.venthub_orders', 'select') then
    raise exception 'ALT-419 guard: authenticated tabloda tablo düzeyi SELECT tutuyor';
  end if;
  -- payment_token ve payment_debug dışındaki her kolon authenticated için okunabilir olmalı
  for v_kolon in
    select a.attname::text
    from pg_attribute a
    where a.attrelid = 'public.venthub_orders'::regclass
      and a.attnum > 0
      and not a.attisdropped
      and a.attname not in ('payment_token', 'payment_debug')
  loop
    if not has_column_privilege('authenticated', 'public.venthub_orders', v_kolon, 'select') then
      raise exception 'ALT-419 guard: authenticated % kolonunu okuyamıyor', v_kolon;
    end if;
  end loop;
  if not has_table_privilege('service_role', 'public.venthub_orders', 'select') then
    raise exception 'ALT-419 guard: service_role tablo SELECT yetkisini kaybetmiş';
  end if;
  if has_table_privilege('anon', 'public.venthub_orders', 'select') then
    raise exception 'ALT-419 guard: anon tabloyu okuyabiliyor';
  end if;
  select reloptions into v_secenek from pg_class where oid = 'public.view_admin_orders'::regclass;
  if v_secenek is null or not ('security_invoker=true' = any (v_secenek)) then
    raise exception 'ALT-419 guard: görünüm security_invoker=true değil (%)', v_secenek;
  end if;
  if exists (
    select 1 from pg_attribute a
    where a.attrelid = 'public.view_admin_orders'::regclass
      and a.attnum > 0
      and not a.attisdropped
      and a.attname in ('payment_token', 'payment_debug')
  ) then
    raise exception 'ALT-419 guard: görünüm iç ödeme kolonlarını hâlâ taşıyor';
  end if;
  if has_table_privilege('anon', 'public.view_admin_orders', 'select') or has_table_privilege('public', 'public.view_admin_orders', 'select') then
    raise exception 'ALT-419 guard: anon ya da PUBLIC görünümü okuyabiliyor';
  end if;
  if not has_table_privilege('authenticated', 'public.view_admin_orders', 'select') or not has_table_privilege('service_role', 'public.view_admin_orders', 'select') then
    raise exception 'ALT-419 guard: authenticated ya da service_role görünümü okuyamıyor';
  end if;
end
$guard$;

commit;
