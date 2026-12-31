-- STS-169 parça B (VERİ): elle teklif taslağını CARİ, YETKİLİ, PROJE, YER, TÜR ve GEÇERLİLİK'e bağlar; "+ yeni cari" için cari + yetkili tek işlemde yazan işlev ekler.
--
-- ⚠ MIGRATION İÇERİR: birleşince supabase-migrate.yml canlıya OTOMATİK uygular (kural 13); yalnız Recep onayıyla birleştirilir. security-reviewer okuması zorunlu.
-- KAYNAK/CETVEL: docs/standards/quote-standard.md, document-numbering, migration-safety-standard.md (INV-MIGRATION-3), rls-yetki-karari-standard.md, db-grant-hygiene-standard.md, denetim-izi-standard.md.
--   Tabanı: 20261231100000_teklif_okuma_sorumlu.sql (quote_manual_taslak_olustur'un son tanımı: açanı sorumlu yazar); bu migration O gövdenin ÜSTÜNE biner.
--
-- NE DEĞİŞİR (tek cümle): elle teklif işlevi artık p_baslik'te cari_id verilirse cariyi/yetkiliyi/projeyi/yeri/türü/geçerliliği/sorumluyu sunucuda doğrulayıp teklife bağlar; eski (contact_* ile) çağrı AYNEN çalışır; cari + yetkili tek işlemde açan yeni bir işlev eklenir.
--
-- 1) VENTHUB_QUOTES: dört YENİ, NULL olabilen kolon (mevcut satırlara dokunulmaz; vitrin teklifinde cari yoktur):
--      cari_id     uuid  -> cari(tenant_id, id)         bileşik FK (kiracı satırda ZORLANIR); silme RESTRICT (cari silinmez, pasiflenir)
--      yetkili_id  uuid  -> cari_yetkili(tenant_id, id) bileşik FK; yetkili silinirse yalnız yetkili_id NULL olur (ON DELETE SET NULL (yetkili_id), PG 15+; kiracı kolonu NULL'lanmaz)
--      yer_id      uuid  -> yer(tenant_id, id)           bileşik FK; silme RESTRICT (yer zaten bağlıyken silinmez)
--      teklif_turu text  varsayılan 'satis'; CHECK satis | servis | bakim | kesif (NOT VALID + aynı işlemde VALIDATE: kolon sabit varsayılanla eklenir, satırlar yeniden yazılmaz, eski satırlar 'satis' okunur, ihlal yok)
--    Geçerlilik = mevcut valid_until, proje = mevcut sales_project_id (o kolonda FK YOKTUR: proje varlığı işlevde kiracıyla doğrulanır), para = currency, sorumlu = venthub_quote_assignments (hepsi mevcut kolon/tablo).
--    Yeni kolonlara istemci grant'ı EKLENMEZ: tablo düzeyi SELECT dışında yazma yolu yoktur; yalnız aşağıdaki DEFINER işlevler yazar.
--    Yetkilinin O cariye ait olması ve yerin O projeye ait olması (proje_yer) FK ile değil İŞLEVDE doğrulanır (üçlü bileşik FK, cari_yetkili'ye ek tekil indeks ister; güncelleme yolu zaten kapalı).
--
-- 2) quote_manual_taslak_olustur(p_baslik jsonb, p_kalemler jsonb) → uuid  (imza, yetkiler, DEFINER, search_path boş: AYNI)
--    İKİ DAL, p_baslik'te cari_id varlığı (null olmayan) belirler:
--    A) cari_id YOK  → ESKİ YOL, davranış 20261231100000 ile BİREBİR: contact_name/contact_email/contact_phone zorunlu, currency 3 büyük harf (varsayılan TRY), geçerlilik NULL, sorumlu = açan.
--    B) cari_id VAR  → YENİ YOL. p_baslik alanları:
--         cari_id (uuid, ZORUNLU)           aynı kiracıda var ve pasif DEĞİL; başka kiracının ya da olmayan cari AYNI hatayı verir (sızıntı yok)
--         yetkili_id (uuid, opsiyonel)      o cariye ait olmalı; verilmezse carinin BİRİNCİL yetkilisi (varsa) kullanılır ve o kaydedilir
--         proje_id (uuid, opsiyonel)        aynı kiracıda proje (sales_project_id'ye yazılır)
--         yer_id (uuid, opsiyonel)          aynı kiracıda yer; proje_id de verilmişse o projenin yeri (proje_yer) olmalı
--         teklif_turu (text, opsiyonel)     satis | servis | bakim | kesif; varsayılan satis
--         gecerlilik_gun (tamsayı 1..365)   varsayılan 30; valid_until = now() + gün
--         currency (TRY | USD | EUR)        varsayılan = carinin para birimi
--         sorumlu_id (uuid, opsiyonel)      OPS-1005 kuralı: yönetici (CANLI profil admin/super_admin) başkasını seçebilir; yönetici olmayan yalnız kendini (42501); verilmezse açan.
--                                           Seçilen kişi aynı kiracının personeli olmalı (22023). Her durumda assignments satırı yazılır (atayan = açan).
--       contact_name / contact_email / contact_phone İSTEMCİDEN ALINMAZ (gelirse YOK SAYILIR); sunucuda doldurulur:
--         contact_name  = yetkilinin adı (boşsa carinin unvanı)
--         contact_email = yetkilinin e-postası; yoksa carinin fatura_eposta'sı (biçimi geçerliyse); ikisi de yoksa NULL (YER TUTUCU YOK)
--         contact_phone = yetkilinin telefonu; yoksa SABİT 'Belirtilmedi'
--       NULL GEREKÇESİ (STS-171 ölçümü): venthub_quotes.contact_email NOT NULL'dan çıkarılır (aşağıda 1b). Okuyucular ölçüldü: Edge quote-notification-webhook boş adrese 422 verir (yalnız talep olayını işler, manual'ı zaten atlar);
--       teklif_kabul_kod_ver boş/NULL adreste 'adres_yok' döner ve gönderim sayacına dokunmadan çıkar (sayaç güncellemesinden ÖNCE); admin_publish_quote contact_email'e BAKMAZ (yayım e-postasız çalışır, dönüş sözleşmesi büyümez:
--       ekran e-postanın gitmediğini contact_email IS NULL'dan anlar); yönetim ekranı '||' ile boş değeri tire gösterir; hiçbir CHECK/tetik kolona bakmaz. Yer tutucu adres kullanılmadığı için sabit/TS kaynağı yoktur.
--       Veri bütünlüğü: NOT NULL yerine CHECK (contact_email is not null or source = 'manual') NOT VALID + VALIDATE: talep kaynaklı (pdp/cart/project) satırlar e-postasız yazılamaz (müşteri INSERT grant'ı korunur), yalnız elle açılan teklif e-postasız olabilir.
--       B dalında yeni bir yetki kapısı vardır: erp_yetki_k('cari','gor') (cari modülü okuma). Sebep: işlev DEFINER'dır ve cari unvanı/yetkili e-posta-telefonunu teklife kopyalar.
--       Kapının DURDURDUKLARI: cari paketi (tenant_modules 'cari') olmayan kiracı; sistem rolünde 'cari' modülü olmayan rol; teklif alanında yalnız 'e' (ekle) işaretli, 'g' (gör) olmayan firma rolü.
--       Kapının DURDURMADIĞI: teklif alanında gör işaretli firma rolü; teklif alanı hem satis hem cari modülüne eşlidir (erp_alan_modul_mu), cari okuma yetkisi alandan gelir.
--    Kalem kuralları, toplam sınırı, ürün doğrulaması, line_total NULL, denetim satırının biçimi AYNEN korunur. Denetime yalnız 'cari_baglandi' (bool), 'teklif_turu' eklenir; ad/e-posta/telefon/tutar/uuid yazılmaz (KVKK).
--    KALEM LİSTE FİYATI: venthub_quote_items'ta liste fiyatı için KOLON YOKTUR (unit_price tek fiyat); istemcinin unit_price'ı kullanıcının elle yazdığı fiyattır. Bu migration liste fiyatı YAZMAZ (ayrı kolon kararı).
--
-- 3) cari_yetkili_ile_olustur(p_cari jsonb, p_yetkili jsonb) → jsonb {cari_id, kod, yetkili_id}: "+ yeni cari". Cari ve (isteğe bağlı) birincil yetkili TEK işlemde yazılır, yarım kayıt kalmaz.
--    Kapı: erp_yetki_k('cari','ekle') (cari_ekle politikasının AYNI kapısı; 'cari' bir ALAN adı olmadığı için erp_yetki_alan_k('cari',..) her zaman false döner, modül düzeyi kullanıldı), kiracı canlı profilden.
--    Kod C-0001 biçiminde erp_kod_tetigi ile üretilir (istemci kod veremez); cari_finans tohumu ve denetim tetikleri normal çalışır. Cari alanları: unvan (zorunlu), tur, vergi_dairesi, vergi_no, fatura_eposta, para.
--    Yetkili alanları: ad, unvan, tel, eposta (en az biri); CHECK kısıtlarının aynısı işlevde önceden doğrulanır (22023). anon ve service_role yok.
--    Panelde Cariler için bugün cari YAZAN bir eylem/servis YOKTUR (apps/site ve src taraması): ikinci bir yol açılmadı.
--
-- GERİ ALMA: scripts/db/geri-alma/20261231122000_teklif_cari_baglama.geri-al.sql (işlevi 20261231100000 tanımına döndürür, yeni işlevi düşürür, dört kolonu düşürür).
--   ⚠ Kolon düşürme bu migration ile bağlanmış cari/yetkili/yer/tür BİLGİSİNİ siler (teklif satırları, valid_until ve sales_project_id KALIR). Önce bu kolonları OKUYAN ekran (parça A) geri alınır.
--   ⚠ Geri alma sonrası, cari yolundan açılmış taslaklar KİMLİKSİZ kalır: cari_id düşer, geriye yalnız sunucunun doldurduğu iletişim kopyası kalır.
-- DOĞRULAMA (merge sonrası, salt okuma):
--   select column_name from information_schema.columns where table_schema='public' and table_name='venthub_quotes' and column_name in ('cari_id','yetkili_id','yer_id','teklif_turu');  → 4 satır
--   select to_regprocedure('public.cari_yetkili_ile_olustur(jsonb, jsonb)');  → dolu
set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

-- ─── 1) Kolonlar (idempotent) ────────────────────────────────────────────────
alter table public.venthub_quotes
  add column if not exists cari_id uuid,
  add column if not exists yetkili_id uuid,
  add column if not exists yer_id uuid,
  add column if not exists teklif_turu text default 'satis';

do $d$
begin
  if not exists (select 1 from pg_constraint where conname = 'venthub_quotes_cari_fk' and conrelid = 'public.venthub_quotes'::regclass) then
    alter table public.venthub_quotes
      add constraint venthub_quotes_cari_fk foreign key (tenant_id, cari_id) references public.cari (tenant_id, id) on delete restrict not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'venthub_quotes_yetkili_fk' and conrelid = 'public.venthub_quotes'::regclass) then
    alter table public.venthub_quotes
      add constraint venthub_quotes_yetkili_fk foreign key (tenant_id, yetkili_id) references public.cari_yetkili (tenant_id, id) on delete set null (yetkili_id) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'venthub_quotes_yer_fk' and conrelid = 'public.venthub_quotes'::regclass) then
    alter table public.venthub_quotes
      add constraint venthub_quotes_yer_fk foreign key (tenant_id, yer_id) references public.yer (tenant_id, id) on delete restrict not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'venthub_quotes_teklif_turu_ck' and conrelid = 'public.venthub_quotes'::regclass) then
    alter table public.venthub_quotes
      add constraint venthub_quotes_teklif_turu_ck check (teklif_turu is null or teklif_turu in ('satis', 'servis', 'bakim', 'kesif')) not valid;
  end if;
  -- Yetkili carisiz olamaz (yetkilinin O cariye ait olması işlevde doğrulanır; bu kısıt "yetkili varsa cari de vardır" değişmezini veri düzeyinde tutar).
  if not exists (select 1 from pg_constraint where conname = 'venthub_quotes_yetkili_cari_ck' and conrelid = 'public.venthub_quotes'::regclass) then
    alter table public.venthub_quotes
      add constraint venthub_quotes_yetkili_cari_ck check (yetkili_id is null or cari_id is not null) not valid;
  end if;
end
$d$;

-- 1b) contact_email NULL alabilir (yalnız elle açılan teklifte; ölçüm başlıkta). Talep kaynaklı satırlar CHECK ile e-postalı kalır. DROP NOT NULL meta veri işlemidir (tablo taranmaz).
-- Bilinçli: yer tutucu adres yerine NULL (STS-171); e-postasız yazan tek taraf bu migration'daki işlevdir.
-- squawk-ignore ban-drop-not-null
alter table public.venthub_quotes alter column contact_email drop not null;
do $d2$
begin
  if not exists (select 1 from pg_constraint where conname = 'venthub_quotes_contact_email_ck' and conrelid = 'public.venthub_quotes'::regclass) then
    alter table public.venthub_quotes
      add constraint venthub_quotes_contact_email_ck check (contact_email is not null or source = 'manual') not valid;
  end if;
end
$d2$;
alter table public.venthub_quotes validate constraint venthub_quotes_contact_email_ck;

-- VALIDATE aynı işlemde (squawk: işlem dışı VALIDATE 'Missing transaction' verir); bağlı satır yok, tarama ucuzdur.
alter table public.venthub_quotes validate constraint venthub_quotes_cari_fk;
alter table public.venthub_quotes validate constraint venthub_quotes_yetkili_fk;
alter table public.venthub_quotes validate constraint venthub_quotes_yer_fk;
alter table public.venthub_quotes validate constraint venthub_quotes_teklif_turu_ck;
alter table public.venthub_quotes validate constraint venthub_quotes_yetkili_cari_ck;

-- İNDEKS YOK (bilinçli): işlem içinde CREATE INDEX squawk require-concurrent-index-creation kuralına takılır, CONCURRENTLY ise bu dosyanın tek işlemini böler. FK kolonları
-- bu aşamada yalnız cari/yer SİLME denetiminde (ikisi de silinmez: cari pasiflenir, yer bağlıyken RESTRICT) ve cari bazlı teklif listesinde okunur; cari bazlı liste ekranı gelince ayrı indeks migration'ı açılır (açık risk).

comment on column public.venthub_quotes.cari_id is 'STS-169: teklifin carisi (elle teklifte zorunlu, vitrin teklifinde NULL). Bileşik FK kiracıyı zorlar; yalnız quote_manual_taslak_olustur yazar.';
comment on column public.venthub_quotes.yetkili_id is 'STS-169: carinin yetkilisi (aynı cariye ait olması işlevde doğrulanır). Yetkili silinirse NULL olur.';
comment on column public.venthub_quotes.yer_id is 'STS-169: teklifin yeri (proje verilmişse o projenin yeri olması işlevde doğrulanır).';
comment on column public.venthub_quotes.teklif_turu is 'STS-169: satis | servis | bakim | kesif (varsayılan satis; kolon varsayılanla eklendiği için eski satırlar da satis okunur, satırlara yazma yapılmaz).';

-- ─── 2) quote_manual_taslak_olustur: iki dallı (eski yol aynen + cari yolu) ───
create or replace function public.quote_manual_taslak_olustur(p_baslik jsonb, p_kalemler jsonb)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $f$
declare
  v_kiraci   uuid := public.erp_kiracim();
  v_aktor    uuid := (select auth.uid());
  v_ad       text;
  v_eposta   text;
  v_tel      text;
  v_para     text;
  v_ham      jsonb;
  v_teklif   uuid;
  v_adet     int;
  k          jsonb;
  s          bigint;
  v_pid      uuid;
  v_urun     text;
  v_qty      numeric;
  v_fiyat    numeric;
  v_kdv      numeric;
  v_isk      numeric;
  v_not      text;
  v_toplam   numeric := 0;
  -- cari yolu
  v_yeni     boolean;
  v_cari     uuid;
  v_cunvan   text;
  v_cpara    text;
  v_cposta   text;
  v_cpasif   boolean;
  v_yetkili  uuid;
  v_yad      text;
  v_ytel     text;
  v_yposta   text;
  v_proje    uuid;
  v_yer      uuid;
  v_tur      text := 'satis';
  v_gun      int;
  v_gecerli  timestamptz;
  v_sorumlu  uuid := v_aktor;
  v_yonetici boolean;
begin
  -- Kapı ERP yetki sistemindedir: ALAN düzeyi: 'teklif' alanında 'ekle'. Kiracı canlı profilden; çözülemezse ya da yetki NULL/false ise KAPALI.
  if v_aktor is null or v_kiraci is null or not coalesce(public.erp_yetki_alan_k('teklif', 'ekle'), false) then
    raise exception 'yetkisiz' using errcode = '42501';
  end if;

  if p_baslik is null or jsonb_typeof(p_baslik) <> 'object' then
    raise exception 'quote_manual_taslak_olustur: baslik nesne olmali' using errcode = '22023';
  end if;
  if p_kalemler is null or jsonb_typeof(p_kalemler) <> 'array' then
    raise exception 'quote_manual_taslak_olustur: kalemler dizi olmali' using errcode = '22023';
  end if;

  -- Dal seçimi: cari_id (null olmayan) varlığı. Varsa YENİ yol; yoksa ESKİ yol aynen.
  v_ham := p_baslik -> 'cari_id';
  v_yeni := v_ham is not null and jsonb_typeof(v_ham) <> 'null';

  if v_yeni then
    -- ── B) CARİ YOLU ────────────────────────────────────────────────────────
    -- Ek kapı: cari modülü okuma (işlev cari verisini teklife kopyalar; cari modülü olmayan rol bu yolla cari okuyamasın).
    if not coalesce(public.erp_yetki_k('cari', 'gor'), false) then
      raise exception 'yetkisiz' using errcode = '42501';
    end if;

    if jsonb_typeof(v_ham) <> 'string' or (v_ham #>> '{}') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'quote_manual_taslak_olustur: cari_id uuid olmali' using errcode = '22023';
    end if;
    v_cari := (v_ham #>> '{}')::uuid;

    -- Cari: aynı kiracıda ve pasif değil. Başka kiracının / olmayan cari AYNI hatayı verir.
    select c.unvan, c.para, c.fatura_eposta, c.pasif into v_cunvan, v_cpara, v_cposta, v_cpasif
      from public.cari c where c.id = v_cari and c.tenant_id = v_kiraci;
    if not found then
      raise exception 'quote_manual_taslak_olustur: cari bulunamadi' using errcode = '22023';
    end if;
    if v_cpasif then
      raise exception 'quote_manual_taslak_olustur: cari pasif' using errcode = '22023';
    end if;

    -- Yetkili: verilmişse o cariye ait olmalı; verilmezse carinin birincil yetkilisi (varsa).
    v_ham := p_baslik -> 'yetkili_id';
    if v_ham is not null and jsonb_typeof(v_ham) <> 'null' then
      if jsonb_typeof(v_ham) <> 'string' or (v_ham #>> '{}') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
        raise exception 'quote_manual_taslak_olustur: yetkili_id uuid olmali' using errcode = '22023';
      end if;
      v_yetkili := (v_ham #>> '{}')::uuid;
      select y.ad, y.tel, y.eposta into v_yad, v_ytel, v_yposta
        from public.cari_yetkili y where y.id = v_yetkili and y.tenant_id = v_kiraci and y.cari_id = v_cari;
      if not found then
        raise exception 'quote_manual_taslak_olustur: yetkili bulunamadi' using errcode = '22023';
      end if;
    else
      select y.id, y.ad, y.tel, y.eposta into v_yetkili, v_yad, v_ytel, v_yposta
        from public.cari_yetkili y where y.cari_id = v_cari and y.tenant_id = v_kiraci and y.birincil limit 1;
      if not found then
        v_yetkili := null; v_yad := null; v_ytel := null; v_yposta := null;
      end if;
    end if;

    -- Proje (opsiyonel): aynı kiracıda. sales_project_id'de FK yoktur; doğrulama burada.
    v_ham := p_baslik -> 'proje_id';
    if v_ham is not null and jsonb_typeof(v_ham) <> 'null' then
      if jsonb_typeof(v_ham) <> 'string' or (v_ham #>> '{}') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
        raise exception 'quote_manual_taslak_olustur: proje_id uuid olmali' using errcode = '22023';
      end if;
      v_proje := (v_ham #>> '{}')::uuid;
      if not exists (select 1 from public.proje p where p.id = v_proje and p.tenant_id = v_kiraci) then
        raise exception 'quote_manual_taslak_olustur: proje bulunamadi' using errcode = '22023';
      end if;
    end if;

    -- Yer (opsiyonel): aynı kiracıda; proje de verilmişse o projenin yeri (proje_yer).
    v_ham := p_baslik -> 'yer_id';
    if v_ham is not null and jsonb_typeof(v_ham) <> 'null' then
      if jsonb_typeof(v_ham) <> 'string' or (v_ham #>> '{}') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
        raise exception 'quote_manual_taslak_olustur: yer_id uuid olmali' using errcode = '22023';
      end if;
      v_yer := (v_ham #>> '{}')::uuid;
      if not exists (select 1 from public.yer y where y.id = v_yer and y.tenant_id = v_kiraci) then
        raise exception 'quote_manual_taslak_olustur: yer bulunamadi' using errcode = '22023';
      end if;
      if v_proje is not null and not exists (
        select 1 from public.proje_yer py where py.tenant_id = v_kiraci and py.proje_id = v_proje and py.yer_id = v_yer
      ) then
        raise exception 'quote_manual_taslak_olustur: yer bu projeye ait degil' using errcode = '22023';
      end if;
    end if;

    -- Tür: satis | servis | bakim | kesif (varsayılan satis).
    v_ham := p_baslik -> 'teklif_turu';
    if v_ham is not null and jsonb_typeof(v_ham) <> 'null' then
      if jsonb_typeof(v_ham) <> 'string' or (v_ham #>> '{}') not in ('satis', 'servis', 'bakim', 'kesif') then
        raise exception 'quote_manual_taslak_olustur: teklif_turu satis, servis, bakim ya da kesif olmali' using errcode = '22023';
      end if;
      v_tur := v_ham #>> '{}';
    end if;

    -- Geçerlilik: gün sayısı 1..365 (varsayılan 30); valid_until = şimdi + gün.
    v_gun := 30;
    v_ham := p_baslik -> 'gecerlilik_gun';
    if v_ham is not null and jsonb_typeof(v_ham) <> 'null' then
      if jsonb_typeof(v_ham) <> 'number' or (v_ham #>> '{}')::numeric <> trunc((v_ham #>> '{}')::numeric) or (v_ham #>> '{}')::numeric < 1 or (v_ham #>> '{}')::numeric > 365 then
        raise exception 'quote_manual_taslak_olustur: gecerlilik_gun 1..365 tamsayi olmali' using errcode = '22023';
      end if;
      v_gun := (v_ham #>> '{}')::int;
    end if;
    v_gecerli := now() + make_interval(days => v_gun);

    -- Para birimi: TRY | USD | EUR (varsayılan carinin para birimi).
    v_ham := p_baslik -> 'currency';
    if v_ham is null or jsonb_typeof(v_ham) = 'null' then
      v_para := v_cpara;
    elsif jsonb_typeof(v_ham) <> 'string' or (v_ham #>> '{}') not in ('TRY', 'USD', 'EUR') then
      raise exception 'quote_manual_taslak_olustur: currency TRY, USD ya da EUR olmali' using errcode = '22023';
    else
      v_para := v_ham #>> '{}';
    end if;

    -- Sorumlu (OPS-1005): yönetici başkasını seçebilir; yönetici olmayan yalnız kendini; verilmezse açan.
    v_ham := p_baslik -> 'sorumlu_id';
    if v_ham is not null and jsonb_typeof(v_ham) <> 'null' then
      if jsonb_typeof(v_ham) <> 'string' or (v_ham #>> '{}') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
        raise exception 'quote_manual_taslak_olustur: sorumlu_id uuid olmali' using errcode = '22023';
      end if;
      v_sorumlu := (v_ham #>> '{}')::uuid;
      if v_sorumlu is distinct from v_aktor then
        select exists (
          select 1 from public.user_profiles up where up.id = v_aktor and up.tenant_id = v_kiraci and up.role in ('admin', 'super_admin')
        ) into v_yonetici;
        if not coalesce(v_yonetici, false) then
          raise exception 'yetkisiz: sorumlu yalniz yonetici tarafindan baskasina verilir' using errcode = '42501';
        end if;
        if not exists (
          select 1 from public.user_profiles up
           where up.id = v_sorumlu and up.tenant_id = v_kiraci
             and up.role in ('super_admin', 'admin', 'moderator', 'warehouse', 'sales', 'viewer')
        ) then
          raise exception 'quote_manual_taslak_olustur: sorumlu bu kiracinin personeli degil' using errcode = '22023';
        end if;
      end if;
    end if;

    -- İletişim kopyası SUNUCUDA doldurulur (istemcinin contact_* değerleri YOK SAYILIR). Gerekçe: başlık yorumu.
    -- Denetim karakterleri (C0, DEL, C1) boşluğa çevrilir (22023 değil: kaynak değer istemciden gelmez, cari/yetkili kaydındadır; satır sonu bir teklifi engellemesin). Ad en çok 200, telefon en çok 40 karakter.
    v_ad := coalesce(
      nullif(btrim(regexp_replace(coalesce(v_yad, ''), '[\u0001-\u001f\u007f-\u009f]', ' ', 'g')), ''),
      nullif(btrim(regexp_replace(coalesce(v_cunvan, ''), '[\u0001-\u001f\u007f-\u009f]', ' ', 'g')), ''),
      'Belirtilmedi');
    v_ad := left(v_ad, 200);
    v_eposta := nullif(btrim(regexp_replace(coalesce(v_yposta, ''), '[\u0001-\u001f\u007f-\u009f]', ' ', 'g')), '');
    if v_eposta is null and v_cposta is not null
       and char_length(btrim(v_cposta)) <= 254 and btrim(v_cposta) ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
      v_eposta := btrim(v_cposta);
    end if;
    -- v_eposta boş kalabilir: kolon NULL alır (yer tutucu adres yok; STS-171).
    v_tel := left(coalesce(nullif(btrim(regexp_replace(coalesce(v_ytel, ''), '[\u0001-\u001f\u007f-\u009f]', ' ', 'g')), ''), 'Belirtilmedi'), 40);
  else
    -- ── A) ESKİ YOL (20261231100000 ile birebir) ───────────────────────────
    -- Başlık: tip denetimi sıkıdır (metin olmayan değer sessizce metne çevrilmez).
    v_ham := p_baslik -> 'contact_name';
    if v_ham is null or jsonb_typeof(v_ham) <> 'string' then
      raise exception 'quote_manual_taslak_olustur: contact_name zorunlu' using errcode = '22023';
    end if;
    v_ad := btrim(v_ham #>> '{}');
    if char_length(v_ad) < 1 or char_length(v_ad) > 200 or v_ad !~ '[^[:space:]]' or v_ad ~ '[[:cntrl:]]' then
      raise exception 'quote_manual_taslak_olustur: contact_name 1..200 karakter olmali (bosluk ve denetim karakteri disinda)' using errcode = '22023';
    end if;

    -- E-posta ve telefon ZORUNLUDUR (quote-standard §2.5 / R16: kimliksiz teklif olmaz).
    v_ham := p_baslik -> 'contact_email';
    if v_ham is null or jsonb_typeof(v_ham) <> 'string' then
      raise exception 'quote_manual_taslak_olustur: contact_email zorunlu' using errcode = '22023';
    end if;
    v_eposta := btrim(v_ham #>> '{}');
    if char_length(v_eposta) > 254 or v_eposta !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
      raise exception 'quote_manual_taslak_olustur: contact_email gecersiz' using errcode = '22023';
    end if;

    v_ham := p_baslik -> 'contact_phone';
    if v_ham is null or jsonb_typeof(v_ham) <> 'string' then
      raise exception 'quote_manual_taslak_olustur: contact_phone zorunlu' using errcode = '22023';
    end if;
    v_tel := btrim(v_ham #>> '{}');
    if char_length(v_tel) < 1 or char_length(v_tel) > 40 or v_tel !~ '[^[:space:]]' or v_tel ~ '[[:cntrl:]]' then
      raise exception 'quote_manual_taslak_olustur: contact_phone 1..40 karakter olmali (bosluk ve denetim karakteri disinda)' using errcode = '22023';
    end if;

    v_ham := p_baslik -> 'currency';
    if v_ham is null or jsonb_typeof(v_ham) = 'null' then
      v_para := 'TRY';
    elsif jsonb_typeof(v_ham) <> 'string' or (v_ham #>> '{}') !~ '^[A-Z]{3}$' then
      raise exception 'quote_manual_taslak_olustur: currency 3 buyuk harf olmali' using errcode = '22023';
    else
      v_para := v_ham #>> '{}';
    end if;
  end if;

  v_adet := jsonb_array_length(p_kalemler);
  if v_adet < 1 or v_adet > 50 then
    raise exception 'quote_manual_taslak_olustur: kalem sayisi 1..50 olmali' using errcode = '22023';
  end if;

  -- Başlık: numarasız taslak. quote_no, sent_at ve yayım alanlarına DOKUNULMAZ. Eski yolda yeni kolonlar NULL/varsayılan kalır (cari yok, tür satis, geçerlilik NULL).
  insert into public.venthub_quotes (tenant_id, source, status, user_id, contact_name, contact_email, contact_phone, currency,
                                     cari_id, yetkili_id, yer_id, teklif_turu, valid_until, sales_project_id)
  values (v_kiraci, 'manual', 'draft', null, v_ad, v_eposta, v_tel, v_para,
          v_cari, v_yetkili, v_yer, v_tur, v_gecerli, v_proje)
  returning id into v_teklif;

  -- Sorumlu yazılır (okuma politikası "kendi" kuralını buradan okur). Atayan = açan; aynı işlem, kiracı canlı profilden. Eski yolda sorumlu = açan.
  insert into public.venthub_quote_assignments (quote_id, tenant_id, user_id, atayan)
  values (v_teklif, v_kiraci, v_sorumlu, v_aktor);

  for k, s in select e.value, e.ordinality from jsonb_array_elements(p_kalemler) with ordinality as e(value, ordinality) loop
    if jsonb_typeof(k) <> 'object' then
      raise exception 'quote_manual_taslak_olustur: kalem nesne olmali' using errcode = '22023';
    end if;

    if jsonb_typeof(k -> 'product_id') is distinct from 'string' or (k ->> 'product_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'quote_manual_taslak_olustur: product_id uuid olmali' using errcode = '22023';
    end if;
    v_pid := (k ->> 'product_id')::uuid;

    if jsonb_typeof(k -> 'qty') is distinct from 'number' then
      raise exception 'quote_manual_taslak_olustur: qty sayi olmali' using errcode = '22023';
    end if;
    v_qty := (k ->> 'qty')::numeric;
    if v_qty <> trunc(v_qty) or v_qty < 1 or v_qty > 9999 then
      raise exception 'quote_manual_taslak_olustur: qty 1..9999 tamsayi olmali' using errcode = '22023';
    end if;

    v_fiyat := null;
    if jsonb_typeof(k -> 'unit_price') = 'number' then
      v_fiyat := (k ->> 'unit_price')::numeric;
      if v_fiyat < 0 or v_fiyat > 9999999999.99 or v_fiyat <> round(v_fiyat, 2) then
        raise exception 'quote_manual_taslak_olustur: unit_price 0..9999999999.99 (en cok iki ondalik) olmali' using errcode = '22023';
      end if;
    elsif k -> 'unit_price' is not null and jsonb_typeof(k -> 'unit_price') <> 'null' then
      raise exception 'quote_manual_taslak_olustur: unit_price sayi olmali' using errcode = '22023';
    end if;
    -- Toplam sınırı: yayımda total_amount = round(sum(qty * unit_price), 2) numeric(12,2)'ye yazılır; sığmayan taslak yayımlanamaz.
    if v_fiyat is not null then
      v_toplam := v_toplam + v_qty * v_fiyat;
      if v_toplam > 9999999999.99 then
        raise exception 'quote_manual_taslak_olustur: kalem toplami 9999999999.99 sinirini asiyor' using errcode = '22023';
      end if;
    end if;

    v_kdv := null;
    if jsonb_typeof(k -> 'tax_rate') = 'number' then
      v_kdv := (k ->> 'tax_rate')::numeric;
      if v_kdv < 0 or v_kdv > 100 or v_kdv <> round(v_kdv, 2) then
        raise exception 'quote_manual_taslak_olustur: tax_rate 0..100 olmali' using errcode = '22023';
      end if;
    elsif k -> 'tax_rate' is not null and jsonb_typeof(k -> 'tax_rate') <> 'null' then
      raise exception 'quote_manual_taslak_olustur: tax_rate sayi olmali' using errcode = '22023';
    end if;

    v_isk := null;
    if jsonb_typeof(k -> 'discount_rate') = 'number' then
      v_isk := (k ->> 'discount_rate')::numeric;
      if v_isk < 0 or v_isk > 100 or v_isk <> round(v_isk, 2) then
        raise exception 'quote_manual_taslak_olustur: discount_rate 0..100 olmali' using errcode = '22023';
      end if;
      -- Yayım iskontolu kalemi şimdilik reddeder (quote_yayim_sunucu): yayımlanamayacak taslak açılmasın. Yalnız 0 kabul.
      if v_isk > 0 then
        raise exception 'quote_manual_taslak_olustur: discount_rate simdilik yalniz 0 (iskontolu kalem yayimlanamaz)' using errcode = '22023';
      end if;
    elsif k -> 'discount_rate' is not null and jsonb_typeof(k -> 'discount_rate') <> 'null' then
      raise exception 'quote_manual_taslak_olustur: discount_rate sayi olmali' using errcode = '22023';
    end if;

    v_not := null;
    if jsonb_typeof(k -> 'note') = 'string' then
      if (k ->> 'note') <> '' and (k ->> 'note') !~ '[^[:space:]]' then
        raise exception 'quote_manual_taslak_olustur: note yalniz bosluk olamaz' using errcode = '22023';
      end if;
      v_not := nullif(btrim(k ->> 'note'), '');
      if char_length(v_not) > 500 then
        raise exception 'quote_manual_taslak_olustur: note en cok 500 karakter' using errcode = '22023';
      end if;
    elsif k -> 'note' is not null and jsonb_typeof(k -> 'note') <> 'null' then
      raise exception 'quote_manual_taslak_olustur: note metin olmali' using errcode = '22023';
    end if;

    -- Ürün AYNI kiracıda, var, silinmemiş ve arşivde olmayan olmalı (draft KABUL); başka kiracının, olmayan, silinmiş ya da arşivli ürün AYNI hatayı alır (sızıntı yok). Ad canlı üründen gelir.
    select p.name into v_urun from public.products p where p.id = v_pid and p.tenant_id = v_kiraci and p.deleted_at is null and p.status <> 'archived';
    if not found then
      raise exception 'quote_manual_taslak_olustur: urun bulunamadi' using errcode = '22023';
    end if;

    -- line_total bilerek NULL (şemada kalem tutarı yazan DB işlevi yok; belge hesabı istemcidedir).
    insert into public.venthub_quote_items (quote_id, tenant_id, product_id, product_name, qty, note, unit_price, currency, discount_rate, tax_rate, line_no)
    values (v_teklif, v_kiraci, v_pid, v_urun, v_qty::int, v_not, v_fiyat, v_para, v_isk, v_kdv, s::int);
  end loop;

  insert into public.admin_audit_log (actor, table_name, row_pk, action, before, after, comment, tenant_id)
  values (v_aktor, 'venthub_quotes', v_teklif::text, 'quote_manual_create', null,
          jsonb_build_object('kalem_sayisi', v_adet, 'source', 'manual', 'para', v_para, 'sorumlu_yazildi', true,
                             'cari_baglandi', v_yeni, 'teklif_turu', v_tur),
          'elle teklif taslagi', v_kiraci);

  return v_teklif;
end
$f$;

comment on function public.quote_manual_taslak_olustur(jsonb, jsonb) is
  'STS-130/STS-169: panelden elle teklif taslagi acar (source manual, status draft, numarasiz, user_id NULL) ve sorumlu yazar (venthub_quote_assignments). Kapi icerde: erp_yetki_alan_k(teklif, ekle), kiraci canli profilden. p_baslik: cari_id VARSA cari yolu (cari_id zorunlu, yetkili_id, proje_id, yer_id, teklif_turu, gecerlilik_gun 1..365, currency TRY|USD|EUR, sorumlu_id opsiyonel; iletisim bilgisi sunucuda cariden/yetkiliden doldurulur, istemcinin contact_* degeri yok sayilir; ek kapi erp_yetki_k(cari, gor)); cari_id YOKSA eski yol (contact_name, contact_email, contact_phone zorunlu, currency 3 buyuk harf). Kalemler 1..50: product_id ayni kiracida, ad canli urunden, qty 1..9999, unit_price/tax_rate opsiyonel, discount_rate yalniz 0; line_total NULL. Tek islem; hatada 22023, yetkisizde 42501. Denetim satiri kisisel veri icermez.';

revoke all on function public.quote_manual_taslak_olustur(jsonb, jsonb) from public, anon, service_role;
grant execute on function public.quote_manual_taslak_olustur(jsonb, jsonb) to authenticated;

-- ─── 3) cari_yetkili_ile_olustur: "+ yeni cari" (cari + isteğe bağlı birincil yetkili, tek işlem) ───
create or replace function public.cari_yetkili_ile_olustur(p_cari jsonb, p_yetkili jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $f$
declare
  v_kiraci  uuid := public.erp_kiracim();
  v_aktor   uuid := (select auth.uid());
  v_ham     jsonb;
  v_unvan   text;
  v_tur     text := 'tuzel';
  v_vd      text;
  v_vno     text;
  v_feposta text;
  v_para    text := 'TRY';
  v_cari    uuid;
  v_kod     text;
  v_yetkili uuid;
  v_yad     text;
  v_yunvan  text;
  v_ytel    text;
  v_yposta  text;
begin
  -- Kapı: cari_ekle politikasının AYNI kapısı (modül düzeyi; 'cari' bir ALAN adı değildir). Kiracı canlı profilden; fail-closed.
  if v_aktor is null or v_kiraci is null or not coalesce(public.erp_yetki_k('cari', 'ekle'), false) then
    raise exception 'yetkisiz' using errcode = '42501';
  end if;
  if p_cari is null or jsonb_typeof(p_cari) <> 'object' then
    raise exception 'cari_yetkili_ile_olustur: cari nesne olmali' using errcode = '22023';
  end if;
  if p_yetkili is not null and jsonb_typeof(p_yetkili) not in ('object', 'null') then
    raise exception 'cari_yetkili_ile_olustur: yetkili nesne ya da bos olmali' using errcode = '22023';
  end if;

  -- Cari alanları (cari tablosu CHECK kısıtlarının önceden doğrulanması).
  v_ham := p_cari -> 'unvan';
  if v_ham is null or jsonb_typeof(v_ham) <> 'string' then
    raise exception 'cari_yetkili_ile_olustur: unvan zorunlu' using errcode = '22023';
  end if;
  v_unvan := btrim(v_ham #>> '{}');
  if char_length(v_unvan) < 1 or char_length(v_unvan) > 200 or v_unvan ~ '[[:cntrl:]]' then
    raise exception 'cari_yetkili_ile_olustur: unvan 1..200 karakter olmali' using errcode = '22023';
  end if;

  v_ham := p_cari -> 'tur';
  if v_ham is not null and jsonb_typeof(v_ham) <> 'null' then
    if jsonb_typeof(v_ham) <> 'string' or (v_ham #>> '{}') not in ('tuzel', 'sahis') then
      raise exception 'cari_yetkili_ile_olustur: tur tuzel ya da sahis olmali' using errcode = '22023';
    end if;
    v_tur := v_ham #>> '{}';
  end if;

  v_ham := p_cari -> 'vergi_dairesi';
  if v_ham is not null and jsonb_typeof(v_ham) <> 'null' then
    if jsonb_typeof(v_ham) <> 'string' then
      raise exception 'cari_yetkili_ile_olustur: vergi_dairesi metin olmali' using errcode = '22023';
    end if;
    v_vd := nullif(btrim(v_ham #>> '{}'), '');
    if v_vd is not null and (char_length(v_vd) > 200 or v_vd ~ '[[:cntrl:]]') then
      raise exception 'cari_yetkili_ile_olustur: vergi_dairesi en cok 200 karakter olmali' using errcode = '22023';
    end if;
  end if;

  v_ham := p_cari -> 'vergi_no';
  if v_ham is not null and jsonb_typeof(v_ham) <> 'null' then
    if jsonb_typeof(v_ham) <> 'string' then
      raise exception 'cari_yetkili_ile_olustur: vergi_no metin olmali' using errcode = '22023';
    end if;
    v_vno := nullif(btrim(v_ham #>> '{}'), '');
    if v_vno is not null and v_vno !~ '^[0-9]{10,11}$' then
      raise exception 'cari_yetkili_ile_olustur: vergi_no 10 ya da 11 rakam olmali' using errcode = '22023';
    end if;
  end if;

  v_ham := p_cari -> 'fatura_eposta';
  if v_ham is not null and jsonb_typeof(v_ham) <> 'null' then
    if jsonb_typeof(v_ham) <> 'string' then
      raise exception 'cari_yetkili_ile_olustur: fatura_eposta metin olmali' using errcode = '22023';
    end if;
    v_feposta := nullif(btrim(v_ham #>> '{}'), '');
    if v_feposta is not null and (char_length(v_feposta) > 254 or v_feposta !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$') then
      raise exception 'cari_yetkili_ile_olustur: fatura_eposta gecersiz' using errcode = '22023';
    end if;
  end if;

  v_ham := p_cari -> 'para';
  if v_ham is not null and jsonb_typeof(v_ham) <> 'null' then
    if jsonb_typeof(v_ham) <> 'string' or (v_ham #>> '{}') not in ('TRY', 'USD', 'EUR') then
      raise exception 'cari_yetkili_ile_olustur: para TRY, USD ya da EUR olmali' using errcode = '22023';
    end if;
    v_para := v_ham #>> '{}';
  end if;

  -- Yetkili alanları (yalnız verilmişse): en az biri dolu olmalı; cari_yetkili CHECK kısıtlarının önceden doğrulanması.
  if p_yetkili is not null and jsonb_typeof(p_yetkili) = 'object' then
    v_ham := p_yetkili -> 'ad';
    if v_ham is not null and jsonb_typeof(v_ham) <> 'null' then
      if jsonb_typeof(v_ham) <> 'string' then
        raise exception 'cari_yetkili_ile_olustur: yetkili ad metin olmali' using errcode = '22023';
      end if;
      v_yad := nullif(btrim(v_ham #>> '{}'), '');
      if v_yad is not null and (char_length(v_yad) > 200 or v_yad ~ '[[:cntrl:]]') then
        raise exception 'cari_yetkili_ile_olustur: yetkili ad en cok 200 karakter olmali' using errcode = '22023';
      end if;
    end if;
    v_ham := p_yetkili -> 'unvan';
    if v_ham is not null and jsonb_typeof(v_ham) <> 'null' then
      if jsonb_typeof(v_ham) <> 'string' then
        raise exception 'cari_yetkili_ile_olustur: yetkili unvan metin olmali' using errcode = '22023';
      end if;
      v_yunvan := nullif(btrim(v_ham #>> '{}'), '');
      if v_yunvan is not null and (char_length(v_yunvan) > 200 or v_yunvan ~ '[[:cntrl:]]') then
        raise exception 'cari_yetkili_ile_olustur: yetkili unvan en cok 200 karakter olmali' using errcode = '22023';
      end if;
    end if;
    v_ham := p_yetkili -> 'tel';
    if v_ham is not null and jsonb_typeof(v_ham) <> 'null' then
      if jsonb_typeof(v_ham) <> 'string' then
        raise exception 'cari_yetkili_ile_olustur: yetkili tel metin olmali' using errcode = '22023';
      end if;
      v_ytel := nullif(btrim(v_ham #>> '{}'), '');
      if v_ytel is not null and (char_length(v_ytel) > 40 or v_ytel !~ '^[0-9[:space:]()+-]+$' or length(regexp_replace(v_ytel, '[^0-9]', '', 'g')) < 10) then
        raise exception 'cari_yetkili_ile_olustur: yetkili tel gecersiz (en az 10 rakam, en cok 40 karakter)' using errcode = '22023';
      end if;
    end if;
    v_ham := p_yetkili -> 'eposta';
    if v_ham is not null and jsonb_typeof(v_ham) <> 'null' then
      if jsonb_typeof(v_ham) <> 'string' then
        raise exception 'cari_yetkili_ile_olustur: yetkili eposta metin olmali' using errcode = '22023';
      end if;
      v_yposta := nullif(btrim(v_ham #>> '{}'), '');
      if v_yposta is not null and (char_length(v_yposta) > 254 or v_yposta !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$') then
        raise exception 'cari_yetkili_ile_olustur: yetkili eposta gecersiz' using errcode = '22023';
      end if;
    end if;
    if v_yad is null and v_ytel is null and v_yposta is null then
      raise exception 'cari_yetkili_ile_olustur: yetkili icin ad, tel ya da eposta gerekli' using errcode = '22023';
    end if;
  end if;

  -- Tek işlem (işlev tek ifadedir): kod erp_kod_tetigi ile üretilir; cari_finans tohumu ve denetim tetikleri normal çalışır.
  insert into public.cari (tenant_id, unvan, tur, vergi_dairesi, vergi_no, fatura_eposta, para)
  values (v_kiraci, v_unvan, v_tur, v_vd, v_vno, v_feposta, v_para)
  returning id, kod into v_cari, v_kod;

  if p_yetkili is not null and jsonb_typeof(p_yetkili) = 'object' then
    insert into public.cari_yetkili (tenant_id, cari_id, ad, unvan, tel, eposta, birincil)
    values (v_kiraci, v_cari, v_yad, v_yunvan, v_ytel, v_yposta, true)
    returning id into v_yetkili;
  end if;

  return jsonb_build_object('cari_id', v_cari, 'kod', v_kod, 'yetkili_id', v_yetkili);
end
$f$;

comment on function public.cari_yetkili_ile_olustur(jsonb, jsonb) is
  'STS-169: "+ yeni cari": cari ve (istege bagli) birincil yetkili TEK islemde yazilir; yarim kayit kalmaz. Kapi icerde: erp_yetki_k(cari, ekle), kiraci canli profilden. Kod erp_kod_tetigi ile uretilir (C-0001). p_cari: unvan zorunlu, tur, vergi_dairesi, vergi_no, fatura_eposta, para; p_yetkili: ad, unvan, tel, eposta (en az biri). Hatali girdi 22023, yetkisiz 42501. Doner: {cari_id, kod, yetkili_id}.';

revoke all on function public.cari_yetkili_ile_olustur(jsonb, jsonb) from public, anon, service_role;
grant execute on function public.cari_yetkili_ile_olustur(jsonb, jsonb) to authenticated;

commit;
