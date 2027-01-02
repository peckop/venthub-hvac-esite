import type { SayfaOkumaSiniri } from '@/lib/panel/liste/sayfa-oku-siniri'

/**
 * Panel ÖLÇÜM YOLU "çok istek" hâli (URN-438): `?cokistek=1` oran sınırı reddi iletisini ölçülebilir kılar. YALNIZ `(panel-olcum)` sayfaları okur (kapı önceden geçilmiş olmalı);
 * üretim sayfaları bu dosyayı İÇE ALMAZ. Sınırın gerçek sayacına ve kilidine dokunmaz: yalnız ret sonucunu veren sahte bir sınır/eylem verir, okuma ya da iz yazımı yoktur.
 */
export type OlcumAdresi = Record<string, string | string[] | undefined> | undefined

export function olcumCokIstek(ham: OlcumAdresi): boolean {
  const deger = ham?.cokistek
  return (Array.isArray(deger) ? deger[0] : deger) === '1'
}

/** Sayfa okuma sınırı yerine geçer: iş hiç çağrılmaz, sonuç hep `cok-istek`. */
export const olcumCokIstekSiniri: SayfaOkumaSiniri = async () => ({ durum: 'cok-istek' })
