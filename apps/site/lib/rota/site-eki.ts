import type { RotaKaydi } from './tipler'

/**
 * SİTE EKİ adres kayıtları (STS-78, OPS kararı 24 Aralık): prototipin adres dosyasında (`tohum/adres.json`, prototipin BİREBİR kopyası, elle
 * değişmez) karşılığı olmayan, yeni sitenin kendi sayfaları. `ROTA_TABLOSU` bunları tohum kayıtlarından SONRA ekler (`tablo.ts`); iç yazım,
 * çakışma kapısı ve adres çözümü tek tablodan çalıştığı için başka hiçbir yerde adres yazılmaz.
 *
 * ⛔ GEÇİCİDİR: prototip aynı adresi tohuma eklediğinde ilgili satır BURADAN SİLİNİR (KTL-291 A8); `site-eki.test.ts` aynı kimliğin tohumda da
 * bulunmasını kırmızı yapar, yani silmek unutulamaz. Yeni satır eklemek OPS kararı ister.
 *
 * - `sepet-vazgec` (URN-353 `components/sepet/vazgec-sayfasi.tsx`, STS-78): yarım kalan sepet hatırlatma e-postasındaki "vazgeç" bağlantısı.
 *   Sayfa noindex'tir ve site haritasında yoktur (harita yalnız `SABIT_SAYFALAR` listesini yazar, `lib/harita/girdiler.ts`). Klasör TR adıyla
 *   durur (`app/[lang]/(vitrin)/sepet/vazgec`); EN dış adres `/en/cart/unsubscribe` içeride bu klasöre yazılır (`ic-yazim.ts`).
 * - `teklif-iste-tesekkur` (STS-83, OPS kararı 25 Aralık, şartname TT-2): talep alındı adresi. Prototipte ayrı sayfa yoktur ("Talebiniz alındı" formun içindeki
 *   durumdur); adres talep verisiz açılırsa forma yönlenir (`app/[lang]/(vitrin)/teklif-iste/[alt]`, TT-31). Arama motoruna girmez: site haritasında yoktur
 *   (`SABIT_SAYFALAR` dışı) ve sayfa gövdesi yoktur (307).
 * - `hesap-sec` (ALT-471, şartname docs/plans/yeni-site-hesap-secimi-sartname-2026-12-26.md): giriş sonrası hesap seçimi. Prototipte ayrı adres yoktur
 *   (hesap adımı giriş sayfasının içindedir). Proxy kökün altındaki bilinmeyen alt adı sayfa çizilmeden 404'e çevirir (`altAdiBilinirMi`), bu yüzden
 *   kayıtsız sayfa canlıda 404 verirdi (CI'da `alt-ad-kok-eslik` yakaladı). Kişiye özel, noindex, site haritasında yoktur; iki dilde aynı adres.
 */
export const SITE_EKI_KAYITLARI: readonly RotaKaydi[] = [
  /* Hesapla araçları (TSR-331, şartname HS3-3, HS3-91; Recep kararı OPS-1001, 30 Aralık): her aracın kendi adresi. Klasör `(vitrin)/hesapla/[arac]` ve TR yol parçası
   * araç kimliğidir (`/en/calculate/room-fan` içeride `/en/hesapla/oda-icin-fan`). `/tr/hesapla` ve `/en/calculate` ihtiyaç girişi olarak tohumdadır. Otopark kat planı
   * (`hesapla-otopark`, `/tr/hesapla/otopark` ↔ `/en/calculate/car-park`) TSR-332 yayına girene dek KAYITSIZDIR: adres, bağlantı ve site haritası çıkmaz (`lib/hesaplayici/araclar.ts`). */
  { tur: 'sabit', kimlik: 'hesapla-fan', adres: { tr: '/tr/hesapla/oda-icin-fan', en: '/en/calculate/room-fan' } },
  { tur: 'sabit', kimlik: 'hesapla-perde', adres: { tr: '/tr/hesapla/hava-perdesi', en: '/en/calculate/air-curtain' } },
  { tur: 'sabit', kimlik: 'hesapla-jet', adres: { tr: '/tr/hesapla/jet-fan', en: '/en/calculate/jet-fan' } },
  { tur: 'sabit', kimlik: 'hesap-sec', adres: { tr: '/tr/auth/hesap-sec', en: '/en/auth/hesap-sec' } },
  { tur: 'sabit', kimlik: 'sepet-vazgec', adres: { tr: '/tr/sepet/vazgec', en: '/en/cart/unsubscribe' } },
  { tur: 'sabit', kimlik: 'teklif-iste-tesekkur', adres: { tr: '/tr/teklif-iste/tesekkurler', en: '/en/request-quote/thank-you' } },
]
