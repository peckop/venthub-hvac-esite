-- ALT-444 D1: panel kupon yazma işlevleri (kupon_olustur, kupon_durdur, kupon_guncelle) + kupon geçmişi anahtar genişlemesi.
-- KAYNAK/CETVEL: docs/standards/migration-safety-standard.md, rls-yetki-karari-standard.md; sözleşme Satış kartı STS-116 (OPS onaylı, 25 Aralık); A1 kapı kalıbı
--   (20261225110000_panel_iade_kupon_okuma.sql: panel_yonetici_kiracisi, 42501). Plan: tek PR, üç migration dosyası (D1 kupon, D2 sipariş, D3 iade geçişi).
-- ÖLÇÜM (canlı, SELECT): coupons'ta denetim tetiği YOK (yalnız updated_at); eski panel kendi denetim satırını yazıyor. Bu yüzden DENETİM SATIRINI İŞLEVLER YAZAR,
--   coupons'a tetik EKLENMEZ (eklenseydi eski panel yoluyla çift satır olurdu). Satır aynı işlemde yazılır; yazılamazsa işlev düşer (fail-closed).
-- KURAL (OPS): tablo doğrudan yazımı denetimsiz kalmamalı: bekçi testi bu migration'ın coupons'a authenticated yazma grant'i açmadığını ve her işlevin
--   denetim satırı yazdığını bağlar. (ALT-437 yalnız anon yazma grant'ini kapattı; authenticated tablo grant'i ve yönetici JWT'siyle doğrudan yazma ESKİ PANEL için hâlâ AÇIK: bu işlevler o yolu kapatmaz, eski panel emekli olunca kaldırılır, ayrı kart.)
-- İŞLEVLER (hepsi SECURITY DEFINER, search_path boş, yalnız authenticated; çağıran admin/super_admin, kiracı panel_yonetici_kiracisi() ile CANLI profilden;
--   kiracı parametresi YOK; müşteri/oturumsuz 42501; para hareketi, e-posta, dış çağrı YOK):
--   kupon_olustur(p_kod, p_tur, p_deger, p_neden, p_baslangic, p_bitis, p_sinir, p_enaz): tur percentage|fixed_amount; yüzde (0,100]; kod 3-50; kod zaten varsa 23505.
--     NOT: parametre sırası sözleşmeden farklı (zorunlu p_neden öne alındı: PostgreSQL varsayılanlı parametrenin ardına zorunlu parametre koydurmaz); istemci adlı çağırır.
--   kupon_durdur(p_id, p_etkin, p_neden, p_beklenen_guncelleme): is_active değiştirir; silme YOK.
--   kupon_guncelle(p_id, p_alanlar jsonb, p_neden, p_beklenen_guncelleme): izinli anahtarlar valid_from, valid_until, usage_limit, minimum_order_amount;
--     kod, tür, değer DEĞİŞMEZ; usage_limit < used_count ya da valid_until <= valid_from ise 22023.
--   Hata kodları: 42501 yetki, P0002 kayıt yok, P0409 eski (iyimser kilit: satırın updated_at ham değeri), 22023 geçersiz girdi/neden boş.
-- DENETİM BİÇİMİ: table_name='coupons', row_pk=kupon id, action 'create' | 'set_active' | 'update' (eski panelin satırlarıyla aynı kanal), before/after yalnız değişen/ilgili anahtarlar
--   (code, type, value, is_active, valid_from, valid_until, usage_limit, minimum_order_amount), comment=neden. admin_kupon_gecmisi (A1) bu dört yeni anahtarı da gösterir (aşağıda genişletildi).
-- GERİ ALMA: scripts/db/geri-alma/20261225140000_panel_kupon_yazma.geri-al.sql (üç işlevi düşürür, admin_kupon_gecmisi'ni A1 gövdesine döndürür). Veri değişikliği yok.
-- TİP/TABAN: üç yeni işlev tipe girer; şema tabanı yenilenir (üç dosya birlikte, tek taban + tek tip PR'ı).
-- ⚠ MIGRATION İÇERİR: prod'a otomatik uygulanır; yalnız Recep onayıyla birleşir.
set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

-- ─── 1) kupon_olustur ────────────────────────────────────────────────────────
create or replace function public.kupon_olustur(
  p_kod text,
  p_tur text,
  p_deger numeric,
  p_neden text,
  p_baslangic timestamptz default null,
  p_bitis timestamptz default null,
  p_sinir integer default null,
  p_enaz numeric default 0
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $f$
declare
  v_kiraci uuid := public.panel_yonetici_kiracisi();
  v_kod text := btrim(coalesce(p_kod, ''));
  v_neden text := btrim(coalesce(p_neden, ''));
  v_baslangic timestamptz := coalesce(p_baslangic, now());
  v_satir public.coupons%rowtype;
begin
  if v_kiraci is null then
    raise exception 'yetkisiz' using errcode = '42501';
  end if;
  if v_neden = '' then
    raise exception 'kupon_olustur: neden zorunlu' using errcode = '22023';
  end if;
  if char_length(v_kod) < 3 or char_length(v_kod) > 50 then
    raise exception 'kupon_olustur: kod 3-50 karakter olmalı' using errcode = '22023';
  end if;
  if p_tur is null or p_tur not in ('percentage', 'fixed_amount') then
    raise exception 'kupon_olustur: tür percentage ya da fixed_amount olmalı' using errcode = '22023';
  end if;
  if p_deger is null or p_deger = 'NaN'::numeric or round(p_deger, 2) <= 0 or (p_tur = 'percentage' and p_deger > 100) then
    raise exception 'kupon_olustur: değer geçersiz (yüzde 0-100 arası, tutar sıfırdan büyük)' using errcode = '22023';
  end if;
  if p_sinir is not null and p_sinir <= 0 then
    raise exception 'kupon_olustur: kullanım sınırı sıfırdan büyük olmalı' using errcode = '22023';
  end if;
  if coalesce(p_enaz, 0) < 0 or p_enaz = 'NaN'::numeric then
    raise exception 'kupon_olustur: asgari tutar negatif olamaz' using errcode = '22023';
  end if;
  if p_bitis is not null and p_bitis <= v_baslangic then
    raise exception 'kupon_olustur: bitiş başlangıçtan sonra olmalı' using errcode = '22023';
  end if;

  insert into public.coupons (tenant_id, code, discount_type, discount_value, valid_from, valid_until, usage_limit, minimum_order_amount, is_active, used_count, created_by)
  values (v_kiraci, v_kod, p_tur, p_deger, v_baslangic, p_bitis, p_sinir, coalesce(p_enaz, 0), true, 0, (select auth.uid()))
  returning * into v_satir;

  insert into public.admin_audit_log (actor, table_name, row_pk, action, before, after, comment, tenant_id)
  values ((select auth.uid()), 'coupons', v_satir.id::text, 'create', null,
          jsonb_build_object('code', v_satir.code, 'type', v_satir.discount_type, 'value', v_satir.discount_value, 'is_active', v_satir.is_active,
                             'valid_from', v_satir.valid_from, 'valid_until', v_satir.valid_until, 'usage_limit', v_satir.usage_limit,
                             'minimum_order_amount', v_satir.minimum_order_amount),
          v_neden, v_kiraci);

  return jsonb_build_object('id', v_satir.id, 'code', v_satir.code, 'discount_type', v_satir.discount_type, 'discount_value', v_satir.discount_value,
                            'is_active', v_satir.is_active, 'valid_from', v_satir.valid_from, 'valid_until', v_satir.valid_until,
                            'usage_limit', v_satir.usage_limit, 'used_count', v_satir.used_count, 'minimum_order_amount', v_satir.minimum_order_amount,
                            'created_at', v_satir.created_at, 'updated_at', v_satir.updated_at);
end
$f$;
comment on function public.kupon_olustur(text, text, numeric, text, timestamptz, timestamptz, integer, numeric) is
  'ALT-444 D1: yönetici kupon oluşturma. Denetim satırı aynı işlemde (fail-closed). Kiracı canlı profilden; para/e-posta yok.';

-- ─── 2) kupon_durdur ─────────────────────────────────────────────────────────
create or replace function public.kupon_durdur(
  p_id uuid,
  p_etkin boolean,
  p_neden text,
  p_beklenen_guncelleme timestamptz
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $f$
declare
  v_kiraci uuid := public.panel_yonetici_kiracisi();
  v_neden text := btrim(coalesce(p_neden, ''));
  v_eski public.coupons%rowtype;
  v_yeni public.coupons%rowtype;
begin
  if v_kiraci is null then
    raise exception 'yetkisiz' using errcode = '42501';
  end if;
  if v_neden = '' then
    raise exception 'kupon_durdur: neden zorunlu' using errcode = '22023';
  end if;
  if p_etkin is null or p_beklenen_guncelleme is null then
    raise exception 'kupon_durdur: etkin ve beklenen_guncelleme zorunlu' using errcode = '22023';
  end if;

  select * into v_eski from public.coupons c where c.id = p_id and c.tenant_id = v_kiraci for update;
  if not found then
    raise exception 'kupon bulunamadı' using errcode = 'P0002';
  end if;
  if v_eski.updated_at is distinct from p_beklenen_guncelleme then
    raise exception 'kupon başka biri tarafından değiştirildi' using errcode = 'P0409';
  end if;

  update public.coupons c set is_active = p_etkin where c.id = v_eski.id and c.tenant_id = v_kiraci returning * into v_yeni;

  insert into public.admin_audit_log (actor, table_name, row_pk, action, before, after, comment, tenant_id)
  values ((select auth.uid()), 'coupons', v_yeni.id::text, 'set_active',
          jsonb_build_object('is_active', v_eski.is_active), jsonb_build_object('is_active', v_yeni.is_active), v_neden, v_kiraci);

  return jsonb_build_object('id', v_yeni.id, 'code', v_yeni.code, 'discount_type', v_yeni.discount_type, 'discount_value', v_yeni.discount_value,
                            'is_active', v_yeni.is_active, 'valid_from', v_yeni.valid_from, 'valid_until', v_yeni.valid_until,
                            'usage_limit', v_yeni.usage_limit, 'used_count', v_yeni.used_count, 'minimum_order_amount', v_yeni.minimum_order_amount,
                            'created_at', v_yeni.created_at, 'updated_at', v_yeni.updated_at);
end
$f$;
comment on function public.kupon_durdur(uuid, boolean, text, timestamptz) is
  'ALT-444 D1: kuponu aç/kapat (silme yok). İyimser kilit P0409; denetim satırı aynı işlemde.';

-- ─── 3) kupon_guncelle ───────────────────────────────────────────────────────
create or replace function public.kupon_guncelle(
  p_id uuid,
  p_alanlar jsonb,
  p_neden text,
  p_beklenen_guncelleme timestamptz
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $f$
declare
  v_kiraci uuid := public.panel_yonetici_kiracisi();
  v_neden text := btrim(coalesce(p_neden, ''));
  v_izinli constant text[] := array['valid_from', 'valid_until', 'usage_limit', 'minimum_order_amount'];
  v_anahtar text;
  v_eski public.coupons%rowtype;
  v_yeni public.coupons%rowtype;
  v_baslangic timestamptz;
  v_bitis timestamptz;
  v_sinir integer;
  v_enaz numeric;
  v_before jsonb := '{}'::jsonb;
  v_after jsonb := '{}'::jsonb;
begin
  if v_kiraci is null then
    raise exception 'yetkisiz' using errcode = '42501';
  end if;
  if v_neden = '' then
    raise exception 'kupon_guncelle: neden zorunlu' using errcode = '22023';
  end if;
  if p_beklenen_guncelleme is null or p_alanlar is null or jsonb_typeof(p_alanlar) <> 'object' or p_alanlar = '{}'::jsonb then
    raise exception 'kupon_guncelle: alanlar nesne ve dolu, beklenen_guncelleme zorunlu' using errcode = '22023';
  end if;
  for v_anahtar in select jsonb_object_keys(p_alanlar) loop
    if v_anahtar <> all (v_izinli) then
      raise exception 'kupon_guncelle: değiştirilemeyen alan %', v_anahtar using errcode = '22023';
    end if;
  end loop;

  select * into v_eski from public.coupons c where c.id = p_id and c.tenant_id = v_kiraci for update;
  if not found then
    raise exception 'kupon bulunamadı' using errcode = 'P0002';
  end if;
  if v_eski.updated_at is distinct from p_beklenen_guncelleme then
    raise exception 'kupon başka biri tarafından değiştirildi' using errcode = 'P0409';
  end if;

  v_baslangic := v_eski.valid_from;
  v_bitis := v_eski.valid_until;
  v_sinir := v_eski.usage_limit;
  v_enaz := v_eski.minimum_order_amount;
  begin
    if p_alanlar ? 'valid_from' then
      v_baslangic := case when jsonb_typeof(p_alanlar -> 'valid_from') = 'null' then null else (p_alanlar ->> 'valid_from')::timestamptz end;
    end if;
    if p_alanlar ? 'valid_until' then
      v_bitis := case when jsonb_typeof(p_alanlar -> 'valid_until') = 'null' then null else (p_alanlar ->> 'valid_until')::timestamptz end;
    end if;
    if p_alanlar ? 'usage_limit' then
      v_sinir := case when jsonb_typeof(p_alanlar -> 'usage_limit') = 'null' then null else (p_alanlar ->> 'usage_limit')::integer end;
    end if;
    if p_alanlar ? 'minimum_order_amount' then
      v_enaz := (p_alanlar ->> 'minimum_order_amount')::numeric;
    end if;
  exception when invalid_text_representation or datetime_field_overflow or numeric_value_out_of_range or invalid_datetime_format then
    raise exception 'kupon_guncelle: alan değeri biçimi geçersiz' using errcode = '22023';
  end;

  if v_sinir is not null and (v_sinir <= 0 or v_sinir < coalesce(v_eski.used_count, 0)) then
    raise exception 'kupon_guncelle: kullanım sınırı kullanılan adetten az olamaz' using errcode = '22023';
  end if;
  if v_enaz is null or v_enaz = 'NaN'::numeric or v_enaz < 0 then
    raise exception 'kupon_guncelle: asgari tutar negatif olamaz' using errcode = '22023';
  end if;
  if v_bitis is not null and v_baslangic is not null and v_bitis <= v_baslangic then
    raise exception 'kupon_guncelle: bitiş başlangıçtan sonra olmalı' using errcode = '22023';
  end if;

  update public.coupons c
     set valid_from = v_baslangic, valid_until = v_bitis, usage_limit = v_sinir, minimum_order_amount = v_enaz
   where c.id = v_eski.id and c.tenant_id = v_kiraci
  returning * into v_yeni;

  -- Yalnız GERÇEKTEN değişen izinli alanlar before/after'a girer.
  if v_eski.valid_from is distinct from v_yeni.valid_from then
    v_before := v_before || jsonb_build_object('valid_from', v_eski.valid_from); v_after := v_after || jsonb_build_object('valid_from', v_yeni.valid_from);
  end if;
  if v_eski.valid_until is distinct from v_yeni.valid_until then
    v_before := v_before || jsonb_build_object('valid_until', v_eski.valid_until); v_after := v_after || jsonb_build_object('valid_until', v_yeni.valid_until);
  end if;
  if v_eski.usage_limit is distinct from v_yeni.usage_limit then
    v_before := v_before || jsonb_build_object('usage_limit', v_eski.usage_limit); v_after := v_after || jsonb_build_object('usage_limit', v_yeni.usage_limit);
  end if;
  if v_eski.minimum_order_amount is distinct from v_yeni.minimum_order_amount then
    v_before := v_before || jsonb_build_object('minimum_order_amount', v_eski.minimum_order_amount); v_after := v_after || jsonb_build_object('minimum_order_amount', v_yeni.minimum_order_amount);
  end if;

  insert into public.admin_audit_log (actor, table_name, row_pk, action, before, after, comment, tenant_id)
  values ((select auth.uid()), 'coupons', v_yeni.id::text, 'update', v_before, v_after, v_neden, v_kiraci);

  return jsonb_build_object('id', v_yeni.id, 'code', v_yeni.code, 'discount_type', v_yeni.discount_type, 'discount_value', v_yeni.discount_value,
                            'is_active', v_yeni.is_active, 'valid_from', v_yeni.valid_from, 'valid_until', v_yeni.valid_until,
                            'usage_limit', v_yeni.usage_limit, 'used_count', v_yeni.used_count, 'minimum_order_amount', v_yeni.minimum_order_amount,
                            'created_at', v_yeni.created_at, 'updated_at', v_yeni.updated_at);
end
$f$;
comment on function public.kupon_guncelle(uuid, jsonb, text, timestamptz) is
  'ALT-444 D1: kupon tarih/kullanım sınırı/asgari tutar güncelleme (kod, tür, değer DEĞİŞMEZ). İyimser kilit P0409; denetim satırı aynı işlemde.';

-- ─── 4) Yetki: anon ve PUBLIC YOK, service_role varsayılan ayrıcalıkla EXECUTE alır ama auth.uid() boş olduğundan 42501 (panel işlevleri yalnız oturumlu yönetici) ───────────────
revoke all on function public.kupon_olustur(text, text, numeric, text, timestamptz, timestamptz, integer, numeric) from public, anon;
revoke all on function public.kupon_durdur(uuid, boolean, text, timestamptz) from public, anon;
revoke all on function public.kupon_guncelle(uuid, jsonb, text, timestamptz) from public, anon;
grant execute on function public.kupon_olustur(text, text, numeric, text, timestamptz, timestamptz, integer, numeric) to authenticated;
grant execute on function public.kupon_durdur(uuid, boolean, text, timestamptz) to authenticated;
grant execute on function public.kupon_guncelle(uuid, jsonb, text, timestamptz) to authenticated;


-- ─── 5) Kupon geçmişi: yeni denetim anahtarları da görünsün (A1 işlevinin tek değişikliği v_izinli listesi; imza ve ACL aynı) ───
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
  -- Panelin yazdığı anahtarlar (CouponsTableBody + ALT-444 D1 işlevleri): oluşturma {code,type,value}; aç/kapat {is_active}; toplu {is_active,ids}.
  -- Başka anahtar ekrana DÖNMEZ (ileride denetim tetiği tam satır yazarsa created_by/tenant_id sızmasın).
  v_izinli constant text[] := array['code', 'type', 'value', 'is_active', 'ids', 'valid_from', 'valid_until', 'usage_limit', 'minimum_order_amount'];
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
