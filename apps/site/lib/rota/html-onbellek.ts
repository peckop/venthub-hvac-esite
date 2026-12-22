/**
 * Vitrin HTML yanıtının tarayıcı önbellek başlığı (URN-277, docs/standards/rendering-cache-standard.md).
 *
 * KÖK SEBEP (ölçüldü, Next 16.5.1): ISR sayfası `Cache-Control: s-maxage=86400, stale-while-revalidate=31449600` ile gider, `max-age` YOKTUR.
 * Tarayıcı için tazelik süresi 0 olur ve `stale-while-revalidate` ona "eski kopyayı hemen ver, arkada yenile" der: yayından sonra sayfa
 * ilk açılışta ESKİ sürümü (ör. yeni sayfa için 404 kopyası) gösterir, ikinci açılışta doğrusunu. Sunucu tarafı (ISR, `revalidateTag`) doğru çalışır.
 *
 * ÇÖZÜM: başlığı `next.config` `headers()` ile biz koyarız. Next kendi başlığını yalnız yanıtta `Cache-Control` YOKSA yazar
 * (`next/dist/server/send-payload.js`: `!res.getHeader('Cache-Control')`), yani bizimki kazanır; ISR üretimi, `revalidate` süresi ve sunucu
 * önbelleği değişmez, yalnız tarayıcı (ve varsa ara önbellek) her açılışta doğrulama yapar (`ETag` ile 304). `must-revalidate` bayat kopyanın
 * hata durumunda bile verilmesini engeller. `public` yazılmaz: oturumlu (dinamik) sayfalar Next'in `private` başlığını bu kuralla kaybeder,
 * ortak önbelleğe girmeleri istenmez; değer proxy.ts'teki 308/410 başlığıyla aynıdır. Statik dosyalar (`/_next/static`, görseller) bu kapsamda DEĞİLDİR: immutable kalır.
 */
export const HTML_ONBELLEK_BASLIGI = 'max-age=0, must-revalidate'

/** Dil önekli sayfa yolları (`/tr`, `/tr/...`, `/en/...`). `_next`, `api`, statik dosya ve robots/site haritası bu kalıba girmez. */
export const HTML_ONBELLEK_KAYNAGI = '/:lang(tr|en)/:yol*'
