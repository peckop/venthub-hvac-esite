-- STS-3 PR-1 — TEKLİF KALEMİNE SEÇİM BAĞLAMI: venthub_quote_items.selection_context (jsonb, NULL = kayıt yok)
--
-- ═════════════════════════════════════════════════════════════════════════════
-- NİÇİN (cetvel: docs/standards/quote-standard.md §3.2.1; docs/standards/yeni-site-standard.md K1)
-- ═════════════════════════════════════════════════════════════════════════════
-- Müşteri teklif isterken seçim ekranında debi, basınç (ya da "girilmedi"), seçim yöntemi, hız kademesi, çalışma noktası, hat ve hüküm
-- girer. Bu bilgi bugün kalemle birlikte SAKLANMIYOR: mühendis teklifi neye göre kontrol edeceğini bilemiyor. Karar: kalem satırına tek
-- jsonb kolon (ayrı tablo dört politika, tetik ve yeni tablo ister; yalnız uygulama katmanında tutmak saklamaz). Mevcut tablo
-- genişletilir (yeni-site-standard K1: teklif ve sipariş MEVCUT tablolarında kalır), ERP-2'yi beklemez: kolon tek başına kullanılır.
-- Kayıt biçimi (sürüm 1): { surum, yontem, debiM3h, basincPa, kademe, calismaNoktasi {q,p}, hat {elemanlar, emniyetYuzde}, hukum, kaydedildi }.
-- Anlamlar ve alan tablosu: quote-standard.md §3.2.1. Üç doğrulayıcı aynı kuralları yazar (zod: apps/site/lib/teklif/secim-baglami.ts,
-- Edge doğrulayıcısı: PR-2, bu CHECK); ortak örnek kümesi apps/site/lib/teklif/secim-baglami.ornekler.json. Bekçiler:
-- INV-SECIM-BAGLAMI-1 (src/__tests__/conformance/secim-baglami.test.ts), INV-SECIM-BAGLAMI-2 (apps/site/lib/teklif/secim-baglami.test.ts).
--
-- ═════════════════════════════════════════════════════════════════════════════
-- NE YAPAR
-- ═════════════════════════════════════════════════════════════════════════════
-- 1) selection_context jsonb ekler: NULL'a izin verir, varsayılan yok, NOT NULL değil. Mevcut satırlar NULL kalır (= kayıt yok); kolon
--    eklemek yeniden yazım gerektirmez. Kısıt koymadan önce mevcut veri ölçülmesi gerekir kuralı: yeni kolon bütün satırlarda NULL'dır
--    ve kısıt NULL'u geçirir, yani ihlal yapısal olarak 0'dır (satır sayısı canlı DB'den ölçülmedi; canlı DB bu işin kapsamı dışında).
-- 2) venthub_quote_items_selection_context_check ekler. KURALLAR (her dal "boşsa geç"): kök bir JSON nesnesi ve jsonb METİN hâli en çok 4096
--    bayt (octet_length(selection_context::text)); surum = 1;
--    yontem egri, debi, maks_debi ya da girilmedi; debiM3h sıfırdan büyük sayı; basincPa sıfır ya da büyük sayı; kademe 1 ile 40 karakter
--    arası dize ve HTML'de özel anlamı olan karakterleri (< > & " ' ` ) ile kontrol karakterlerini (U+0001-U+001F, U+007F-U+009F) içermez;
--    calismaNoktasi {q, p} iki sayı; hat nesne (elemanlar dizi, emniyetYuzde sayı); hukum buyuk, yeter, sinirda, yetmez ya da yok;
--    kaydedildi ISO-8601 kalıbı. YÖNTEM TUTARLILIĞI: egri → debiM3h ve basincPa dolu, calismaNoktasi dolu YA DA hukum yok (eğri sistem
--    eğrisini kesmedi: gerçek girdi, reddedilirse satış talebi düşerdi); debi ve maks_debi → debiM3h dolu (ikisi de debiye dayanan seçim), basincPa boş; girilmedi → debiM3h, basincPa,
--    calismaNoktasi, hat, hukum boş.
--    ⭐NULL TUZAĞI: CHECK ifadesi NULL dönerse kısıttan GEÇER (anahtar eksikken karşılaştırma NULL'dır). Bu yüzden bütün gövde
--    "selection_context is null or coalesce((...), false)" ile sarılıdır (NULL asla geçmez) ve eşitlikler "is not distinct from" ile yazılıdır.
--    ⭐CHECK BİLEREK ZOD'DAN GEVŞEKTİR: Edge'in kabul ettiği her kayıt buradan da geçer, tersi gerekmez. Fazla anahtar, hat parça kümesi
--    (DS ELEMAN_PA listesi değişince migration gerekmesin) ve parça sayısı yalnız uygulamada denetlenir; DB boyut sınırını (4096) tutar.
--    ⭐BOYUT ÖLÇÜSÜ: octet_length(selection_context::text) = jsonb'nin METİN hâli. pg_column_size kullanılmadı: saklama biçimini ölçer ve
--    sıkıştırmaya bağlıdır, aynı değer için tutarlı sayı vermez (Postgres 17.4 ölçümü: aynı jsonb bellekte 5644, tabloda saklanınca 128 bayt). jsonb metni ", " ve ": " ayraçlarıyla yazılır (JSON.stringify'dan uzundur)
--    ve sayıları TAM ONDALIKLA açar (5e-324 → 326 karakter). Zod'un geçirdiği EN KÖTÜ kayıt bu ölçüde 2746 bayttır (Postgres 17.4'te ölçüldü;
--    test aynı sayıyı yeniden hesaplar), yani sınırın altındadır: Edge-geçerli kayıt boyuttan düşmez.
--    ⭐KADEME KARAKTERLERİ: kademe adı katalogdaki fan eğrisi verisinden gelir (kapalı liste kurulamaz) ve ileride HTML e-postaya ya da PDF
--    şablonuna basılabilir. HTML'de özel anlamı olanlar (< > & " ' `) ile kontrol karakterleri kayıtta reddedilir. Sınıf AÇIK yazılıdır
--    ([\x01-\x1f\x7f-\x9f]), [:cntrl:] değil: [:cntrl:] ctype tanımına, yani yerel ayara bağlıdır; kayıt ise her ortamda aynı kararı vermeli.
--    Ölçüm (Postgres 17.4, Windows): C yerel ayarında ve ICU tr-TR sağlayıcısında [:cntrl:] aynı 64 kod noktasını eşler (U+0001-U+001F,
--    U+007F-U+009F), yani bugün fark yok; glibc ölçülmedi, açık aralık bu belirsizliği ortadan kaldırır. NUL (U+0000) ve eşsiz vekil (lone surrogate) jsonb GİRİŞİNDE zaten düşer ("unsupported
--    Unicode escape sequence", "invalid input syntax for type json"); kısıta ulaşmaz ama zod şeması bunları da reddeder (aksi hâlde
--    PostgREST kalem INSERT'i düşer ve ticari talep kaybolur).
-- 3) CHECK NOT VALID eklenir ve VALIDATE AYNI İŞLEMİN İÇİNDE, COMMIT'ten ÖNCE koşar (INV-MIGRATION-3: squawk "prefer-robust-stmts: Missing
--    transaction" işlem dışı VALIDATE'e uyarı verir, ölçüldü 14 Aralık 2026; emsal 20260923083021_url_takma_adlari.sql VALIDATE'i işlemde yazar).
--    Dürüst yorum: ADD CONSTRAINT'in ACCESS EXCLUSIVE kilidi işlem sonuna kadar tutulur, yani VALIDATE taraması bu kilit altında koşar. Kolon
--    yeni olduğundan bütün satırlar NULL'dır ve tarama kısadır; statement_timeout (60 sn) ve lock_timeout (5 sn) sınırdır. Büyük tabloda ya da
--    kısıt ileride daraltıldığında bu kalıp YETMEZ: VALIDATE ayrı bir begin/commit bloğuna alınır (kilit ADD'den ayrılır, squawk yine
--    memnun kalır).
--
-- ═════════════════════════════════════════════════════════════════════════════
-- YETKİ: GRANT YOK (bilinçli; red-team 2.7)
-- ═════════════════════════════════════════════════════════════════════════════
-- authenticated bu kolona INSERT ya da UPDATE hakkı ALMAZ: oturumlu yazar bugün yok, hakkı vermek yalnız yüzeyi açardı (müşteri
-- requested durumdaki kendi teklifine CHECK sınırında serbest jsonb yazabilirdi). Oturumlu yazım STS-15'te, kendi migration'ıyla gelir.
-- Yazan tek yol Edge quote-request-guest (service_role, tablo düzeyinde ALL). Okuma: authenticated tablo düzeyinde SELECT sahibidir,
-- yani oturumlu müşteri KENDİ kaleminin kaydını okuyabilir (politika: tenant_id = jwt_tenant_id() ve sahiplik); misafir teklifler
-- user_id NULL olduğundan müşteriye zaten görünmez. Müşteriye gösterilsin mi kararı Recep'indir; "gösterme" derse çözüm UI değil
-- kolon düzeyinde SELECT daraltmasıdır ve AYRI iştir. Kiracı: kolon kalem satırındadır, mevcut politikalar ve tenant_id aynen geçerli.
--
-- ═════════════════════════════════════════════════════════════════════════════
-- DAĞITIM SIRASI (red-team 2.2) VE İLİŞKİLİ DEĞİŞİKLİKLER
-- ═════════════════════════════════════════════════════════════════════════════
-- Bu migration prod'a uygulanmadan Edge PR'ı (PR-2: quote-request-guest selectionContext okur ve kolona yazar) BİRLEŞMEZ: Edge kolon
-- yokken anahtarı gönderirse PostgREST kalem INSERT'ini "column not found" ile reddeder ve ticari talep düşer. Tip dosyası
-- (src/types/database.types.ts) ve şema tabanı tazelemesi merge saatine göre müdür/ALTYAPI işidir (bu PR dokunmaz).
--
-- GERİ ALMA (elle, tek işlem; veri geri GELMEZ):
--   alter table public.venthub_quote_items drop constraint if exists venthub_quote_items_selection_context_check;
--   alter table public.venthub_quote_items drop column if exists selection_context;
-- Geri alma kolondaki seçim kayıtlarını SİLER. Edge (PR-2) kolonu yazmaya başladıktan sonra geri alınacaksa ÖNCE Edge geri çekilir;
-- aksi hâlde misafir teklif kalemi "column not found" ile düşer.
--
-- Cetvel: docs/standards/migration-safety-standard.md (salt ekleyici) · CLAUDE.md kural 11 (yetki), 12 (kiracı), 13 (merge = prod), 14.

-- ⭐ZAMAN AŞIMLARI (INV-MIGRATION-3): ADD COLUMN kısa süreli ACCESS EXCLUSIVE alır; kilit beklerse teklif yazımı durmasın, migration düşsün.
set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

alter table public.venthub_quote_items
  add column if not exists selection_context jsonb;

comment on column public.venthub_quote_items.selection_context is 'Teklif kalemi seçim bağlamı (sürüm 1): yöntem, debi, basınç, kademe, çalışma noktası, hat, hüküm. NULL = kayıt yok. Yazım yalnız Edge (service_role); istemci beyanıdır, kanıt ya da fiyat girdisi değildir. Cetvel: quote-standard.md 3.2.1. STS-3.';

do $f$
begin
  if not exists (
    select 1
    from pg_catalog.pg_constraint
    where conname = 'venthub_quote_items_selection_context_check'
      and conrelid = 'public.venthub_quote_items'::regclass
  ) then
    alter table public.venthub_quote_items
      add constraint venthub_quote_items_selection_context_check check (
        selection_context is null
        or coalesce(
          (
            -- [nesne] kök değer bir JSON nesnesidir (dizi, dize, sayı, JSON null değil)
            jsonb_typeof(selection_context) = 'object'
            -- [boyut] jsonb METİN hâli en çok 4096 bayt (pg_column_size değil: sıkıştırmaya bağlıdır); zod'un geçirdiği en kötü kayıt 2746 bayttır (test kanıtlar)
            and octet_length(selection_context::text) <= 4096
            -- [surum] yalnız sürüm 1; yeni sürüm kendi migration'ını ister
            and (selection_context -> 'surum') is not distinct from '1'::jsonb
            -- [yontem] kapalı küme
            and jsonb_typeof(selection_context -> 'yontem') = 'string'
            and (selection_context ->> 'yontem') in ('egri', 'debi', 'maks_debi', 'girilmedi')
            -- [debi] debiM3h boş ya da sıfırdan BÜYÜK sayı
            and (coalesce(jsonb_typeof(selection_context -> 'debiM3h'), 'null') = 'null' or (jsonb_typeof(selection_context -> 'debiM3h') = 'number' and (selection_context -> 'debiM3h') > '0'::jsonb))
            -- [basinc] basincPa boş ya da sıfır dahil büyük sayı
            and (coalesce(jsonb_typeof(selection_context -> 'basincPa'), 'null') = 'null' or (jsonb_typeof(selection_context -> 'basincPa') = 'number' and (selection_context -> 'basincPa') >= '0'::jsonb))
            -- [kademe] boş ya da 1..40 karakter dize; < > & " ' ` ve kontrol karakteri (U+0001-U+001F, U+007F-U+009F) içermez (serbest metin kapısı: uzunluk ve karakter kümesi)
            and (coalesce(jsonb_typeof(selection_context -> 'kademe'), 'null') = 'null' or (jsonb_typeof(selection_context -> 'kademe') = 'string' and char_length(selection_context ->> 'kademe') between 1 and 40 and (selection_context ->> 'kademe') !~ '[<>&"''`\x01-\x1f\x7f-\x9f]'))
            -- [calisma-noktasi] boş ya da iki sayı taşıyan nesne (q debi, p basınç)
            and (coalesce(jsonb_typeof(selection_context -> 'calismaNoktasi'), 'null') = 'null' or (jsonb_typeof(selection_context -> 'calismaNoktasi') = 'object' and jsonb_typeof(selection_context -> 'calismaNoktasi' -> 'q') = 'number' and jsonb_typeof(selection_context -> 'calismaNoktasi' -> 'p') = 'number'))
            -- [hat] boş ya da nesne: elemanlar dizi, emniyetYuzde sayı (parça kimliği kümesi ve sayısı zod'da; DB listeyi kopyalamaz)
            and (coalesce(jsonb_typeof(selection_context -> 'hat'), 'null') = 'null' or (jsonb_typeof(selection_context -> 'hat') = 'object' and jsonb_typeof(selection_context -> 'hat' -> 'elemanlar') = 'array' and jsonb_typeof(selection_context -> 'hat' -> 'emniyetYuzde') = 'number'))
            -- [hukum] boş ya da kapalı küme (fanEgrisi.hukum çıktıları)
            and (coalesce(jsonb_typeof(selection_context -> 'hukum'), 'null') = 'null' or (jsonb_typeof(selection_context -> 'hukum') = 'string' and (selection_context ->> 'hukum') in ('buyuk', 'yeter', 'sinirda', 'yetmez', 'yok')))
            -- [kaydedildi] zorunlu ISO-8601 dizesi; kalıp TS KAYDEDILDI_KALIBI ile karakter karakter aynıdır (büyük T ve Z; regex, saat dilimi ayarına bağlı ::timestamptz dökümünden güvenlidir)
            and jsonb_typeof(selection_context -> 'kaydedildi') = 'string'
            and (selection_context ->> 'kaydedildi') ~ '^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,6})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$'
            -- YÖNTEM TUTARLILIĞI: yöntem kümesi yukarıda kapalı; her yöntemin kendi kuralı. Anahtar eksik ya da tanınmayan yöntem = else false.
            and case (selection_context ->> 'yontem')
              -- [egri-tutarlilik] debi ve basınç dolu; çalışma noktası dolu YA DA hüküm 'yok' (eğri sistem eğrisini kesmedi: geçerli, gerçek girdi)
              when 'egri' then (
                coalesce(jsonb_typeof(selection_context -> 'debiM3h'), 'null') <> 'null'
                and coalesce(jsonb_typeof(selection_context -> 'basincPa'), 'null') <> 'null'
                and (
                  coalesce(jsonb_typeof(selection_context -> 'calismaNoktasi'), 'null') <> 'null'
                  or (selection_context ->> 'hukum') is not distinct from 'yok'
                )
              )
              -- [debi-tutarlilik] yalnız debi girildi: debi dolu (debiye dayanan seçim), basınç boş
              when 'debi' then (
                coalesce(jsonb_typeof(selection_context -> 'debiM3h'), 'null') <> 'null'
                and coalesce(jsonb_typeof(selection_context -> 'basincPa'), 'null') = 'null'
              )
              -- [maks-debi-tutarlilik] en yüksek debiye göre seçim: debi dolu (modelin en yüksek debisi), basınç boş
              when 'maks_debi' then (
                coalesce(jsonb_typeof(selection_context -> 'debiM3h'), 'null') <> 'null'
                and coalesce(jsonb_typeof(selection_context -> 'basincPa'), 'null') = 'null'
              )
              -- [girilmedi-tutarlilik] müşteri değer girmeden istedi: ölçü alanlarının hepsi boş
              when 'girilmedi' then (
                coalesce(jsonb_typeof(selection_context -> 'debiM3h'), 'null') = 'null'
                and coalesce(jsonb_typeof(selection_context -> 'basincPa'), 'null') = 'null'
                and coalesce(jsonb_typeof(selection_context -> 'calismaNoktasi'), 'null') = 'null'
                and coalesce(jsonb_typeof(selection_context -> 'hat'), 'null') = 'null'
                and coalesce(jsonb_typeof(selection_context -> 'hukum'), 'null') = 'null'
              )
              else false
            end
          ),
          false
        )
      ) not valid;
  end if;
end
$f$;

-- VALIDATE işlemin İÇİNDE, DO bloğunun DIŞINDA ve COMMIT'ten ÖNCE (INV-MIGRATION-3: squawk "prefer-robust-stmts" işlem dışı ifadeye uyarı verir).
-- ADD CONSTRAINT'in ACCESS EXCLUSIVE kilidi COMMIT'e kadar sürer; kolon yeni ve bütün satırlar NULL olduğundan tarama kısadır (statement_timeout 60 sn sınırdır).
alter table public.venthub_quote_items validate constraint venthub_quote_items_selection_context_check;

commit;
