-- Geri alma: 20261225140000_panel_kupon_yazma.sql (ALT-444 D1)
-- Elle koşulur (CI uygulamaz). Üç yazma işlevini düşürür, admin_kupon_gecmisi'ni A1 gövdesine (v_izinli: code, type, value, is_active, ids) döndürür.
-- Veri değişikliği yok: bu işlevlerle yazılmış kupon ve denetim satırları KALIR. Migration geçmiş kaydını silmez; yeniden uygulama ayrıca ele alınır.
set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

drop function if exists public.kupon_olustur(text, text, numeric, text, timestamptz, timestamptz, integer, numeric);
drop function if exists public.kupon_durdur(uuid, boolean, text, timestamptz);
drop function if exists public.kupon_guncelle(uuid, jsonb, text, timestamptz);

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

commit;
