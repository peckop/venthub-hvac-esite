-- ALT-435 · M2: panel ürün yazma sarmalayıcıları (katalog_urun_ekle, katalog_urun_guncelle)
--
-- NİÇİN (plan docs/plans/admin-panel-ortak-altyapi-2026-12-24.md §2.2, U-11; karar 413 tek yazım kapısı): panel ürün yazımı katalog_yukle(...,'panel')
-- zincirinden geçer; bu iki işlev o zincirin ÜSTÜNE yalnız dört şey koyar: (1) kapalı alan listesi (beyaz liste), (2) kaynak='panel' sabiti,
-- (3) iyimser kilit (VH409), (4) sabit hata sözleşmesi. Doğrulama ve kaynak kuralı katalog_isle/katalog_tablo_kurali(text,jsonb)'da (M1) KALIR; burada kopyalanmaz.
-- Yeni tablo/kolon/politika yok. Bağımlılık: M1 (ALT-434, 20261224233000).
--
-- DAVRANIŞ
--   katalog_urun_ekle(p_tenant_id, p_satir)       → { id, sku, updated_at (ham metin), islem:'ekle' }
--     · p_satir yalnız katalog_model'in yazılabilir kolonlarını taşır; kaynak, tenant_id, id, created_at, updated_at 22023. kaynak='panel' burada sabit yazılır.
--     · sku zorunlu (22004); (tenant, sku) varsa 23505 (katalog_isle yoksa güncelleme sayardı: önceden denetlenir).
--   katalog_urun_guncelle(p_tenant_id, p_id, p_alanlar, p_beklenen_guncelleme) → { id, sku, updated_at, islem:'guncelle'|'degismez' }
--     · Önce kiracı advisory kilidi ('katalog:'||tenant, katalog_isle ve doğrulama tetiğiyle AYNI anahtar; aynı işlemde yeniden alınabilir: yeni kilit sırası yok),
--       sonra satır okunur, updated_at ham damgası p_beklenen_guncelleme ile (mikrosaniye) eşit değilse VH409; sonra yazılır. Karşılaştırma ve yazım tek kilit altındadır.
--     · Gönderilmeyen alan DEĞİŞMEZ (katalog_isle yalnız gönderilen kolonları farklar ve yazar); eski satırdan DOLDURMA yapılmaz.
--     · sku değişmez (gelen sku satırdakinden farklıysa 22023). Eski satır kaynak='unopim' ise M1 kuralı yalnız durum/teklif_modu/kdv_orani'ye izin verir (42501).
--   jsonb kolonları:
--     · teknik (nesne): ANAHTAR BAZINDA BİRLEŞTİRİLİR; yalnız gönderilen anahtarlar değişir, açık JSON null o anahtarı SİLER; bilinmeyen anahtarı
--       katalog_satir_dogrula (katalog_ozellik sözlüğü) reddeder (23514). Birleşik sonuç bütün olarak doğrulanır.
--     · ekstra, hiz_profili, isi_egrisi (dizi) ve hiz_profili_kaynak, isi_egrisi_kaynak (nesne/dizi): BÜTÜN DEĞİŞTİRİLİR (anahtar birleşimi tanımsız); null = kolonu boşalt.
--       hiz_profili/isi_egrisi dolu olunca kendi _kaynak kolonu da dolu olmalıdır (tablo CHECK'i), istemci ikisini birlikte gönderir.
--       ⚠VERİ KAYBI RİSKİ (panel sözleşmesi): bu alanlar bütün değiştiği için eksik gövde gönderen istemci eski elemanları SESSİZCE siler (ekstra [a,b] iken [a] gönderilirse sonuç [a]).
--       SÖZLEŞME: bu alanlar ya HİÇ gönderilmez ya da okunan tam değerle (düzenlenmiş hâliyle bütün) gönderilir; kısmi gönderim yoktur.
--   Hata sözleşmesi (SQLSTATE): 22004 boş/eksik, 22023 geçersiz alan, 23505 SKU var, VH409 eski sürüm, 42501 yetki ya da kaynak kuralı, 23514 doğrulama
--   (katalog_yukle'den aynen), P0002 satır yok.
--
-- GÜVENLİK: SECURITY DEFINER, set search_path = '', kiracı kapısı katalog_yukle içindeki katalog_yetki_coz (panel: oturumlu yönetici + app_metadata.tenant_id eşit +
-- user_profiles doğrulaması; jwt_tenant_id kullanılmaz). Bu işlevler yetki kararını KENDİSİ almaz, ama hiçbir okuma/ön denetim yetki çözülmeden yapılmasın diye
-- ilk ifade katalog_yetki_coz'dur. ACL: postgres, authenticated; anon, PUBLIC ve service_role yok (service_role 'panel' çağıramaz, katalog_yetki_coz reddeder: grant işlevsiz olurdu).
-- NOT (K2): katalog_yukle authenticated'a açık kalır; iyimser kilit ve SKU-var denetimi yalnız bu sarmalayıcılardadır. Panel kodu katalog_model için
-- katalog_yukle'yi DOĞRUDAN çağırmaz (yalnız bu iki RPC); doğrudan çağrı kayıp güncellemeye açıktır (kaynak kuralı ve kiracı kapısı yine tutar).
-- Boyut: p_satir/p_alanlar 256 KB üstü 54000 (kilitten önce).
-- GERİ ALMA: scripts/db/geri-alma/20261224234000_katalog_urun_yaz_m2.geri-al.sql (iki drop function; veri değişikliği yok).

set lock_timeout = '5s';
set statement_timeout = '60s';

create or replace function public.katalog_urun_ekle(p_tenant_id uuid, p_satir jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kural jsonb;
  v_izinli text[];
  v_anahtar text;
  v_satir jsonb;
  v_rapor jsonb;
  v_id uuid;
  v_upd timestamptz;
begin
  -- 1) Yetki ve kiracı kapısı HER ŞEYDEN ÖNCE (fail-closed).
  perform public.katalog_yetki_coz(p_tenant_id, 'panel');

  if p_satir is null or jsonb_typeof(p_satir) is distinct from 'object' or p_satir = '{}'::jsonb then
    raise exception 'katalog_urun_ekle: p_satir boş ya da nesne değil' using errcode = '22004';
  end if;
  if octet_length(p_satir::text) > 262144 then
    raise exception 'katalog_urun_ekle: p_satir çok büyük (256 KB tavan)' using errcode = '54000';
  end if;
  if nullif(btrim(coalesce(p_satir ->> 'sku', '')), '') is null then
    raise exception 'katalog_urun_ekle: sku zorunlu' using errcode = '22004';
  end if;

  -- 2) Beyaz liste: yeni satırda panel p ∪ y yazar, kaynak HARİÇ (sabit).
  v_kural := public.katalog_tablo_kurali('katalog_model', null);
  v_izinli := array(select x from jsonb_array_elements_text(v_kural -> 'y') x where x <> 'kaynak');
  for v_anahtar in select jsonb_object_keys(p_satir) loop
    if v_anahtar <> all (v_izinli) then
      raise exception 'katalog_urun_ekle: yazılamayan alan: %', v_anahtar using errcode = '22023';
    end if;
  end loop;

  -- 3) Kiracı kilidi (katalog_isle ve tetikle aynı anahtar), sonra SKU çakışması: katalog_isle var olan SKU'yu güncelleme sayardı.
  perform pg_advisory_xact_lock(hashtextextended('katalog:' || p_tenant_id::text, 0));
  if exists (select 1 from public.katalog_model m where m.tenant_id = p_tenant_id and m.sku = p_satir ->> 'sku') then
    raise exception 'katalog_urun_ekle: sku zaten var: %', p_satir ->> 'sku' using errcode = '23505';
  end if;

  v_satir := p_satir || jsonb_build_object('kaynak', 'panel');
  v_rapor := public.katalog_yukle(p_tenant_id, 'katalog_model', jsonb_build_array(v_satir), 'panel', false);

  select m.id, m.updated_at into v_id, v_upd
    from public.katalog_model m where m.tenant_id = p_tenant_id and m.sku = p_satir ->> 'sku';
  return jsonb_build_object('id', v_id, 'sku', p_satir ->> 'sku', 'updated_at', v_upd::text, 'islem', 'ekle');
end
$$;

create or replace function public.katalog_urun_guncelle(p_tenant_id uuid, p_id uuid, p_alanlar jsonb, p_beklenen_guncelleme text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_eski public.katalog_model%rowtype;
  v_kural jsonb;
  v_yazilabilir text[];
  v_tum text[];
  v_anahtar text;
  v_beklenen timestamptz;
  v_alanlar jsonb;
  v_teknik jsonb;
  v_rapor jsonb;
  v_islem text;
  v_upd timestamptz;
begin
  -- 1) Yetki ve kiracı kapısı HER ŞEYDEN ÖNCE (fail-closed).
  perform public.katalog_yetki_coz(p_tenant_id, 'panel');

  if p_id is null then
    raise exception 'katalog_urun_guncelle: p_id boş' using errcode = '22004';
  end if;
  if p_alanlar is null or jsonb_typeof(p_alanlar) is distinct from 'object' or p_alanlar = '{}'::jsonb then
    raise exception 'katalog_urun_guncelle: p_alanlar boş ya da nesne değil' using errcode = '22004';
  end if;
  if octet_length(p_alanlar::text) > 262144 then
    raise exception 'katalog_urun_guncelle: p_alanlar çok büyük (256 KB tavan)' using errcode = '54000';
  end if;
  if nullif(btrim(coalesce(p_beklenen_guncelleme, '')), '') is null then
    raise exception 'katalog_urun_guncelle: p_beklenen_guncelleme boş' using errcode = '22004';
  end if;
  -- Yalnız ofsetli ISO biçimi (RPC'nin döndürdüğü ham metin): 'now'/'today'/'infinity' ve ofsetsiz metin (oturum saat dilimine bağlı) reddedilir.
  if p_beklenen_guncelleme !~ '^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}(:?\d{2})?)$' or not pg_input_is_valid(p_beklenen_guncelleme, 'timestamptz') then
    raise exception 'katalog_urun_guncelle: p_beklenen_guncelleme ofsetli ISO zaman damgası olmalı' using errcode = '22023';
  end if;
  v_beklenen := p_beklenen_guncelleme::timestamptz;

  -- 2) Kiracı kilidi: karşılaştırma ve yazım aynı kilit altında (katalog_isle ve tetik aynı anahtarı yeniden alır).
  perform pg_advisory_xact_lock(hashtextextended('katalog:' || p_tenant_id::text, 0));

  select * into v_eski from public.katalog_model m where m.tenant_id = p_tenant_id and m.id = p_id;
  if not found then
    raise exception 'katalog_urun_guncelle: ürün yok' using errcode = 'P0002';
  end if;
  if v_eski.updated_at is distinct from v_beklenen then
    raise exception 'katalog_urun_guncelle: eski sürüm (VH409)' using errcode = 'VH409';
  end if;

  -- 3) Alan listesi: sistem alanları ve bilinmeyen anahtar 22023; satıra göre yazılamayan alan 42501 (kaynak kuralı).
  v_kural := public.katalog_tablo_kurali('katalog_model', to_jsonb(v_eski));
  v_yazilabilir := array(select x from jsonb_array_elements_text(v_kural -> 'y') x);
  v_tum := array(select x from jsonb_array_elements_text(public.katalog_tablo_kurali('katalog_model', null) -> 'y') x);
  for v_anahtar in select jsonb_object_keys(p_alanlar) loop
    if v_anahtar in ('kaynak', 'tenant_id', 'id', 'created_at', 'updated_at') then
      raise exception 'katalog_urun_guncelle: yazılamayan alan: %', v_anahtar using errcode = '22023';
    elsif v_anahtar = 'sku' then
      if p_alanlar ->> 'sku' is distinct from v_eski.sku then
        raise exception 'katalog_urun_guncelle: sku değiştirilemez' using errcode = '22023';
      end if;
    elsif v_anahtar <> all (v_tum) then
      raise exception 'katalog_urun_guncelle: bilinmeyen alan: %', v_anahtar using errcode = '22023';
    elsif v_anahtar <> all (v_yazilabilir) then
      raise exception 'katalog_urun_guncelle: bu ürün için alan yazılamaz (kaynak %): %', coalesce(v_eski.kaynak, 'NULL'), v_anahtar using errcode = '42501';
    end if;
  end loop;

  -- 4) teknik: anahtar bazında birleştir (açık null siler). Diğer jsonb kolonlar bütün değişir.
  v_alanlar := p_alanlar;
  if v_alanlar ? 'teknik' then
    if jsonb_typeof(v_alanlar -> 'teknik') is distinct from 'object' then
      raise exception 'katalog_urun_guncelle: teknik bir nesne olmalı' using errcode = '22023';
    end if;
    v_teknik := (coalesce(v_eski.teknik, '{}'::jsonb)
                   - array(select e.key from jsonb_each(v_alanlar -> 'teknik') e where jsonb_typeof(e.value) = 'null'))
                 || coalesce((select jsonb_object_agg(e.key, e.value) from jsonb_each(v_alanlar -> 'teknik') e where jsonb_typeof(e.value) <> 'null'), '{}'::jsonb);
    v_alanlar := jsonb_set(v_alanlar, '{teknik}', v_teknik);
  end if;

  -- 5) Tek yol: katalog_yukle(...,'panel'). sku anahtarı satırdan gelir; gönderilmeyen alan değişmez.
  v_alanlar := v_alanlar || jsonb_build_object('sku', v_eski.sku);
  v_rapor := public.katalog_yukle(p_tenant_id, 'katalog_model', jsonb_build_array(v_alanlar), 'panel', false);
  v_islem := v_rapor -> 'satirlar' -> 0 ->> 'islem';

  select m.updated_at into v_upd from public.katalog_model m where m.tenant_id = p_tenant_id and m.id = p_id;
  return jsonb_build_object('id', p_id, 'sku', v_eski.sku, 'updated_at', v_upd::text, 'islem', coalesce(v_islem, 'degismez'));
end
$$;

revoke all on function public.katalog_urun_ekle(uuid, jsonb) from public, anon, service_role;
revoke all on function public.katalog_urun_guncelle(uuid, uuid, jsonb, text) from public, anon, service_role;
grant execute on function public.katalog_urun_ekle(uuid, jsonb) to authenticated;
grant execute on function public.katalog_urun_guncelle(uuid, uuid, jsonb, text) to authenticated;

comment on function public.katalog_urun_guncelle(uuid, uuid, jsonb, text) is
  'ALT-435 M2: panel ürün güncelleme. Gönderilmeyen alan değişmez; teknik anahtar bazında birleşir (açık null siler); ekstra, hiz_profili, hiz_profili_kaynak, isi_egrisi, isi_egrisi_kaynak BÜTÜN değişir: bu alanlar ya hiç gönderilmez ya da okunan tam değerle gönderilir, eksik gövde eski elemanları sessizce siler. İyimser kilit: p_beklenen_guncelleme = okunan updated_at ham metni (VH409).';
comment on function public.katalog_urun_ekle(uuid, jsonb) is
  'ALT-435 M2: panel ürün ekleme. kaynak sabit panel; sku zorunlu, var olan sku 23505; kaynak/tenant_id/id/created_at/updated_at gönderilemez.';
