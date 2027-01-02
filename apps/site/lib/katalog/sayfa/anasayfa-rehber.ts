import type { Dil } from '@/lib/dil'
import type { KatalogAile, KatalogRehber, KatalogRehberAile } from '@/lib/services/katalog/tipler'
import { adresYedekli, kokAdresi } from './anasayfa-adres'
import type { AnaSayfaYukleyicileri } from './anasayfa-yukle'
import { dilAdi } from './icerik'

/**
 * Ana sayfa Bilgi Merkezi bölümü (URN-212 D4). Prototip: `AnaSayfa.dc.html` satır 24 ve 201-204, `bilgi-merkezi-one-cikan.json`,
 * `katalog.js` `rehberGorsel`. Metin veritabanındandır (`icerik_yazi`); bir dilde başlığı ya da özeti eksik yazı o dilde çizilmez, hiç
 * kalmazsa bölüm çizilmez (bugün EN metni yok, EN sayfada bölüm yoktur).
 */

/**
 * Öne çıkan rehberler ve sırası, prototipin seçimi (`bilgi-merkezi-one-cikan.json`). Tabloda "öne çıkar" alanı yoktur, bu yüzden seçim
 * burada sabittir; yayında olmayan kod atlanır.
 */
export const ONE_CIKAN_REHBERLER = ['isi-geri-kazanim-cihazi-nedir', 'sessiz-fan-secimi', 'radyal-aksiyel-fan-secimi'] as const

export interface RehberKarti {
  id: string
  /** Konu kodu (`icerik_yazi.raf`); görünen adı sözlüktedir. */
  raf: string | null
  ad: string
  ozet: string
  gorsel?: string
  /** Yazı sayfası; her zaman vardır (`adresYedekli`). */
  href: string
}

/**
 * Yazının kart fotoğrafı kendi serilerindendir: seri kapağı, yoksa serinin ilk fotoğraflı modelinin fotoğrafı. Aynı fotoğraf iki kartta
 * olmasın diye kullanılmamış ilk fotoğraf alınır, hepsi kullanılmışsa ilki. Serisi ya da fotoğrafı olmayan yazıda fotoğraf yoktur.
 */
export type FotografYukleyicileri = Pick<AnaSayfaYukleyicileri, 'aileModelleri' | 'modelGorselleri'>

async function seriFotografi(
  aile: KatalogAile,
  y: FotografYukleyicileri,
  fotografli: ReadonlySet<string>,
): Promise<string | null> {
  const kapak = aile.kapak_gorsel_yol?.trim() ?? ''
  if (kapak !== '') return kapak
  const model = (await y.aileModelleri(aile.id)).find((m) => fotografli.has(m.id))
  if (model === undefined) return null
  const gorsel = (await y.modelGorselleri(model.id)).find((g) => g.yol.trim() !== '')
  return gorsel === undefined ? null : gorsel.yol.trim()
}

/** Yazı kimliği → yazının serileri, `sira` sırasıyla (`icerik_yazi_aile`). */
export function yaziSerileriHaritasi(baglar: readonly KatalogRehberAile[]): Map<string, KatalogRehberAile[]> {
  const baglarByYazi = new Map<string, KatalogRehberAile[]>()
  for (const bag of [...baglar].sort((a, b) => a.sira - b.sira)) {
    const liste = baglarByYazi.get(bag.yazi_id)
    if (liste === undefined) baglarByYazi.set(bag.yazi_id, [bag])
    else liste.push(bag)
  }
  return baglarByYazi
}

/**
 * Yazı kartı fotoğrafları (ana sayfa şeridi ve Bilgi Merkezi listesi ortak): YAZILAR verilen sırayla dolaşılır; her yazının fotoğrafı kendi serilerinden,
 * önceki kartlarda KULLANILMAMIŞ ilk fotoğraftır, hepsi kullanılmışsa ilkidir (Recep 11-21: aynı seri her kartta çıkmasın). Serisi ya da fotoğrafı olmayan yazı
 * sonuçta YOKTUR (kart fotoğrafsız çizilir; fotoğraf uydurulmaz). Anahtar yazı kimliğidir (`icerik_yazi.id`).
 */
export async function yaziFotograflari(
  yaziKimlikleri: readonly string[],
  baglar: readonly KatalogRehberAile[],
  seriler: readonly KatalogAile[],
  y: FotografYukleyicileri,
  fotografli: ReadonlySet<string>,
): Promise<Map<string, string>> {
  const seriById = new Map<string, KatalogAile>(seriler.map((seri) => [seri.id, seri] as const))
  const baglarByYazi = yaziSerileriHaritasi(baglar)
  const sonuc = new Map<string, string>()
  const kullanilan = new Set<string>()
  for (const yaziId of yaziKimlikleri) {
    const fotolar: string[] = []
    for (const bag of baglarByYazi.get(yaziId) ?? []) {
      const seri = seriById.get(bag.aile_id)
      if (seri === undefined) continue
      const foto = await seriFotografi(seri, y, fotografli)
      if (foto === null) continue
      fotolar.push(foto)
      if (!kullanilan.has(foto)) break
    }
    const gorsel = fotolar.find((f) => !kullanilan.has(f)) ?? fotolar[0]
    if (gorsel !== undefined) {
      sonuc.set(yaziId, gorsel)
      kullanilan.add(gorsel)
    }
  }
  return sonuc
}

export async function rehberVerisi(dil: Dil, y: AnaSayfaYukleyicileri, fotografli: ReadonlySet<string>): Promise<RehberKarti[]> {
  const [yazilar, baglar, seriler] = await Promise.all([y.rehberListesi(), y.rehberAileBaglari(), y.yayindakiSeriler()])
  const yaziByKod = new Map<string, KatalogRehber>(yazilar.map((yazi) => [yazi.kod, yazi] as const))

  const secilen: Array<{ yazi: KatalogRehber; ad: string; ozet: string }> = []
  for (const kod of ONE_CIKAN_REHBERLER) {
    const yazi = yaziByKod.get(kod)
    if (yazi === undefined) continue
    const ad = dilAdi(yazi.baslik_tr, yazi.baslik_en, dil)
    const ozet = dilAdi(yazi.kart_ozeti_tr, yazi.kart_ozeti_en, dil)
    if (ad === null || ozet === null) continue
    secilen.push({ yazi, ad, ozet })
  }
  const fotograflar = await yaziFotograflari(secilen.map((s) => s.yazi.id), baglar, seriler, y, fotografli)

  return secilen.map(({ yazi, ad, ozet }) => {
    // Kart bağlantısız çizilmez (URN-262 AN-67/74): yazının sayfası (tablo; o dilde slug yoksa öbür dildeki adres), kayıt hiç yoksa Bilgi Merkezi kökü.
    const href = adresYedekli('rehber', yazi.kod, dil) ?? kokAdresi('bilgi-merkezi', dil)
    const kart: RehberKarti = { id: yazi.kod, raf: yazi.raf, ad, ozet, href }
    const gorsel = fotograflar.get(yazi.id)
    if (gorsel !== undefined) kart.gorsel = gorsel
    return kart
  })
}
