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
 */
export const SITE_EKI_KAYITLARI: readonly RotaKaydi[] = [
  { tur: 'sabit', kimlik: 'sepet-vazgec', adres: { tr: '/tr/sepet/vazgec', en: '/en/cart/unsubscribe' } },
  { tur: 'sabit', kimlik: 'teklif-iste-tesekkur', adres: { tr: '/tr/teklif-iste/tesekkurler', en: '/en/request-quote/thank-you' } },
]
