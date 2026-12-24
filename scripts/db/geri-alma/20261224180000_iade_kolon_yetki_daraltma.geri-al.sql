-- ALT-409 PR-1 geri alma — 20261224180000_iade_kolon_yetki_daraltma.sql. ELLE, tek işlem.
--
-- NE GERİ ALINIR: authenticated için tablo düzeyi SELECT geri verilir (venthub_returns; kolon düzeyi SELECT kendiliğinden gereksizleşir ve kaldırılır);
-- view_admin_returns eski hâline döner (security_invoker=true, kiracı/yönetici süzgeci içeride yok, RLS çağırana göre uygulanır).
-- ⚠GÜVENLİK: geri alma yönetici alanlarını (admin_notes, refund_amount) müşteri oturumuna YENİDEN AÇAR. Yalnız görünüm yüzünden yönetici panosu kırılırsa ve
-- yeni çözüm hazır değilse, kısa süreli ve bilinçli kullan.
-- Uygulama sonrası şema tabanı yeniden üretilir (INV-TABAN-TAZE-1): `sema-tabani-uret.yml`.
set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

grant select on table public.venthub_returns to authenticated;
revoke select (id, user_id, order_id, status, reason, description, requested_at, approved_at, processed_at, completed_at, created_at, updated_at, tenant_id)
  on table public.venthub_returns from authenticated;

create or replace view public.view_admin_returns as
select
  r.id,
  r.user_id,
  r.order_id,
  r.status,
  r.reason,
  r.description,
  r.refund_amount,
  r.admin_notes,
  r.requested_at,
  r.approved_at,
  r.processed_at,
  r.completed_at,
  r.created_at,
  r.updated_at,
  r.tenant_id,
  o.order_number,
  o.customer_name,
  o.customer_email,
  o.total_amount,
  coalesce(r.reason, '') || ' ' ||
  coalesce(r.description, '') || ' ' ||
  coalesce(o.order_number, '') || ' ' ||
  coalesce(o.customer_name, '') || ' ' ||
  coalesce(o.customer_email, '') as search_text
from public.venthub_returns r
left join public.venthub_orders o on o.id = r.order_id;

alter view public.view_admin_returns set (security_invoker = true);
alter view public.view_admin_returns reset (security_barrier);

comment on view public.view_admin_returns is 'Admin iade listesinin okuma yüzeyi. security_invoker=true -- RLS cagirana gore uygulanir. Yazma yolu DEGIL: statu guncellemeleri public.venthub_returns uzerinde yapilir.';

revoke all on public.view_admin_returns from public, anon, authenticated, service_role;
grant select on public.view_admin_returns to authenticated, service_role;

do $guard$
declare
  v_secenek text[];
begin
  if not has_table_privilege('authenticated', 'public.venthub_returns', 'select') then
    raise exception 'geri alma guard: authenticated tablo düzeyi SELECT geri gelmedi';
  end if;
  select reloptions into v_secenek from pg_class where oid = 'public.view_admin_returns'::regclass;
  if v_secenek is null or not ('security_invoker=true' = any (v_secenek)) or 'security_barrier=true' = any (v_secenek) then
    raise exception 'geri alma guard: görünüm seçenekleri eski hâle dönmedi (%)', v_secenek;
  end if;
  if has_table_privilege('anon', 'public.view_admin_returns', 'select') then
    raise exception 'geri alma guard: anon görünümü okuyabiliyor';
  end if;
end
$guard$;

commit;
