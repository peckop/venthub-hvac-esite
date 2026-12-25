import { DILLER, type Dil } from '@/lib/dil'
import { ACIKLAMA_SINIRI, BASLIK_SINIRI, type DilDegeri, type SeoBolumu, type SeoDurumu } from './tipler'

/**
 * Sekme başlığı: kök düzenin şablonu `%s | <marka>` (app/[lang]/layout.tsx `generateMetadata`). Sayfa kendi başlığını verir, tarayıcıya
 * ve arama motoruna giden metin marka ekiyle birliktedir; uzunluk (60) bu tam metinden ölçülür.
 */
export function sekmeBasligi(baslik: string, marka: string): string {
  return `${baslik} | ${marka}`
}

const bos = (): DilDegeri => ({ tr: null, en: null })

/** Her dilin değerini ayrı hesaplar; `uret(dil)` `null` verirse o dil `null` kalır. */
export function dilDegeri(uret: (dil: Dil) => string | null): DilDegeri {
  const sonuc: Record<Dil, string | null> = { ...bos() }
  for (const dil of DILLER) sonuc[dil] = uret(dil)
  return sonuc
}

/** Karakter sayısı: UTF-16 birimi değil kod noktası (Türkçe karakterler ve `İ` tek karakterdir; `length` ile aynıdır, emoji gibi çift birimliler tek sayılır). */
export function karakterSayisi(metin: string): number {
  return [...metin].length
}

/** SS-7: sayfanın bugün ürettiği başlık 60 ya da açıklama 160 karakteri aşıyorsa `uzun` (TR ya da EN), yoksa `varsayilan`. */
export function durumBul(baslik: DilDegeri, aciklama: DilDegeri): SeoDurumu {
  for (const dil of DILLER) {
    const b = baslik[dil]
    const a = aciklama[dil]
    if (b !== null && karakterSayisi(b) > BASLIK_SINIRI) return 'uzun'
    if (a !== null && karakterSayisi(a) > ACIKLAMA_SINIRI) return 'uzun'
  }
  return 'varsayilan'
}

/** SS-2: `?bolum=yonlendirme` dışındaki her değer (yok, boş, bilinmeyen, dizi) `seo`'ya düşer. */
export function bolumCoz(ham: string | readonly string[] | undefined): SeoBolumu {
  const ilk = typeof ham === 'string' ? ham : ham?.[0]
  return ilk === 'yonlendirme' ? 'yonlendirme' : 'seo'
}
