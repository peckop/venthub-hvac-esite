-- URN-409 geri alma — 20261229120500_katalog_seri_ekle_liste_sira.sql. ELLE, tek işlem.
-- (1) katalog_seri_ekle düşer: panel yeni seri açamaz (okuma etkilenmez); önce ekranın "Yeni seri" yolu kapatılır. Bu işlevle açılmış taslak seriler (kaynak=panel) KALIR;
--     gerekirse elle ve bilerek silinir (katalog_aile silme engeli tetiği devrede).
-- (2) katalog_panel_model_liste gövdesi 20261225120000'daki hâline döner (sıra: m.ad_tr). İmza aynı olduğu için ACL korunur.
begin;
-- (3) teslim_gun: kural listesi eski hâline döner, kolon düşer. ⚠ Dolu değer varsa ÖNCE yedek: select sku, teslim_gun from public.katalog_model where teslim_gun is not null;
do $g$
declare
  v_def text := pg_get_functiondef(to_regprocedure('public.katalog_tablo_kurali(text)'));
begin
  execute replace(v_def, '''teklif_modu,kdv_orani,teslim_gun,durum''', '''teklif_modu,kdv_orani,durum''');
end
$g$;
revoke all on function public.katalog_tablo_kurali(text) from public, anon, authenticated, service_role;
alter table public.katalog_model drop constraint if exists katalog_model_teslim_gun_ck;
alter table public.katalog_model drop column if exists teslim_gun;
drop trigger if exists katalog_aile_panel_sahiplik_tg on public.katalog_aile;
drop function if exists public.katalog_aile_panel_sahiplik();
drop function if exists public.katalog_seri_ekle(uuid, uuid, uuid, text, text, uuid, text);

create or replace function public.katalog_panel_model_liste(
  p_tenant uuid,
  p_ara text default null,
  p_durum text default null,
  p_kaynak text default null,
  p_aile_id uuid default null,
  p_fotosuz boolean default null,
  p_teklif_modu boolean default null,
  p_sirala text default 'ad',
  p_yon text default 'asc',
  p_sayfa integer default 1,
  p_boyut integer default 50,
  p_grup uuid default null,
  p_tur uuid default null,
  p_marka uuid default null,
  p_stok text default null
) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_ara text := nullif(btrim(coalesce(p_ara, '')), '');
  v_terimler text[];
  v_sutun text;
  v_yon text;
  v_ofset integer;
  v_sonuc jsonb;
begin
  perform public.katalog_yetki_coz(p_tenant, 'panel');

  if p_durum is not null and p_durum <> all (array['taslak', 'yayinda', 'arsiv']) then
    raise exception 'katalog_panel_model_liste: p_durum geçersiz' using errcode = '22023';
  end if;
  if p_kaynak is not null and p_kaynak <> all (array['unopim', 'panel']) then
    raise exception 'katalog_panel_model_liste: p_kaynak geçersiz' using errcode = '22023';
  end if;
  if p_stok is not null and p_stok <> all (array['var', 'yok']) then
    raise exception 'katalog_panel_model_liste: p_stok geçersiz (var|yok)' using errcode = '22023';
  end if;
  if p_sayfa is null or p_sayfa < 1 or p_sayfa > 100000 or p_boyut is null or p_boyut < 1 or p_boyut > 200 then
    raise exception 'katalog_panel_model_liste: sayfa/boyut geçersiz (sayfa 1-100000, boyut 1-200)' using errcode = '22023';
  end if;
  if v_ara is not null and length(v_ara) > 100 then
    raise exception 'katalog_panel_model_liste: arama en çok 100 karakter' using errcode = '22023';
  end if;

  v_sutun := case coalesce(p_sirala, 'ad')
    when 'ad' then 'm.ad_tr'
    when 'sku' then 'm.sku'
    when 'model_kodu' then 'm.model_kodu'
    when 'durum' then 'm.durum'
    when 'guncelleme' then 'm.updated_at'
    when 'stok' then 'm.stok_adedi'
    else null
  end;
  v_yon := case lower(coalesce(p_yon, 'asc')) when 'asc' then 'asc' when 'desc' then 'desc' else null end;
  if v_sutun is null or v_yon is null then
    raise exception 'katalog_panel_model_liste: sıralama geçersiz' using errcode = '22023';
  end if;

  -- Arama sözcükleri normalleşir; boşa inen sözcük atılır. Kullanıcı girdisi sorgu metnine ASLA yazılmaz (parametre; norm çıktısı yalnız [a-z0-9]).
  if v_ara is not null then
    select coalesce(array_agg(distinct t), '{}') into v_terimler
      from (select public.katalog_arama_norm(x) as t from unnest(regexp_split_to_array(v_ara, '\s+')) as x) s
     where t <> '';
    if cardinality(v_terimler) > 8 then
      raise exception 'katalog_panel_model_liste: arama en çok 8 ayrı sözcük' using errcode = '22023';
    end if;
    -- Yalnız simge/Latin dışı harften oluşan arama süzgeci KALDIRMAZ: hiçbir satırın samanlığında olmayan '#' terimi 0 satır döndürür (B4).
    if cardinality(v_terimler) = 0 then
      v_terimler := array['#'];
    end if;
  end if;
  v_ofset := (p_sayfa - 1) * p_boyut;

  execute format($q$
    with suz as (
      select m.id, m.sku, m.model_kodu, m.ad_tr, m.ad_en, m.aile_id, m.durum, m.teklif_modu, m.kdv_orani, m.kaynak, m.updated_at,
             a.ad_tr as aile_ad_tr, k.ad as marka_ad, s.stok_adedi,
             a.marka_id, s.barkod, s.dusuk_stok_esigi,
             kc.kademe as kat_kademe, kc.id as kat_id, kc.kod as kat_kod, kc.ad_tr as kat_ad_tr, kc.ad_en as kat_ad_en,
             kp.id as ust_id, kp.kod as ust_kod, kp.ad_tr as ust_ad_tr, kp.ad_en as ust_ad_en,
             (select g.yol from public.katalog_model_gorsel g
               where g.tenant_id = m.tenant_id and g.model_id = m.id and g.foto_turu = 'model' and g.durum <> 'arsiv'
               order by g.sira, g.id limit 1) as gorsel_yolu,
             (select count(*) from public.katalog_model_gorsel g where g.tenant_id = m.tenant_id and g.model_id = m.id and g.durum <> 'arsiv') as gorsel_sayisi
        from public.katalog_model m
        left join public.katalog_aile a on a.tenant_id = m.tenant_id and a.id = m.aile_id
        left join public.katalog_marka k on k.tenant_id = a.tenant_id and k.id = a.marka_id
        left join public.katalog_model_stok s on s.tenant_id = m.tenant_id and s.model_id = m.id
        left join public.katalog_kategori kc on kc.tenant_id = a.tenant_id and kc.id = a.kategori_id
        left join public.katalog_kategori kp on kp.tenant_id = kc.tenant_id and kp.id = kc.ust_id and kc.kademe = 2
        -- arama samanlığı: her alan ayrı normalleşir ve '|' ile birleşir (norm çıktısı '|' içermez: alanlar arası sahte eşleşme olmaz); yalnız arama varsa hesaplanır
        cross join lateral (select case when $2::text[] is null then null else
               public.katalog_arama_norm(m.sku) || '|' || public.katalog_arama_norm(m.model_kodu) || '|' || public.katalog_arama_norm(m.ad_tr) || '|'
            || public.katalog_arama_norm(m.ad_en) || '|' || public.katalog_arama_norm(k.ad) || '|' || public.katalog_arama_norm(a.ad_tr) || '|'
            || public.katalog_arama_norm(s.barkod) end as h offset 0) x
       where m.tenant_id = $1
         and ($2::text[] is null or not exists (
               select 1 from unnest($2::text[]) as t where x.h not like '%%' || t || '%%'))
         and ($3::text is null or m.durum = $3)
         and ($4::text is null or m.kaynak = $4)
         and ($5::uuid is null or m.aile_id = $5)
         and ($6::boolean is null or $6 = not exists (select 1 from public.katalog_model_gorsel g2 where g2.tenant_id = m.tenant_id and g2.model_id = m.id and g2.durum <> 'arsiv'))
         and ($7::boolean is null or m.teklif_modu = $7)
         and ($11::uuid is null or (case when kc.kademe = 1 then kc.id else kp.id end) = $11)
         and ($12::uuid is null or (kc.kademe = 2 and kc.id = $12))
         and ($13::uuid is null or a.marka_id = $13)
         and ($14::text is null or ($14 = 'var' and coalesce(s.stok_adedi, 0) > 0) or ($14 = 'yok' and coalesce(s.stok_adedi, 0) <= 0))
    ), sayfa as (
      select m.*, row_number() over (order by %s %s nulls last, m.id) as rn
        from suz as m
       order by rn
       limit $8 offset $9
    )
    select jsonb_build_object(
      'toplam', (select count(*) from suz),
      'sayfa', $10::integer,
      'boyut', $8::integer,
      'satirlar', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', sp.id, 'sku', sp.sku, 'model_kodu', sp.model_kodu, 'ad_tr', sp.ad_tr, 'ad_en', sp.ad_en,
          'aile_id', sp.aile_id, 'aile_ad_tr', sp.aile_ad_tr, 'marka_ad', sp.marka_ad,
          'durum', sp.durum, 'teklif_modu', sp.teklif_modu, 'kdv_orani', sp.kdv_orani, 'kaynak', sp.kaynak,
          'guncelleme', sp.updated_at, 'gorsel_sayisi', sp.gorsel_sayisi, 'stok_adedi', sp.stok_adedi,
          'fiyat', (select jsonb_build_object('min', min(coalesce(f.brut, round(f.net * (1 + f.kdv_orani / 100), 2))),
                                              'max', max(coalesce(f.brut, round(f.net * (1 + f.kdv_orani / 100), 2))),
                                              'para_birimi', case when count(distinct f.para_birimi) = 1 then min(f.para_birimi) end)
                      from public.katalog_model_fiyat f where f.tenant_id = $1 and f.model_id = sp.id and f.durum <> 'arsiv'),
          -- ALT-442 A2: yalnız EKLENEN alanlar
          'marka_id', sp.marka_id,
          'grup_id', case when sp.kat_kademe = 1 then sp.kat_id else sp.ust_id end,
          'grup_kod', case when sp.kat_kademe = 1 then sp.kat_kod else sp.ust_kod end,
          'grup_ad_tr', case when sp.kat_kademe = 1 then sp.kat_ad_tr else sp.ust_ad_tr end,
          'grup_ad_en', case when sp.kat_kademe = 1 then sp.kat_ad_en else sp.ust_ad_en end,
          'tur_id', case when sp.kat_kademe = 2 then sp.kat_id end,
          'tur_kod', case when sp.kat_kademe = 2 then sp.kat_kod end,
          'tur_ad_tr', case when sp.kat_kademe = 2 then sp.kat_ad_tr end,
          'tur_ad_en', case when sp.kat_kademe = 2 then sp.kat_ad_en end,
          'gorsel_url', sp.gorsel_yolu,
          'barkod', sp.barkod,
          'dusuk_stok_esigi', sp.dusuk_stok_esigi
        ) order by sp.rn)
        from sayfa sp
      ), '[]'::jsonb)
    )
  $q$, v_sutun, v_yon)
  into v_sonuc
  using p_tenant, v_terimler, p_durum, p_kaynak, p_aile_id, p_fotosuz, p_teklif_modu, p_boyut, v_ofset, p_sayfa,
        p_grup, p_tur, p_marka, p_stok;

  return v_sonuc;
end
$fn$;

commit;
