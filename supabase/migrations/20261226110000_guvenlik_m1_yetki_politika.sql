-- ALT-464 M1 + M4(products): satınalma tablolarında gereksiz okuma/yazma yetkileri daraltılır, tenants okuması kolonla sınırlanır,
-- products yazma politikalarına kiracı koşulu eklenir. Veri değişikliği yok; yalnız yetki ve politika.
-- KAYNAK/CETVEL: docs/standards/rls-yetki-karari-standard.md, db-grant-hygiene-standard.md, migration-safety-standard.md, auth-account-standard.md (A10); CLAUDE.md kural 12-13.
-- ÖLÇÜM (26 Aralık 2026, canlı yalnız SELECT): tek kiracı; products 442 satırın hepsi varsayılan kiracıda; irsaliye 0; ürün ile PO kiracısı çapraz satır 0;
--   anon suppliers/purchase_orders/purchase_order_items/goods_receipts SELECT var; authenticated goods_receipts INSERT ve purchase_order_items UPDATE/DELETE var;
--   anon ve authenticated tenants tablo SELECT var; products politikalarında kiracı koşulu yok.
-- ÇAĞIRAN ENVANTERİ: purchasing.service (PO insert/gömülü select/silme; items yalnız insert; irsaliye yazımı process_goods_receipt DEFINER), tenantServer.ts
--   (tenants okuması: id, name, subdomain, custom_domain, is_active, features, styles = aşağıdaki kolon grant'i), edge işlevleri service_role.
-- KULLANICI ETKİSİ: yok (tek kiracı); ikinci kiracıdan önce kapanmış olması şart.
-- GERİ ALMA: scripts/db/geri-alma/20261226110000_guvenlik_m1_yetki_politika.geri-al.sql (grant'ler ve eski politika tanımları).
set lock_timeout = '5s';
set statement_timeout = '60s';

-- 1) satınalma tablolarında anon SELECT (RLS satır vermiyordu; savunma derinliği)
revoke select on table public.suppliers, public.purchase_orders, public.purchase_order_items, public.goods_receipts from anon;

-- 2) irsaliye yazımı yalnız process_goods_receipt (SECURITY DEFINER) ve service_role ile
drop policy if exists goods_receipts_admin_insert on public.goods_receipts;
revoke insert, update, delete on table public.goods_receipts from authenticated;

-- 3) purchase_order_items: istemci yalnız ekler ve okur; qty_received işlevle güncellenir, silme PO cascade ile sürer
revoke update, delete on table public.purchase_order_items from authenticated;
-- NOT: purchase_order_items_admin_update/delete politikaları BİLEREK bırakıldı (grant olmadığı için etkisiz; geri almayı politikasız bırakmamak için).
-- NOT: INSERT tablo düzeyinde açık kalır (qty_received dahil kolon sınırı M2/M3 işi, ayrı kart).

-- 4) tenants: istemci rolleri yalnız ihtiyaç duyulan kolonları okur (config, theme_config, abonelik_plani, created_at kapanır)
revoke select on table public.tenants from anon, authenticated;
grant select (id, name, subdomain, custom_domain, is_active, features, styles) on table public.tenants to anon, authenticated;

-- 5) products: yazma politikalarına kiracı koşulu (select sarmalı: INV-RLS-SARMA-1)
drop policy if exists prod_admin_insert_opt on public.products;
create policy prod_admin_insert_opt on public.products for insert to authenticated
  with check (
    tenant_id = (select public.jwt_tenant_id())
    and exists (select 1 from public.user_profiles up
      where up.id = (select auth.uid()) and up.role::text = any (array['admin', 'super_admin', 'moderator']))
  );

drop policy if exists prod_admin_update_opt on public.products;
create policy prod_admin_update_opt on public.products for update to authenticated
  using (
    tenant_id = (select public.jwt_tenant_id())
    and exists (select 1 from public.user_profiles up
      where up.id = (select auth.uid()) and up.role::text = any (array['admin', 'super_admin', 'moderator']))
  )
  with check (
    tenant_id = (select public.jwt_tenant_id())
    and exists (select 1 from public.user_profiles up
      where up.id = (select auth.uid()) and up.role::text = any (array['admin', 'super_admin', 'moderator']))
  );

drop policy if exists prod_admin_delete_opt on public.products;
create policy prod_admin_delete_opt on public.products for delete to authenticated
  using (
    tenant_id = (select public.jwt_tenant_id())
    and exists (select 1 from public.user_profiles up
      where up.id = (select auth.uid()) and up.role::text = any (array['admin', 'super_admin', 'moderator']))
  );

-- öz-kontrol: beklenen yetki ve politika durumu yoksa migration geri sarılır
do $kontrol$
begin
  if has_table_privilege('anon', 'public.suppliers', 'SELECT')
     or has_table_privilege('anon', 'public.purchase_orders', 'SELECT')
     or has_table_privilege('anon', 'public.purchase_order_items', 'SELECT')
     or has_table_privilege('anon', 'public.goods_receipts', 'SELECT') then
    raise exception 'M1: anon satınalma SELECT hâlâ açık';
  end if;
  if has_table_privilege('authenticated', 'public.goods_receipts', 'INSERT')
     or has_table_privilege('authenticated', 'public.goods_receipts', 'UPDATE')
     or has_table_privilege('authenticated', 'public.goods_receipts', 'DELETE') then
    raise exception 'M1: authenticated goods_receipts yazma hâlâ açık';
  end if;
  if has_table_privilege('authenticated', 'public.purchase_order_items', 'UPDATE')
     or has_table_privilege('authenticated', 'public.purchase_order_items', 'DELETE') then
    raise exception 'M1: authenticated purchase_order_items update/delete hâlâ açık';
  end if;
  if has_table_privilege('anon', 'public.tenants', 'SELECT') or has_table_privilege('authenticated', 'public.tenants', 'SELECT') then
    raise exception 'M1: tenants tablo SELECT hâlâ açık';
  end if;
  if not (has_column_privilege('anon', 'public.tenants', 'id', 'SELECT') and has_column_privilege('authenticated', 'public.tenants', 'is_active', 'SELECT')) then
    raise exception 'M1: tenants kolon grant''i eksik';
  end if;
  -- iki rol için okunabilen kolon kümesi tam beklenen yedi kolon olmalı
  if exists (
    select 1 from (values ('anon'), ('authenticated')) r(rol)
    where (select string_agg(a.attname::text, ',' order by a.attname)
           from pg_attribute a
           where a.attrelid = 'public.tenants'::regclass and a.attnum > 0 and not a.attisdropped
             and has_column_privilege(r.rol, 'public.tenants', a.attname, 'SELECT'))
      is distinct from 'custom_domain,features,id,is_active,name,styles,subdomain'
  ) then
    raise exception 'M1: tenants okunabilen kolon kümesi beklenenden farklı';
  end if;
  -- products yazma politikaları: yalnız bu üçü, authenticated'a, kiracı koşuluyla (insert: with check; update: ikisi; delete: using)
  if (select count(*) from pg_policy where polrelid = 'public.products'::regclass and polpermissive and polcmd in ('a', 'w', 'd')) <> 3 then
    raise exception 'M1: products üzerinde beklenenden farklı yazma politikası sayısı';
  end if;
  if exists (
    select 1 from pg_policy p
    where p.polrelid = 'public.products'::regclass and p.polpermissive and p.polcmd in ('a', 'w', 'd')
      and (p.polroles <> array['authenticated'::regrole]::oid[]
        or case p.polcmd
             when 'a' then coalesce(pg_get_expr(p.polwithcheck, p.polrelid), '') !~ 'jwt_tenant_id'
             when 'w' then coalesce(pg_get_expr(p.polqual, p.polrelid), '') !~ 'jwt_tenant_id'
                           or coalesce(pg_get_expr(p.polwithcheck, p.polrelid), '') !~ 'jwt_tenant_id'
             else coalesce(pg_get_expr(p.polqual, p.polrelid), '') !~ 'jwt_tenant_id'
           end)
  ) then
    raise exception 'M1: products yazma politikası kiracı koşulsuz ya da rolü yanlış';
  end if;
  if exists (select 1 from pg_policy where polrelid = 'public.goods_receipts'::regclass and polname = 'goods_receipts_admin_insert') then
    raise exception 'M1: goods_receipts_admin_insert düşmedi';
  end if;
end
$kontrol$;
