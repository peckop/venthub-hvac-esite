-- ALT-442 Dalga A1: panel iade okuma yolu (tutar ve yönetici notu) + kupon geçmişi okuma işlevi.
-- KAYNAK/CETVEL: docs/standards/rls-yetki-karari-standard.md, migration-safety-standard.md; OPS kararı 25 Aralık (ALT-442 planı):
--   (1) iade tutarı ve yönetici notu YÖNETİCİ OKUMA İŞLEVİYLE okunur, KOLON İZNİ AÇILMAZ; (2) kupon geçmişi yeni tablo değil,
--   admin_audit_log okuma işlevi (yalnız coupons satırları döner).
-- NİÇİN KOLON İZNİ DEĞİL: venthub_returns.refund_amount ve admin_notes kolonları authenticated'a bilinçli kapalı (20261224180000).
--   Kolon izni ROL düzeyindedir; müşteri de authenticated'tır ve satır politikası kendi iadesini açar: izin açılırsa müşteri kendi iadesinin
--   tutarını ve İÇ NOTU okurdu. Bu işlevler SECURITY DEFINER, canlı profil rolünden (panel_yonetici_kiracisi: admin/super_admin) kiracıyı alır.
-- KAPI: kiracı istemciden ALINMAZ (parametre yok); panel_yonetici_kiracisi() NULL ise (yönetici değil, profil yok, oturum yok) 42501.
--   Her sorgu açık tenant süzgeçli (SECURITY DEFINER RLS'i aşar). ACL yalnız authenticated (service_role da çağıramaz: auth.uid() NULL), anon YOK. search_path boş.
-- GERİ ALMA: scripts/db/geri-alma/20261225110000_panel_iade_kupon_okuma.geri-al.sql (üç işlev düşer; veri değişmez).
-- TİP/TABAN: üç yeni RPC tipe girer; şema tabanı yenilenir (INV-TABAN-TAZE-1).
-- ⚠ MIGRATION İÇERİR: prod'a otomatik uygulanır. Yalnız Recep onayıyla birleştirilir.
set lock_timeout = '5s';
set statement_timeout = '60s';

-- ─── 1) İade listesi: tutar ve yönetici notu dahil ───────────────────────────
create or replace function public.admin_iade_listesi(
  p_durum text default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  id uuid,
  user_id uuid,
  order_id uuid,
  status text,
  reason text,
  description text,
  refund_amount numeric,
  admin_notes text,
  requested_at timestamptz,
  approved_at timestamptz,
  processed_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz,
  toplam bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $f$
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
$f$;
comment on function public.admin_iade_listesi(text, integer, integer) is
  'ALT-442 A1: yönetici (admin/super_admin) iade listesi; refund_amount ve admin_notes dahil. Kiracı canlı profil rolünden. Kolon izni AÇILMAZ (müşteri kendi iadesinin iç notunu okurdu).';

-- ─── 2) İade detayı ──────────────────────────────────────────────────────────
create or replace function public.admin_iade_detay(p_id uuid)
returns table (
  id uuid,
  user_id uuid,
  order_id uuid,
  status text,
  reason text,
  description text,
  refund_amount numeric,
  admin_notes text,
  requested_at timestamptz,
  approved_at timestamptz,
  processed_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $f$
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
$f$;
comment on function public.admin_iade_detay(uuid) is
  'ALT-442 A1: yönetici iade detayı (tutar ve yönetici notu dahil); başka kiracının kaydı boş döner.';

-- ─── 3) Kupon geçmişi: yalnız coupons denetim satırları ───────────────────────
create or replace function public.admin_kupon_gecmisi(
  p_kupon_kodu text default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  id uuid,
  at timestamptz,
  actor uuid,
  row_pk text,
  action text,
  before jsonb,
  after jsonb,
  comment text,
  toplam bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $f$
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
$f$;
comment on function public.admin_kupon_gecmisi(text, integer, integer) is
  'ALT-442 A1: kupon değişiklik geçmişi (admin_audit_log, yalnız table_name=coupons). Yeni tablo yok; yönetici kapılı, kiracı canlı profilden.';

-- ─── 4) Yetki: anon ve PUBLIC YOK ────────────────────────────────────────────
revoke all on function public.admin_iade_listesi(text, integer, integer) from public, anon;
revoke all on function public.admin_iade_detay(uuid) from public, anon;
revoke all on function public.admin_kupon_gecmisi(text, integer, integer) from public, anon;
grant execute on function public.admin_iade_listesi(text, integer, integer) to authenticated;
grant execute on function public.admin_iade_detay(uuid) to authenticated;
grant execute on function public.admin_kupon_gecmisi(text, integer, integer) to authenticated;
