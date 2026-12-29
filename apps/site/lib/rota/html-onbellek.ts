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

/**
 * Oturumlu ve kişisel sayfalar (güvenlik incelemesi, URN-277): hesap (`/tr/hesap`, dış adı `/en/account`) ve panel (`/:lang/panel/*`) `force-dynamic`
 * çizilir, Next onlara `private, no-cache, no-store` verir. Genel kural bunu `max-age=0, must-revalidate`'e düşürürdü (no-store kaybı: tarayıcı
 * geri tuşu ve ara önbellek kişisel sayfayı saklayabilirdi). Bu kurallar genel kuraldan SONRA gelir ve başlığı geri yazar (`headers()` sırayla
 * uygulanır, aynı anahtarda son kural kazanır). Yeni oturumlu sayfa eklenirse buraya da eklenir (test hesap ve panel için kilitli).
 */
export const HTML_OZEL_BASLIGI = 'private, no-cache, no-store, max-age=0, must-revalidate'
export const HTML_OZEL_KAYNAKLARI = [
  '/:lang(tr|en)/hesap/:yol*',
  '/:lang(tr|en)/account/:yol*',
  '/:lang(tr|en)/panel/:yol*',
  // Panel ölçüm yolu (TSR-257 ek): yalnız yerelde açılır, üretimde 404; her istekte çizilir, ölçümde bile önbelleğe kalmaz.
  '/:lang(tr|en)/panel-olcum/:yol*',
  // Hesabım ölçüm yolu (STS-58): panel ölçüm yoluyla aynı, yalnız yerelde açılır; her istekte çizilir, önbelleğe kalmaz.
  '/:lang(tr|en)/hesap-olcum/:yol*',
  // Arama her istekte çizilir (searchParams): Next'in bugünkü başlığı aynen gider (OPS ölçümü, canlı /tr/arama).
  '/:lang(tr|en)/arama/:yol*',
  '/:lang(tr|en)/search/:yol*',
  // Müşteri teklif onayı (STS-52, TSR-200): belirteçli ve kişiye özel, her istekte çizilir; ortak önbelleğe ve geri tuşuna kalmaz.
  '/:lang(tr|en)/teklif/:yol*',
  '/:lang(tr|en)/quote/:yol*',
  // Giriş, kayıt, şifremi unuttum, şifre yenile (STS-57): kimlik bilgisi formu ve kurtarma oturumu; her istekte çizilir, ortak önbelleğe ve geri tuşuna kalmaz.
  '/:lang(tr|en)/auth/:yol*',
  // Ödeme sonucu (URN-353, OB): ödeme kuruluşunun dönüş adresi, sonuç sorguda (`?durum=`) gelir ve her istekte çizilir; ortak önbelleğe ve geri tuşuna kalmaz.
  // Yalnız sonuç adresi: ödeme sayfasının kendisi statik (ISR) ve genel kuralda kalır.
  '/:lang(tr|en)/odeme/sonuc',
  '/:lang(tr|en)/checkout/result',
] as const
