import { notFound } from 'next/navigation'

/**
 * Yakalayıcı (TSR-157): vitrin altında hiçbir rotaya uymayan çok parçalı adresler (`/tr/a/b/c`) buraya düşer ve 404 verir.
 * Böylece istek `(vitrin)/not-found.tsx` sınırına, yani üst ve alt çubuklu 404 gövdesine ulaşır; yakalayıcı olmasa Next'in
 * İngilizce boş 404'ü gelirdi (kök düzen `[lang]` dinamik segmentte olduğundan kök `not-found` kurulamaz). Durum kodu 404 kalır.
 * Daha özel rotalar (`[bolum]`, `[bolum]/[slug]`, `arama`, `hesap`, `yasal`) önceliklidir; bu dosya onları etkilemez.
 * Sayfa hiçbir veri okumaz: model sayfalarının talep üzerine üretimi (URN-248) bu dosyayla değişmez.
 */
export default function Yakala(): never {
  notFound()
}
