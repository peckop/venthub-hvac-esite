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
async function seriFotografi(
  aile: KatalogAile,
  y: AnaSayfaYukleyicileri,
  fotografli: ReadonlySet<string>,
): Promise<string | null> {
  const kapak = aile.kapak_gorsel_yol?.trim() ?? ''
  if (kapak !== '') return kapak
  const model = (await y.aileModelleri(aile.id)).find((m) => fotografli.has(m.id))
  if (model === undefined) return null
  const gorsel = (await y.modelGorselleri(model.id)).find((g) => g.yol.trim() !== '')
  return gorsel === undefined ? null : gorsel.yol.trim()
}

export async function rehberVerisi(dil: Dil, y: AnaSayfaYukleyicileri, fotografli: ReadonlySet<string>): Promise<RehberKarti[]> {
  const [yazilar, baglar, seriler] = await Promise.all([y.rehberListesi(), y.rehberAileBaglari(), y.yayindakiSeriler()])
  const yaziByKod = new Map<string, KatalogRehber>(yazilar.map((yazi) => [yazi.kod, yazi] as const))
  const seriById = new Map<string, KatalogAile>(seriler.map((seri) => [seri.id, seri] as const))
  const baglarByYazi = new Map<string, KatalogRehberAile[]>()
  for (const bag of [...baglar].sort((a, b) => a.sira - b.sira)) {
    const liste = baglarByYazi.get(bag.yazi_id)
    if (liste === undefined) baglarByYazi.set(bag.yazi_id, [bag])
    else liste.push(bag)
  }

  const kartlar: RehberKarti[] = []
  const kullanilan = new Set<string>()
  for (const kod of ONE_CIKAN_REHBERLER) {
    const yazi = yaziByKod.get(kod)
    if (yazi === undefined) continue
    const ad = dilAdi(yazi.baslik_tr, yazi.baslik_en, dil)
    const ozet = dilAdi(yazi.kart_ozeti_tr, yazi.kart_ozeti_en, dil)
    if (ad === null || ozet === null) continue

    const fotolar: string[] = []
    for (const bag of baglarByYazi.get(yazi.id) ?? []) {
      const seri = seriById.get(bag.aile_id)
      if (seri === undefined) continue
      const foto = await seriFotografi(seri, y, fotografli)
      if (foto === null) continue
      fotolar.push(foto)
      if (!kullanilan.has(foto)) break
    }
    const gorsel = fotolar.find((f) => !kullanilan.has(f)) ?? fotolar[0]

    // Kart bağlantısız çizilmez (URN-262 AN-67/74): yazının sayfası (tablo; o dilde slug yoksa öbür dildeki adres), kayıt hiç yoksa Bilgi Merkezi kökü.
    const href = adresYedekli('rehber', yazi.kod, dil) ?? kokAdresi('bilgi-merkezi', dil)
    const kart: RehberKarti = { id: yazi.kod, raf: yazi.raf, ad, ozet, href }
    if (gorsel !== undefined) {
      kart.gorsel = gorsel
      kullanilan.add(gorsel)
    }
    kartlar.push(kart)
  }
  return kartlar
}
