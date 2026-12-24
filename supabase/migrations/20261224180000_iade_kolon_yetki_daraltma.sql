-- ALT-409 PR-1 · kolon yetkisi daraltma: venthub_returns (admin_notes, refund_amount) + view_admin_returns
--
-- ═════════════════════════════════════════════════════════════════════════════
-- NİÇİN (cetvel: docs/standards/rls-yetki-karari-standard.md, migration-safety-standard.md, db-grant-hygiene-standard.md)
-- ═════════════════════════════════════════════════════════════════════════════
-- Hesap › İade ve servis ekranı (TSR-255) müşteri oturumuyla bu tabloyu okur. Tablo `authenticated` için tablo düzeyinde SELECT taşıyordu; satır kapısı
-- (RLS) müşteriye KENDİ satırını verdiği için yönetici alanları (admin_notes, refund_amount) da müşterinin oturumundan okunabiliyordu. Kolon düzeyi kapı yok.
--
-- TASARIM
--   1) Tablo: authenticated için tablo düzeyi SELECT KALDIRILIR; yerine admin_notes ve refund_amount HARİÇ kolonlara kolon düzeyi SELECT verilir.
--      INSERT/UPDATE/DELETE aynen kalır (istemci yazımı iade_istemci_kayit_bekcisi tetiğiyle ve RLS ile zaten kapalı/yönetici-only; panelin admin_notes yazımı
--      UPDATE yetkisiyle devam eder). service_role dokunulmaz.
--   2) view_admin_returns: yöneticinin iade listesi yönetici alanlarını bu görünümden okur. Görünüm security_invoker idi (yani çağıranın yetkisiyle okurdu) ve
--      madde 1 sonrası yönetici de iki kolonu okuyamazdı. Görünüm SAHİBİNİN yetkisiyle okuyacak şekilde değişir (security_invoker=false); bu RLS'i ATLATIR, bu yüzden:
--        · kiracı süzgeci görünümün İÇİNDE: r.tenant_id = jwt_tenant_id() (kural 12; kiracısı farklı yönetici hiçbir satır görmez),
--        · yönetici kapısı görünümün İÇİNDE: is_admin_user() (müşteri ve yönetici olmayan oturum 0 satır görür),
--        · security_barrier = true (kullanıcı süzgeçleri/işlevleri bu iki koşuldan ÖNCE çalıştırılmaz),
--        · siparişle birleşim kiracı eşleşmesiyle: o.tenant_id = r.tenant_id,
--        · anon ve PUBLIC için hiçbir yetki yok; authenticated ve service_role yalnız SELECT (db-view-grant-hygiene kalıbı).
--      Not: service_role JWT'sinde kiracı iddiası yoksa jwt_tenant_id() sabit varsayılan kiracıya düşer; görünüm service_role için artık YALNIZ o kiracıyı gösterir
--      (daralma; görünümü service_role ile okuyan kod yoktur, Edge fonksiyonları tabloyu doğrudan okur).
--      Görünümü sonradan yeniden tanımlayan her migration kiracı + is_admin_user() + security_barrier'ı TAŞIMALIDIR (bekçi: INV-ALT409-IADE-KOLON-1 son tanım kolu).
--   3) Eski canlı site: müşteri iade sayfası (AccountReturnsPage) ve yönetici panosu (ReturnsTableBody, komut paleti, inboxCounts, orderStatusService) tabloyu
--      yalnız açık kolon listesiyle okur (id, order_id, reason, description, status, created_at; status; id); `select *` yoktur. Yönetici listesi ve arama
--      görünümü kullanır. Hiçbiri yönetici alanını doğrudan tablodan istemez; migration ile aynı anda kırılacak sorgu YOKTUR (ölçüm: ALT-409 kartı).
--   4) Neden listesi CHECK'i bu migration'da DEĞİL (OPS: sonra).
--
-- GERİ ALMA: scripts/db/geri-alma/20261224180000_iade_kolon_yetki_daraltma.geri-al.sql
-- TİP/TABAN: görünüm kolonları ve tablo Row tipleri DEĞİŞMEZ. Şema tabanı yenilenir (INV-TABAN-TAZE-1).

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

-- ─── 1) Tablo: yönetici kolonları müşteri oturumundan okunamaz ──────────────
revoke select on table public.venthub_returns from authenticated;
grant select (id, user_id, order_id, status, reason, description, requested_at, approved_at, processed_at, completed_at, created_at, updated_at, tenant_id)
  on table public.venthub_returns to authenticated;

-- ─── 2) Görünüm: sahibin yetkisiyle, kiracı + yönetici kapısı içeride ────────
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
left join public.venthub_orders o on o.id = r.order_id and o.tenant_id = r.tenant_id
where r.tenant_id = public.jwt_tenant_id()
  and (select public.is_admin_user());

alter view public.view_admin_returns set (security_invoker = false, security_barrier = true);

comment on view public.view_admin_returns is 'Admin iade listesinin okuma yüzeyi. Sahibin yetkisiyle okur (security_invoker=false, RLS atlanır): kiracı süzgeci (jwt_tenant_id) ve is_admin_user() kapısı GÖRÜNÜMÜN İÇİNDEDİR, security_barrier=true. Yazma yolu DEĞİL: statü güncellemeleri public.venthub_returns üzerinde yapılır. ALT-409.';

revoke all on public.view_admin_returns from public, anon, authenticated, service_role;
grant select on public.view_admin_returns to authenticated, service_role;

-- ─── 3) Doğrulama bloğu ─────────────────────────────────────────────────────
do $guard$
declare
  v_secenek text[];
begin
  if has_column_privilege('authenticated', 'public.venthub_returns', 'admin_notes', 'select')
     or has_column_privilege('authenticated', 'public.venthub_returns', 'refund_amount', 'select') then
    raise exception 'ALT-409 guard: authenticated yönetici kolonlarını hâlâ okuyabiliyor';
  end if;
  if has_table_privilege('authenticated', 'public.venthub_returns', 'select') then
    raise exception 'ALT-409 guard: authenticated tabloda tablo düzeyi SELECT tutuyor';
  end if;
  if not has_column_privilege('authenticated', 'public.venthub_returns', 'status', 'select')
     or not has_column_privilege('authenticated', 'public.venthub_returns', 'reason', 'select') then
    raise exception 'ALT-409 guard: authenticated kolon düzeyi SELECT eksik';
  end if;
  select reloptions into v_secenek from pg_class where oid = 'public.view_admin_returns'::regclass;
  if v_secenek is null or not ('security_barrier=true' = any (v_secenek)) or not ('security_invoker=false' = any (v_secenek)) then
    raise exception 'ALT-409 guard: görünüm seçenekleri beklenen değil (%)', v_secenek;
  end if;
  if has_table_privilege('anon', 'public.view_admin_returns', 'select') or has_table_privilege('public', 'public.view_admin_returns', 'select') then
    raise exception 'ALT-409 guard: anon ya da PUBLIC görünümü okuyabiliyor';
  end if;
  if not has_table_privilege('authenticated', 'public.view_admin_returns', 'select') or not has_table_privilege('service_role', 'public.view_admin_returns', 'select') then
    raise exception 'ALT-409 guard: authenticated ya da service_role görünümü okuyamıyor';
  end if;
end
$guard$;

commit;
