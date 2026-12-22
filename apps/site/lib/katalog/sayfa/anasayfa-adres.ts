import type { Dil } from '@/lib/dil'
import { BOLUMLER, rotaAdresi, type BolumKimligi, type RotaTuru } from '@/lib/rota'
import { SAYFA_BOLUMLERI } from './bolum'
import { sayfaYolu } from './cozum'
import { urunlerAdresi } from './icerik'

/**
 * Ana sayfanın bağlantı adresleri (URN-262, AN-45/56/63/67/74). Karar (OPS 22 Aralık): prototipte olan bağlantı hedefi çözülmediği için
 * SESSİZCE düşmez; "Tümü →", "Tüm markalar →", "Tüm rehberler →" ve rehber kartı her zaman çizilir, hedef prototipteki sayfadır. Sayfa
 * önizlemede yoksa 404 kabul edilir (`#` yazılmaz). Adresler yalnız rota modülünden gelir (elle dil öneki ya da bölüm adı yazılmaz).
 *
 * Sıra: (1) bu dilin tablo adresi; (2) kaydın öbür dildeki adresi (kayıt var, o dilde sayfa yok: ör. 18 rehber yazısının EN adresi yok);
 * (3) çağıranın verdiği bölüm kökü. Hiçbiri yoksa `null`.
 */
const digerDil = (dil: Dil): Dil => (dil === 'tr' ? 'en' : 'tr')

/** Kaydın bu dildeki adresi; yoksa öbür dildeki adresi (sayfa o dilde yoksa yine de bir hedefe gider). Kayıt hiç yoksa `null`. */
export function adresYedekli(tur: RotaTuru, kimlik: string, dil: Dil): string | null {
  return rotaAdresi(tur, kimlik, dil) ?? rotaAdresi(tur, kimlik, digerDil(dil))
}

/** Bölüm kökü (`/tr/markalar`): tabloda varsa tablodan, yoksa kural modülünün bölüm adıyla. Her zaman bir adres verir. */
export function kokAdresi(bolum: BolumKimligi, dil: Dil): string {
  return rotaAdresi('kok', bolum, dil) ?? ['', dil, BOLUMLER[bolum][dil]].join('/')
}

/** Ürünler bölümü kimliği (`bolum.ts` listesinin ilki): bölüm adı burada dize olarak yazılmaz (kaynak bekçisi). */
const URUNLER_BOLUMU: BolumKimligi = SAYFA_BOLUMLERI[0]

/** Uygulama alanları bölümü kimliği (`bolum.ts` listesinin ikincisi): mahal sayfası adres yedeği (`anasayfa-mahal.ts`). */
export const UYGULAMA_ALANLARI_BOLUMU: BolumKimligi = SAYFA_BOLUMLERI[1]

/** Markalar bölümü kimliği (`bolum.ts` listesinin üçüncüsü): marka karosunun yedek bağlantısı Markalar köküdür (`anasayfa.ts`, AN-83). */
export const MARKALAR_BOLUMU: BolumKimligi = SAYFA_BOLUMLERI[2]

/**
 * Kategori şeridinin "Tümü →" hedefi: tablo çözerse o adres; çözmezse slug'dan kurulan adres (sayfa yoksa 404 kabul); slug da yoksa
 * Ürünler kökü. Her zaman bir adres verir.
 */
export function kategoriAdresiYedekli(dil: Dil, slug: string | null, turler: readonly RotaTuru[]): string {
  const tablodan = urunlerAdresi(dil, slug, turler)
  if (tablodan !== undefined) return tablodan
  const temiz = slug?.trim() ?? ''
  return temiz === '' ? kokAdresi(URUNLER_BOLUMU, dil) : sayfaYolu(dil, BOLUMLER[URUNLER_BOLUMU][dil], temiz)
}
