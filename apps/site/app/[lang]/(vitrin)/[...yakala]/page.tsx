import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { VitrinBulunamadiGovdesi } from '../bulunamadi-sunucu'

/**
 * Yakalayıcı (TSR-157): vitrin altında hiçbir rotaya uymayan çok parçalı adresler (`/tr/a/b/c`) buraya düşer ve 404 verir.
 * Böylece istek `(vitrin)/not-found.tsx` sınırına, yani üst ve alt çubuklu 404 gövdesine ulaşır; yakalayıcı olmasa Next'in
 * İngilizce boş 404'ü gelirdi (kök düzen `[lang]` dinamik segmentte olduğundan kök `not-found` kurulamaz). Durum kodu 404 kalır.
 * Daha özel rotalar (`[bolum]`, `[bolum]/[slug]`, `arama`, `hesap`, `yasal`) önceliklidir; bu dosya onları etkilemez.
 * Sayfa hiçbir veri okumaz: model sayfalarının talep üzerine üretimi (URN-248) bu dosyayla değişmez.
 *
 * ALT-461 (sunucu HTML'inde h1): `notFound()` doğrudan sayfa düzeyinde fırlayınca Next 16.5.1 kabuğu `<html id="__next_error__">` boş belgesine
 * düşürür, gövde yalnız tarayıcıda çizilir (canlıda ve `next dev`te çıplak sayfada ölçüldü). Fırlatma `Suspense` içine alınır: sınır istemcide
 * yeniden çizilir (sınırın `not-found` gövdesi yine devreye girer), yedek olarak aynı 404 gövdesi ilk HTML'e basılır. Durum kodunu
 * Next'in statik üretim yolu 404 yapar (`htmlRendererErrorHandler`); dinamik yolda durumun 404 kaldığı canlıda `curl -I` ile doğrulanır.
 */
function Firlat(): never {
  notFound()
}

export default function Yakala() {
  return (
    <Suspense fallback={<VitrinBulunamadiGovdesi />}>
      <Firlat />
    </Suspense>
  )
}
