-- URN-409 · KATALOG: panelden ve içe aktarmadan yeni seri (katalog_aile) açan işlev + panel model listesi sırası prototipe eşit
--
-- KAYNAK/CETVEL: docs/standards/migration-safety-standard.md, product-schema-standard.md, csv-import-export-standard.md; plan docs/plans/admin-panel-ortak-altyapi-2026-12-24.md;
--   görünüş ve davranış prototip: panel-urun (Yeni seri: seri adı + tür + marka) ve panel-urunler (sıra: ad).
-- ÖNCEKİ ÇALIŞMA: 20261224234000_katalog_urun_yaz_m2.sql (katalog_urun_ekle/guncelle, aynı kapı ve hata dili), 20261225120000_panel_liste_rpc_genisleme.sql (sıra m.ad_tr).
--
-- ════════════════════════════════════════════════════════════════════════
-- 1) katalog_seri_ekle(p_tenant_id, p_marka_id, p_kategori_id, p_ad_tr, p_ad_en, p_ust_aile_id, p_seri_kodu) → jsonb
-- ════════════════════════════════════════════════════════════════════════
-- NİÇİN: yeni model eklemek için önce seri (katalog_aile) gerekir. katalog_aile'nin panel yazıcı kümesi (katalog_tablo_kurali) yalnız `sira, durum`dur: yeni satırı
-- katalog_yukle(...,'panel') açamaz. Seri açılışı bu yüzden tek, dar, kapalı bir işlevdir; başka alan panelden yazılamaz.
--   · Kapı: İLK ifade katalog_yetki_coz(p_tenant_id, 'panel') (oturumlu yönetici + app_metadata.tenant_id eşit + user_profiles doğrulaması). jwt_tenant_id kullanılmaz.
--   · Yazılan alanlar KAPALI: tenant_id, marka_id, kategori_id, ust_aile_id, kod, seri_kodu, ad_tr, ad_en, slug_tr; durum SABİT 'taslak', kaynak SABİT 'panel', sira 0.
--     slug_en İSTEMCİDEN GELMEZ: ad_en verilmişse ondan üretilir (yayına alınabilsin: yayında ad_en + slug_en CHECK'i); açıklama, görsel, seri_kaydi, olcu_cizimi gelmez (ayrı yoldan).
--     Taslak doğar; yayına alma mevcut yoldan (durum) yapılır.
--   · kod ve slug_tr: ad_tr'den üretilir (Türkçe harfler ASCII'ye, harf/rakam dışı '-'); ikisi de kiracıda tekil olmalı.
--   · Aynı adlı seri İKİNCİ KEZ açılmaz: (kiracı, marka, ad) YALNIZ büyük/küçük harf, Türkçe harf ve boşluk farkı yok sayılarak eşitse yazım yapılmaz, mevcut satır
--     islem:'var' ile döner (içe aktarma yeniden koşsa çift seri doğmaz). Noktalama ve rakam ayırıcı KORUNUR ("CA 1-50" ≠ "CA 150", "Lineo" ≠ "Lineo+").
--     Prototipten sapma (bilinçli): prototip çakışmada -2, -3 ekleyip yeni seri açar; burada çift seri açılmaz, dönüşte kategori_id ve durum vardır, çağıran farkı görür.
--     Mevcut seri arşivdeyse 23505 (arşivli seriye sessiz bağlanmaz). Başka bir seri aynı kod/adresi taşıyorsa 23505 (çağıran adı ayırt eder).
--   · Paket sahipliği: kaynak='panel' seriyi paket yazamaz (katalog_aile_panel_sahiplik_tg, 42501; modeldeki M1 savunmasının karşılığı). Paket aynı kodla gelirse parti
--     açık hatayla düşer, seri sessizce paket malı olmaz. BİLİNEN SINIR: paket farklı kod + aynı slug_tr ile gelirse tekillik hatası partiyi düşürür (açık hata, sessiz değil).
--   · İşlem günlüğü: katalog_aile üzerindeki denetim tetiği (denetim_izi_katalog_aile) her INSERT'ü admin_audit_log'a yazar (actor = auth.uid(), cagiran_kaynak = 'panel');
--     işlev bu yüzden `katalog.cagiran` etiketini 'panel' yapıp işlem sonunda sıfırlar (katalog_yukle ile aynı kalıp). Yazım etiketsiz yapılamaz (katalog_dogrulama_tetik, 42501).
--   · Kiracı kilidi: aynı advisory anahtar ('katalog:'||tenant) kontrol ve yazımı serileştirir; ikinci eşzamanlı çağrı birincinin satırını görür.
--   · Marka, kategori ve (verilmişse) üst aile aynı kiracıda olmalı (P0002); bileşik FK'ler ikinci savunmadır.
-- Hata sözleşmesi (SQLSTATE; katalog_urun_ekle ile aynı dil): 22004 boş/eksik, 22023 geçersiz değer, 23505 kod/adres başka seride, 42501 yetki, P0002 marka/kategori/üst aile yok,
--   23514 doğrulama tetiği (katalog_aile).
-- Dönüş: { id, kod, ad_tr, kategori_id, durum, updated_at (ham metin), islem: 'ekle' | 'var' }. Yaprak olmayan kategori doğrulama tetiğinden 23514 döner (ekran kendi metnine çevirir).
--
-- ════════════════════════════════════════════════════════════════════════
-- 2) katalog_panel_model_liste: sıra prototipe eşitlendi (imza DEĞİŞMEDİ, yalnız sıra bloğu)
-- ════════════════════════════════════════════════════════════════════════
-- PROTOTİP OKUMASI (C:/tmp/ops653/site/stok/templates/_kart/urunler-mantik.js, mAd + localeCompare(…, tr)): model listesinin sırası HAM ada göredir (marka öneki yok);
-- dile göre ad (TR: ad_tr, EN: ad_en, ikisi de boşsa SKU), karşılaştırma dile göre (TR: tr-TR, EN: en-GB; prototip `yer`), seri sıralamasında seri adı (Türkçe). URN-416 notundaki "markalı ada göre sıra"
-- prototipte YOKTUR; prototip geçerlidir (OPS kararı): ham ad kalır, markalı sıra eklenmez.
-- Bugünkü RPC: `order by m.ad_tr` (veritabanı karşılaştırması en_US: ç, ğ, ı, ö, ş, ü ve noktalama farklı yerleşir; boş ad SKU'ya düşmez). Burada:
--   'ad'    → coalesce(nullif(btrim(ad_tr),''), sku) Türkçe ICU (tr-TR-x-icu), eşitlikte sku
--   'ad_en' → coalesce(ad_en, ad_tr, sku) İngilizce ICU (en-GB-x-icu; YENİ değer, istemci EN arayüzde kullanır)
--   'seri'  → aile_ad_tr Türkçe ICU, eşitlikte model adı, sku (YENİ değer; prototipte Seri sütunu sıralanır)
--   diğer değerler ve imza, ACL, satır alanları AYNEN.
-- Etki: yalnız sıra. Liste 1306 satır; sıralama bellekte, indeks kaybı yok (ad üstünde indeks yoktu).
--
-- ════════════════════════════════════════════════════════════════════════
-- 3) Teslim günü: katalog_model.teslim_gun (integer, NULL = belirtilmemiş, 0-365) + panel Y kümesi (OPS eki, aynı PR)
-- ════════════════════════════════════════════════════════════════════════
-- Prototipte teslim günü ürün (model) başınadır (Satış ve stok › Teslim, gün); içe aktarma sütunu `teslim_gun`. Tedarikçi satırı tablosu gerekmez. Katalog tablolarında yeri ve
-- yazma yolu yoktu. Yazma: katalog_urun_ekle / katalog_urun_guncelle kapalı alan listesini katalog_tablo_kurali Y kümesinden okur; kümeye `teslim_gun` eklenince ikisi de yazar
-- (işlev gövdesi değişmez). Liste RPC'sine satır alanı `teslim_gun` eklenir. Okuma: kolon düzeyinde yalnız authenticated; anon'a AÇILMAZ.
--
-- TİP DOSYASI: src/types/database.types.ts (URUN alanı) katalog_seri_ekle imzasını ve katalog_model.teslim_gun kolonunu ekler; migration inmeden canlıdan üretilemez. Sıra: sahibine haber → merge →
--   uygulama yeşil → `pnpm supabase:gen` PR'ı aynı gün. ŞEMA TABANI: birleşmeden sonra sema-tabani-uret.yml ile aynı gün (INV-TABAN-TAZE-1).
-- KURAL 13: merge = prod'a otomatik uygulama; yalnız Recep onayıyla birleşir.
-- GERİ ALMA: scripts/db/geri-alma/20261229120500_katalog_seri_ekle_liste_sira.geri-al.sql (katalog_seri_ekle düşer; liste gövdesi 20261225120000'daki hâline döner).
--   Veri yazan çağrı geri alınırken açılmış taslak serilere dokunulmaz (kaynak='panel' satırları elle ve bilerek silinir; silme engeli tetiği devrede).

set lock_timeout = '5s';
set statement_timeout = '60s';

-- Tek işlem (squawk prefer-robust-stmts): yarım kalırsa hiçbir şey uygulanmaz, yeniden koşulabilir.
begin;

create or replace function public.katalog_seri_ekle(
  p_tenant_id uuid,
  p_marka_id uuid,
  p_kategori_id uuid,
  p_ad_tr text,
  p_ad_en text default null,
  p_ust_aile_id uuid default null,
  p_seri_kodu text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ad text;
  v_ad_en text;
  v_seri_kodu text;
  v_nrm text;
  v_kod text;
  v_slug_en text;
  v_mevcut record;
  v_id uuid;
  v_upd timestamptz;
begin
  -- 1) Yetki ve kiracı kapısı HER ŞEYDEN ÖNCE (fail-closed).
  perform public.katalog_yetki_coz(p_tenant_id, 'panel');

  if p_marka_id is null or p_kategori_id is null then
    raise exception 'katalog_seri_ekle: marka ve tür (kategori) zorunlu' using errcode = '22004';
  end if;
  v_ad := btrim(regexp_replace(coalesce(p_ad_tr, ''), '\s+', ' ', 'g'));
  if v_ad = '' then
    raise exception 'katalog_seri_ekle: seri adı zorunlu' using errcode = '22004';
  end if;
  v_ad_en := nullif(btrim(regexp_replace(coalesce(p_ad_en, ''), '\s+', ' ', 'g')), '');
  v_seri_kodu := nullif(btrim(coalesce(p_seri_kodu, '')), '');
  if length(v_ad) > 200 or length(coalesce(v_ad_en, '')) > 200 or length(coalesce(v_seri_kodu, '')) > 64 then
    raise exception 'katalog_seri_ekle: ad en çok 200, seri kodu en çok 64 karakter' using errcode = '22023';
  end if;
  if public.katalog_arama_norm(v_ad) = '' then
    raise exception 'katalog_seri_ekle: seri adı harf ya da rakam içermeli' using errcode = '22023';
  end if;
  -- Aynı ad karşılaştırması: büyük/küçük harf ve Türkçe harf farkı yok sayılır, noktalama ve rakam ayırıcı KORUNUR (katalog_arama_norm bunları atar, burada kullanılmaz).
  v_nrm := lower(translate(v_ad, 'İıŞşĞğÜüÖöÇçÂâÎîÛû', 'iissgguuooccaaiiuu'));
  -- kod ve slug_tr: tabloda ^[a-z0-9]+(-[a-z0-9]+)*$ kısıtı var. Aksanlı harfler ayrıştırılıp işaret atılır (Café → cafe; istemci slugUret ile aynı sonuç), geri kalan [^a-z0-9] → '-'.
  -- Adda harf/rakam olduğu yukarıda doğrulandı; yine de üretim boş kalırsa (yalnız ASCII dışı harf) 22023.
  v_kod := trim(both '-' from regexp_replace(regexp_replace(normalize(v_nrm, nfkd), '[\u0300-\u036f]', '', 'g'), '[^a-z0-9]+', '-', 'g'));
  if v_kod = '' then
    raise exception 'katalog_seri_ekle: seri adından adres üretilemedi (ASCII harf/rakam yok)' using errcode = '22023';
  end if;
  if v_ad_en is not null then
    v_slug_en := trim(both '-' from regexp_replace(regexp_replace(normalize(lower(translate(v_ad_en, 'İıŞşĞğÜüÖöÇçÂâÎîÛû', 'iissgguuooccaaiiuu')), nfkd), '[\u0300-\u036f]', '', 'g'), '[^a-z0-9]+', '-', 'g'));
    if v_slug_en = '' then v_slug_en := null; end if;
  end if;

  -- 2) Kiracı kilidi (katalog_dogrulama_tetik ile AYNI anahtar; aynı işlemde yeniden alınabilir: yeni kilit sırası yok).
  perform pg_advisory_xact_lock(hashtextextended('katalog:' || p_tenant_id::text, 0));

  -- 3) Bağlar aynı kiracıda mı (açık hata; bileşik FK ikinci savunma).
  if not exists (select 1 from public.katalog_marka k where k.tenant_id = p_tenant_id and k.id = p_marka_id) then
    raise exception 'katalog_seri_ekle: marka yok' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.katalog_kategori c where c.tenant_id = p_tenant_id and c.id = p_kategori_id) then
    raise exception 'katalog_seri_ekle: tür (kategori) yok' using errcode = 'P0002';
  end if;
  if p_ust_aile_id is not null
     and not exists (select 1 from public.katalog_ust_aile u where u.tenant_id = p_tenant_id and u.marka_id = p_marka_id and u.id = p_ust_aile_id) then
    raise exception 'katalog_seri_ekle: üst aile yok (bu markaya ait değil)' using errcode = 'P0002';
  end if;

  -- 4) Aynı adlı seri (aynı marka, normalleşmiş ad) İKİNCİ KEZ açılmaz: mevcut satır döner, yazım yapılmaz.
  select a.id, a.kod, a.ad_tr, a.kategori_id, a.durum, a.updated_at into v_mevcut
    from public.katalog_aile a
   where a.tenant_id = p_tenant_id and a.marka_id = p_marka_id
     and lower(translate(btrim(regexp_replace(a.ad_tr, '\s+', ' ', 'g')), 'İıŞşĞğÜüÖöÇçÂâÎîÛû', 'iissgguuooccaaiiuu')) = v_nrm
   order by a.created_at, a.id
   limit 1;
  if found then
    if v_mevcut.durum = 'arsiv' then
      raise exception 'katalog_seri_ekle: aynı adlı seri arşivde (kod %); arşivden çıkarılmadan yeniden açılmaz', v_mevcut.kod using errcode = '23505';
    end if;
    return jsonb_build_object('id', v_mevcut.id, 'kod', v_mevcut.kod, 'ad_tr', v_mevcut.ad_tr, 'kategori_id', v_mevcut.kategori_id,
                              'durum', v_mevcut.durum, 'updated_at', v_mevcut.updated_at::text, 'islem', 'var');
  end if;

  -- 5) Başka bir seri bu kod ya da adresi taşıyorsa açık hata (ad farklı, kod aynı: ör. başka markada aynı ad). kod ve slug_tr ayrı ayrı tekildir; ikisi de aranır.
  if exists (select 1 from public.katalog_aile a where a.tenant_id = p_tenant_id and (a.kod = v_kod or a.slug_tr = v_kod)) then
    raise exception 'katalog_seri_ekle: bu ad başka bir serinin kodu/adresiyle çakışıyor: %', v_kod using errcode = '23505';
  end if;
  if v_slug_en is not null and exists (select 1 from public.katalog_aile a where a.tenant_id = p_tenant_id and a.slug_en = v_slug_en) then
    raise exception 'katalog_seri_ekle: İngilizce adres başka bir seride var: %', v_slug_en using errcode = '23505';
  end if;

  -- 6) Yazım: etiket katalog_dogrulama_tetik'in kapısıdır (etiketsiz yazım 42501); denetim tetiği satırı admin_audit_log'a işler.
  perform set_config('katalog.cagiran', 'panel', true);
  insert into public.katalog_aile (tenant_id, marka_id, kategori_id, ust_aile_id, kod, seri_kodu, ad_tr, ad_en, slug_tr, slug_en, sira, durum, kaynak)
  values (p_tenant_id, p_marka_id, p_kategori_id, p_ust_aile_id, v_kod, v_seri_kodu, v_ad, v_ad_en, v_kod, v_slug_en, 0, 'taslak', 'panel')
  returning id, updated_at into v_id, v_upd;
  perform set_config('katalog.cagiran', '', true);

  return jsonb_build_object('id', v_id, 'kod', v_kod, 'ad_tr', v_ad, 'kategori_id', p_kategori_id, 'durum', 'taslak', 'updated_at', v_upd::text, 'islem', 'ekle');
end
$$;

revoke all on function public.katalog_seri_ekle(uuid, uuid, uuid, text, text, uuid, text) from public, anon, service_role;
grant execute on function public.katalog_seri_ekle(uuid, uuid, uuid, text, text, uuid, text) to authenticated;

comment on function public.katalog_seri_ekle(uuid, uuid, uuid, text, text, uuid, text) is
  'URN-409: panel/içe aktarma yeni seri (katalog_aile) açar. Kapalı alan listesi; durum sabit taslak, kaynak sabit panel; aynı marka+ad ikinci kez açılmaz (islem=var). İşlem günlüğü: katalog_aile denetim tetiği (admin_audit_log).';

-- ─── 1b) Panel kaynaklı seriyi paket yazamaz (katalog_model M1 savunmasının karşılığı) ──────
-- Paket yazıcısı (katalog_betigi, unopim_paketi) kaynak=panel bir seriyi GÜNCELLEYEMEZ; açık hata, sessiz devralma yok. Panel güncellemesi (etiket panel) ve silme engeli etkilenmez.
create or replace function public.katalog_aile_panel_sahiplik()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.kaynak = 'panel' and coalesce(nullif(current_setting('katalog.cagiran', true), ''), '') in ('katalog_betigi', 'unopim_paketi') then
    raise exception 'katalog: panel kaynaklı seriyi paket yazamaz (kod %)', old.kod using errcode = '42501';
  end if;
  return new;
end
$$;

revoke all on function public.katalog_aile_panel_sahiplik() from public, anon, authenticated, service_role;

drop trigger if exists katalog_aile_panel_sahiplik_tg on public.katalog_aile;
create trigger katalog_aile_panel_sahiplik_tg before update on public.katalog_aile
  for each row execute function public.katalog_aile_panel_sahiplik();

-- ─── 1c) Teslim günü: katalog_model.teslim_gun (prototip: ürün başına "Teslim (gün)") ──────────
-- PROTOTİP OKUMASI: templates/_kart/urun-mantik.js `satis.teslim` (Panel · Ürün › Satış ve stok, etiket "Teslim", birim "gün", sayısal), içe aktarma
-- (urunler-mantik.js) `teslim_gun: sa.teslim` sütunu, kalem.js/teklif-mantik.js stok satırında "tedarik günü". Değer ÜRÜN (model) başınadır; tedarikçi satırına bağlı DEĞİL.
-- Yazım yolu: katalog_tablo_kurali Y (panel) kümesine eklenir: katalog_urun_ekle ve katalog_urun_guncelle kapalı alan listesini bu kuraldan okuduğu için ikisi de yazar;
-- UnoPIM kaynaklı modelde de yazılır (ticari alan, kdv_orani gibi). Paket (P) kümesine EKLENMEZ: paket bu değeri ezemez.
-- Boş = belirtilmemiş (NULL); 0 = stoktan hemen. Sınır 0-365 gün. Okuma: yalnız authenticated (anon vitrin kolon listesine eklenmez; vitrin görünürlüğü ayrı karar).
alter table public.katalog_model add column if not exists teslim_gun integer;
comment on column public.katalog_model.teslim_gun is 'Teslim süresi (gün); NULL = belirtilmemiş, 0 = stoktan hemen. Panel (Y kümesi) yazar; paket yazamaz. URN-409.';

do $c$
begin
  if not exists (select 1 from pg_constraint where conname = 'katalog_model_teslim_gun_ck' and conrelid = 'public.katalog_model'::regclass) then
    -- NOT VALID + ayrı VALIDATE (squawk INV-MIGRATION-3). Aynı işlemde kilit kazancı yoktur; tablo 1306 satır, kolon yeni ve hepsi NULL.
    alter table public.katalog_model add constraint katalog_model_teslim_gun_ck check (teslim_gun is null or (teslim_gun >= 0 and teslim_gun <= 365)) not valid;
  end if;
end
$c$;
alter table public.katalog_model validate constraint katalog_model_teslim_gun_ck;

grant select (teslim_gun) on table public.katalog_model to authenticated;

do $mig$
declare
  v_oid oid := to_regprocedure('public.katalog_tablo_kurali(text)');
  v_def text;
  v_eski text := '''teklif_modu,kdv_orani,durum''';
  v_yeni text := '''teklif_modu,kdv_orani,teslim_gun,durum''';
  v_say int;
begin
  if v_oid is null then
    raise exception 'URN-409: katalog_tablo_kurali yok';
  end if;
  v_def := pg_get_functiondef(v_oid);
  if position(v_yeni in v_def) = 0 then
    v_say := (length(v_def) - length(replace(v_def, v_eski, ''))) / length(v_eski);
    if v_say <> 1 then
      raise exception 'URN-409: katalog_model Y listesi dizesi % kez bulundu, 1 bekleniyordu; değişiklik yapılmadı', v_say;
    end if;
    execute replace(v_def, v_eski, v_yeni);
  end if;
end
$mig$;
revoke all on function public.katalog_tablo_kurali(text) from public, anon, authenticated, service_role;

do $guard$
declare
  v_model jsonb := public.katalog_tablo_kurali('katalog_model');
begin
  if not (v_model -> 'y' ? 'teslim_gun') or v_model -> 'p' ? 'teslim_gun' then
    raise exception 'URN-409 guard: teslim_gun yalnız Y kümesinde olmalı (%)', v_model;
  end if;
  if has_column_privilege('anon', 'public.katalog_model', 'teslim_gun', 'select') or has_column_privilege('anon', 'public.katalog_model', 'teslim_gun', 'insert,update') then
    raise exception 'URN-409 guard: teslim_gun anon için açık';
  end if;
end
$guard$;

-- ─── 2) Panel model listesi: sıra prototipe eşit (imza ve ACL değişmez) ──────────────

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
  v_ikinci text;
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

  -- URN-409: sıra prototipteki gibi. Prototip (templates/_kart/urunler-mantik.js, mAd + localeCompare tr): ham ad (marka öneki YOK), dile göre ad_tr/ad_en,
  -- boş ad SKU'ya düşer, karşılaştırma dile göre ICU (TR: tr-TR, EN: en-GB; ç/ğ/ı/ö/ş/ü doğru yerde). Eşitlikte ikinci anahtar SKU; seri sırasında ad.
  v_sutun := case coalesce(p_sirala, 'ad')
    when 'ad' then $s$coalesce(nullif(btrim(m.ad_tr), ''), m.sku) collate "tr-TR-x-icu"$s$
    when 'ad_en' then $s$coalesce(nullif(btrim(m.ad_en), ''), nullif(btrim(m.ad_tr), ''), m.sku) collate "en-GB-x-icu"$s$
    when 'seri' then $s$m.aile_ad_tr collate "tr-TR-x-icu"$s$
    when 'sku' then 'm.sku'
    when 'model_kodu' then 'm.model_kodu'
    when 'durum' then 'm.durum'
    when 'guncelleme' then 'm.updated_at'
    when 'stok' then 'm.stok_adedi'
    else null
  end;
  v_ikinci := case coalesce(p_sirala, 'ad')
    when 'seri' then $s$coalesce(nullif(btrim(m.ad_tr), ''), m.sku) collate "tr-TR-x-icu", m.sku$s$
    when 'ad' then 'm.sku'
    when 'ad_en' then 'm.sku'
    else 'm.sku'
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
      select m.id, m.sku, m.model_kodu, m.ad_tr, m.ad_en, m.aile_id, m.durum, m.teklif_modu, m.kdv_orani, m.kaynak, m.updated_at, m.teslim_gun,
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
      select m.*, row_number() over (order by %s %s nulls last, %s, m.id) as rn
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
          'dusuk_stok_esigi', sp.dusuk_stok_esigi,
          'teslim_gun', sp.teslim_gun
        ) order by sp.rn)
        from sayfa sp
      ), '[]'::jsonb)
    )
  $q$, v_sutun, v_yon, v_ikinci)
  into v_sonuc
  using p_tenant, v_terimler, p_durum, p_kaynak, p_aile_id, p_fotosuz, p_teklif_modu, p_boyut, v_ofset, p_sayfa,
        p_grup, p_tur, p_marka, p_stok;

  return v_sonuc;
end
$fn$;

-- ACL aynen (CREATE OR REPLACE yetkileri korur; bildirim bilinçli tekrar). anon ve PUBLIC YOK.
revoke all on function public.katalog_panel_model_liste(uuid, text, text, text, uuid, boolean, boolean, text, text, integer, integer, uuid, uuid, uuid, text) from public, anon;
grant execute on function public.katalog_panel_model_liste(uuid, text, text, text, uuid, boolean, boolean, text, text, integer, integer, uuid, uuid, uuid, text) to authenticated, service_role;

commit;
