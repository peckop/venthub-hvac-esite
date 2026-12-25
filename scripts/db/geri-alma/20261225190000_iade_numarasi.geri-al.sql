-- ALT-458 geri alma: iade numarası kolonu, kısıtları, tetik, sayaç tablosu düşer; iki okuma işlevi iade_no'suz önceki dönüş tipine (20261225110000) döner.
-- ⚠ Verilmiş iade numaraları KAYBOLUR (kolon düşer). Geri almadan önce numaraları dışa al (select id, iade_no from public.venthub_returns).
-- ⚠ Yeniden uygulama AYNI numaraları vermeyi yalnız silinmiş/boşluklu iade yoksa garanti eder (numaralama (created_at, id) sırasıyla yeniden yapılır);
--   silinmiş iade varsa numaralar kayar. Bildirilmiş numaralar korunacaksa dışa aktarılan listeden elle geri yüklenir.
-- ⚠ public._migration_ledger satırı silinmez: CI migration'ı kendiliğinden yeniden uygulamaz; yeniden uygulama elle ve onayla yapılır.
-- Elle koşulur (CI uygulamaz). Önce panelin ve hesap ekranının iade_no kullanan kodu geri alınır.
set lock_timeout = '5s';
set statement_timeout = '60s';
begin;

drop trigger if exists iade_no_damgala on public.venthub_returns;
drop function if exists public.iade_no_damgala();

drop function if exists public.admin_iade_listesi(text, integer, integer);
drop function if exists public.admin_iade_detay(uuid);

alter table public.venthub_returns drop constraint if exists uq_venthub_returns_tenant_iade_no;
alter table public.venthub_returns drop constraint if exists venthub_returns_iade_no_bicim;
alter table public.venthub_returns drop column if exists iade_no;

drop table if exists public.iade_numara_sayaclari;

create function public.admin_iade_listesi(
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

create function public.admin_iade_detay(p_id uuid)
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

revoke all on function public.admin_iade_listesi(text, integer, integer) from public, anon;
revoke all on function public.admin_iade_detay(uuid) from public, anon;
grant execute on function public.admin_iade_listesi(text, integer, integer) to authenticated;
grant execute on function public.admin_iade_detay(uuid) to authenticated;

commit;
