-- ALT-430 · M0b panel okuma yetkisi (TASLAK: STS-86 P1 okuması sonrası damga ve sıra kesinleşir)
--
-- ═════════════════════════════════════════════════════════════════════════════
-- NİÇİN (cetvel: docs/standards/rls-yetki-karari-standard.md, migration-safety-standard.md; plan: docs/plans/admin-panel-ortak-altyapi-2026-12-24.md §7 M0b)
-- ═════════════════════════════════════════════════════════════════════════════
-- Canlı ölçüm (24 Aralık): katalog_model_fiyat, katalog_fiyat_listesi, katalog_model_stok → RLS açık, 0 politika, anon/authenticated için hiçbir kolon
-- yetkisi yok (panel okuyamaz). Diğer katalog tablolarında tek SELECT politikası `durum='yayinda'` (+ jwt_tenant_id) → panel taslak ve arşiv satırlarını
-- göremez. katalog_model'de kaynak, hiz_profili_kaynak, isi_egrisi_kaynak kolonlarına authenticated/anon için SELECT yok (bilinçli kolon kapısı).
--
-- TASARIM (kural 12: kiracı kapısı veritabanında; jwt_tenant_id() claim yokken varsayılan kiracıya düşer, yönetici kapısında KULLANILMAZ)
--   1) Yönetici SELECT politikaları (yalnız authenticated, yalnız SELECT): `is_admin_user()` VE `tenant_id = erp_kiracim()`. erp_kiracim() user_profiles'tan
--      rolü 'user' olmayanın kiracısını verir; profil yoksa NULL → koşul yanlış (fail-closed). Politikalar PERMISSIVE olduğundan mevcut `*_okuma_yayinda`
--      politikalarına DOKUNULMAZ; yönetici yalnız ek satır görür (taslak/arşiv).
--   2) fiyat/liste/stok tablolarına authenticated için tablo düzeyi SELECT verilir; satırları yalnız madde 1 politikası açar, yönetici olmayan oturum 0 satır
--      görür. anon'a yetki VERİLMEZ.
--   3) Gizli kolonlar (kaynak, hiz_profili_kaynak, isi_egrisi_kaynak) tablo yetkisiyle AÇILMAZ; panel bunları iki SECURITY DEFINER okuma RPC'siyle alır
--      (`katalog_panel_model_liste`, `katalog_panel_model_oku`): kapı katalog_yetki_coz(p_tenant,'panel') (oturumlu admin + claim kiracısı + profil),
--      her sorgu açık tenant süzgeçli (SECURITY DEFINER RLS'i aşar), ACL yalnız authenticated + service_role, set search_path = ''.
--   4) Alış fiyatı bu migration'da YOK (katalog tarafında maliyet tablosu yok; eski product_costs ayrı iş).
-- KAPSAM DIŞI (kart notu): seri düzeyi stok toplamı ve fiyat aralığı (aile özeti) ayrı RPC; D1a'da model listesi stok ve fiyat sütunları bu RPC'den gelir.
--
-- GERİ ALMA: scripts/db/geri-alma/20261224220000_panel_okuma_yetkisi.geri-al.sql
-- TİP/TABAN: iki yeni RPC tipe girer (supabase:gen); şema tabanı yenilenir (INV-TABAN-TAZE-1).
-- ⛔ Kural 13: migration'lı PR yalnız Recep onayıyla birleşir (master'a girince prod'a otomatik uygulanır). security-reviewer okuması zorunlu.

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

-- ─── 1) Yönetici SELECT politikaları (taslak/arşiv dahil) ─────────────────────
do $$
declare
  t text;
begin
  foreach t in array array[
    'katalog_model', 'katalog_aile', 'katalog_marka', 'katalog_ozellik', 'katalog_ozellik_grup', 'katalog_ozellik_deger',
    'vitrin_ayari', 'katalog_model_gorsel', 'katalog_model_stok', 'katalog_model_fiyat', 'katalog_fiyat_listesi'
  ] loop
    execute format('drop policy if exists %I on public.%I', t || '_okuma_yonetici', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (public.is_admin_user() and tenant_id = (select public.erp_kiracim()))',
      t || '_okuma_yonetici', t
    );
  end loop;
end
$$;

-- ─── 2) Tablo yetkisi: yalnız fiyat/liste/stok (diğerlerinin kolon yetkisi zaten var) ──
grant select on table public.katalog_model_fiyat to authenticated;
grant select on table public.katalog_fiyat_listesi to authenticated;
grant select on table public.katalog_model_stok to authenticated;

-- ─── 3) Okuma RPC'leri ───────────────────────────────────────────────────────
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
  p_boyut integer default 50
) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_ara text := nullif(btrim(coalesce(p_ara, '')), '');
  v_desen text;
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
  if p_sayfa is null or p_sayfa < 1 or p_boyut is null or p_boyut < 1 or p_boyut > 200 then
    raise exception 'katalog_panel_model_liste: sayfa/boyut geçersiz (boyut 1-200)' using errcode = '22023';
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
    when 'stok' then 's.stok_adedi'
    else null
  end;
  v_yon := case lower(coalesce(p_yon, 'asc')) when 'asc' then 'asc' when 'desc' then 'desc' else null end;
  if v_sutun is null or v_yon is null then
    raise exception 'katalog_panel_model_liste: sıralama geçersiz' using errcode = '22023';
  end if;

  -- LIKE özel karakterleri kaçırılır; kullanıcı girdisi sorgu metnine ASLA yazılmaz (parametre).
  v_desen := case when v_ara is null then null
    else '%' || replace(replace(replace(v_ara, '\', '\\'), '%', '\%'), '_', '\_') || '%' end;
  v_ofset := (p_sayfa - 1) * p_boyut;

  execute format($q$
    with suz as (
      select m.id, m.sku, m.model_kodu, m.ad_tr, m.ad_en, m.aile_id, m.durum, m.teklif_modu, m.kdv_orani, m.kaynak, m.updated_at,
             a.ad_tr as aile_ad_tr, k.ad as marka_ad, s.stok_adedi,
             (select count(*) from public.katalog_model_gorsel g where g.tenant_id = m.tenant_id and g.model_id = m.id and g.durum <> 'arsiv') as gorsel_sayisi
        from public.katalog_model m
        left join public.katalog_aile a on a.tenant_id = m.tenant_id and a.id = m.aile_id
        left join public.katalog_marka k on k.tenant_id = a.tenant_id and k.id = a.marka_id
        left join public.katalog_model_stok s on s.tenant_id = m.tenant_id and s.model_id = m.id
       where m.tenant_id = $1
         and ($2::text is null or m.ad_tr ilike $2 escape '\' or m.ad_en ilike $2 escape '\' or m.sku ilike $2 escape '\' or m.model_kodu ilike $2 escape '\')
         and ($3::text is null or m.durum = $3)
         and ($4::text is null or m.kaynak = $4)
         and ($5::uuid is null or m.aile_id = $5)
         and ($6::boolean is null or $6 = not exists (select 1 from public.katalog_model_gorsel g2 where g2.tenant_id = m.tenant_id and g2.model_id = m.id and g2.durum <> 'arsiv'))
         and ($7::boolean is null or m.teklif_modu = $7)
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
                      from public.katalog_model_fiyat f where f.tenant_id = $1 and f.model_id = sp.id and f.durum <> 'arsiv')
        ) order by sp.rn)
        from sayfa sp
      ), '[]'::jsonb)
    )
  $q$, v_sutun, v_yon)
  into v_sonuc
  using p_tenant, v_desen, p_durum, p_kaynak, p_aile_id, p_fotosuz, p_teklif_modu, p_boyut, v_ofset, p_sayfa;

  return v_sonuc;
end
$fn$;

create or replace function public.katalog_panel_model_oku(p_tenant uuid, p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_satir jsonb;
begin
  perform public.katalog_yetki_coz(p_tenant, 'panel');
  select to_jsonb(m) into v_satir
    from public.katalog_model m
   where m.tenant_id = p_tenant and m.id = p_id;
  return v_satir; -- bulunamazsa NULL; kaynak ve *_kaynak kolonları dahil (tablo yetkisiyle açık değil)
end
$fn$;

-- ─── 4) Yetki: anon ve PUBLIC YOK ─────────────────────────────────────────────
revoke all on function public.katalog_panel_model_liste(uuid, text, text, text, uuid, boolean, boolean, text, text, integer, integer) from public, anon;
revoke all on function public.katalog_panel_model_oku(uuid, uuid) from public, anon;
grant execute on function public.katalog_panel_model_liste(uuid, text, text, text, uuid, boolean, boolean, text, text, integer, integer) to authenticated, service_role;
grant execute on function public.katalog_panel_model_oku(uuid, uuid) to authenticated, service_role;

commit;
