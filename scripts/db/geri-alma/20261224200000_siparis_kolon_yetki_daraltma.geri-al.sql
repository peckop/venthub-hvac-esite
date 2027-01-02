-- ALT-419 geri alma — 20261224200000_siparis_kolon_yetki_daraltma.sql. ELLE, tek işlem.
--
-- NE GERİ ALINIR: authenticated için tablo düzeyi SELECT geri verilir (venthub_orders; kolon düzeyi SELECT kendiliğinden gereksizleşir ve kaldırılır);
-- view_admin_orders eski hâline döner (payment_token ve payment_debug kolonları görünümde yeniden yer alır, security_invoker=true).
-- ⚠GÜVENLİK: geri alma iç ödeme alanlarını (payment_token, payment_debug) müşteri oturumuna YENİDEN AÇAR. Yalnız yönetici ekranı kırılırsa ve yeni çözüm
-- hazır değilse, kısa süreli ve bilinçli kullan. Uygulama sonrası şema tabanı yeniden üretilir (INV-TABAN-TAZE-1): `sema-tabani-uret.yml`.
set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

-- DUR KAPISI (STS-86 sırası): bu geri alma tablo düzeyi SELECT'i geri verir. STS-86 kolonları (iç ödeme alanları) tabloda duruyorsa müşteri kendi
-- satırında onları okurdu. Önce STS-86 geri alması koşulur (20261224210000_*.geri-al.sql), sonra bu dosya.
do $$
begin
  if exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'venthub_orders'
       and column_name in ('checkout_form_url', 'onceki_odeme_tokenlari', 'form_kilidi_sahibi')
  ) then
    raise exception 'ALT-419 geri alma DURDU: STS-86 kolonları (checkout_form_url, onceki_odeme_tokenlari, form_kilidi_sahibi) tabloda; önce STS-86 geri almasını koş'
      using errcode = '55000';
  end if;
end $$;

grant select on table public.venthub_orders to authenticated;
revoke select (
  id, order_number, user_id, status, total_amount, shipping_method, shipping_address, billing_address, invoice_profile, payment_method, payment_status,
  conversation_id, shipping_carrier, shipping_tracking_number, shipped_at, delivered_at, created_at, updated_at, customer_name, customer_email, carrier,
  tracking_url, subtotal_snapshot, legal_consents, invoice_type, invoice_info, customer_phone, tracking_number, coupon_code, coupon_discount, locale,
  tenant_id, paid_at, paid_email_sent_at, currency
) on table public.venthub_orders from authenticated;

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
  o.payment_token,
  o.customer_phone,
  o.tracking_number,
  o.payment_debug,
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

revoke all on public.view_admin_orders from public, anon, authenticated, service_role;
grant select on public.view_admin_orders to authenticated, service_role;

do $guard$
declare
  v_secenek text[];
begin
  if not has_table_privilege('authenticated', 'public.venthub_orders', 'select') then
    raise exception 'geri alma guard: authenticated tablo düzeyi SELECT geri gelmedi';
  end if;
  select reloptions into v_secenek from pg_class where oid = 'public.view_admin_orders'::regclass;
  if v_secenek is null or not ('security_invoker=true' = any (v_secenek)) then
    raise exception 'geri alma guard: görünüm security_invoker=true değil (%)', v_secenek;
  end if;
  if not exists (
    select 1 from pg_attribute a
    where a.attrelid = 'public.view_admin_orders'::regclass and a.attname = 'payment_token' and not a.attisdropped
  ) then
    raise exception 'geri alma guard: payment_token kolonu görünüme dönmedi';
  end if;
  if has_table_privilege('anon', 'public.view_admin_orders', 'select') then
    raise exception 'geri alma guard: anon görünümü okuyabiliyor';
  end if;
end
$guard$;

commit;
