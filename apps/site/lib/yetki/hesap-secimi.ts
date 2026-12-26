import { hesapBul, hesapHedefi, hesapSecAdresi, type HesapSatiri } from './hesap-listesi'
import type { HesapOkumaSonucu } from './hesap-okuma'

/**
 * Hesap seçimi kararı (ALT-471; şartname §2 madde 2, §3, §4). Sunucu eylemi (`app/[lang]/(vitrin)/auth/hesap-sec/eylem.ts`) yalnız çerez ve
 * yönlendirme bağını kurar; kural burada, DI ile ve çerezsiz test edilir.
 *
 * Seçim istemcinin gönderdiği ANAHTAR'dır ve hiçbir şey kanıtlamaz: her istekte liste sunucuda yeniden okunur (`listeOku`) ve anahtar bu listede
 * aranır. Listede olmayan anahtar (elle yazılmış, başka kullanıcıya ait, bayat) `gecersiz` döner; liste okunamazsa `sunucu` döner ve hiçbir
 * hesaba gidilmez (varsayılan Hesabım'a düşme yok). Oturum yoksa `oturumsuz` (eylem girişe yönlendirir).
 */

export interface HesapSecimiBagimliliklari {
  /** Listeyi bu istekte yeniden okur (`girisHesapListesi`). */
  readonly listeOku: () => Promise<HesapOkumaSonucu>
  /** `vh-hesap` ipucunu yazar (yalnız ipucu; yetki vermez). */
  readonly ipucuYaz: (kimlikId: string, hesap: HesapSatiri) => void
  readonly dil: 'tr' | 'en'
}

export type HesapSecimiSonucu =
  | { readonly tur: 'yonlendir'; readonly hedef: string }
  | { readonly tur: 'oturumsuz' }
  | { readonly tur: 'gecersiz' }
  | { readonly tur: 'sunucu' }

export async function hesapSecimiYap(secim: string | null, next: string | null, bag: HesapSecimiBagimliliklari): Promise<HesapSecimiSonucu> {
  let liste: HesapOkumaSonucu
  try {
    liste = await bag.listeOku()
  } catch {
    return { tur: 'sunucu' }
  }
  if (liste.tur === 'oturumsuz') return { tur: 'oturumsuz' }
  if (liste.tur !== 'tamam' || liste.hesaplar.length === 0) return { tur: 'sunucu' }
  const hesap = hesapBul(liste.hesaplar, secim)
  if (hesap === null) return { tur: 'gecersiz' }
  bag.ipucuYaz(liste.kimlikId, hesap)
  return { tur: 'yonlendir', hedef: hesapHedefi(hesap, bag.dil, next) }
}

/** Seçim sayfasına geri dönüş adresi (hata kodu sabit, kullanıcıdan alınmaz). */
export function hesapSecHataAdresi(dil: 'tr' | 'en', next: string | null, kod: 'gecersiz' | 'sunucu'): string {
  const temel = hesapSecAdresi(dil, next)
  return `${temel}${temel.includes('?') ? '&' : '?'}hata=${kod}`
}
