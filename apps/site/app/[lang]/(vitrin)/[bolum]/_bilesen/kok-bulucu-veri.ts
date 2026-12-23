import type { Dil } from '@/lib/dil'
import { grupIcerigi, type GrupIcerigi } from '@/lib/katalog/sayfa/grup'
import { kokBulucuPaketi, type KokBulucuPaketi } from '@/lib/katalog/sayfa/kok-bulucu'
import type { KokGrubu } from '@/lib/katalog/sayfa/icerik'
import { GRUP_YUKLEYICILERI } from '@/lib/katalog/sayfa/grup-yukleyiciler'
import { rotaAdresi } from '@/lib/rota'

/**
 * Ürünler kökü ürün bulucusunun SUNUCU verisi (URN-314, UK-9): her grubun içeriği (`grupIcerigi`, ürünler kökü ve grup sayfasıyla ortak önbellekli okumalar)
 * tek birleşik pakete toplanır; sonuç bölümlerinin (ürün kartı, tür kartı) düz verisi de buradan çıkar. Okuma hatası fırlatılır (sayfa önbelleğe
 * girmez); bulucu paketi kurulamazsa `null` (bölüm çizilmez, yalnız grup kartları kalır). Yeni okuma yok.
 */

/** Seçime uyan ürün kartının düz verisi (istemci ucuna gider; `ProductCard` girdisi). */
export interface KokUrunu {
  sku: string
  ad: string
  seri: string
  tur: string
  href?: string
  marka?: string
  gorsel?: string
  adlar: { tr: string | null; en: string | null }
  adresler: { tr: string | null; en: string | null }
}

export interface KokTurKarti {
  id: string
  ad: string
  grupId: string
  href?: string
  foto?: string
}

export interface KokBulucuSayfaVerisi {
  bulucu: KokBulucuPaketi
  urunler: KokUrunu[]
  turler: KokTurKarti[]
}

export async function kokBulucuVerisi(dil: Dil, gruplar: readonly KokGrubu[]): Promise<KokBulucuSayfaVerisi | null> {
  const y = GRUP_YUKLEYICILERI
  const modelli = gruplar.filter((g) => g.modelSayisi > 0)
  const [veri, ...icerikler] = await Promise.all([y.bulucuVerisi(), ...modelli.map((g) => grupIcerigi(g.slug, dil, y))])
  const dolu = icerikler.filter((i): i is GrupIcerigi => i !== null)
  // Grup içeriği ↔ kök grubu (E4): alt kategorisi olmayan grupta tür kartının adresi yoktur; kart grup sayfasına gider (tıklayınca bir şey olmaması yok).
  const grupAdresi = new Map(icerikler.flatMap((i, n) => (i === null ? [] : [[i.id, modelli[n]?.href] as const])))
  // Süzülemeyen hızlı seçimin hedefi rota tablosundan; çözülemezse ürünler kökü (düğme sessiz kalmaz): grup sayfasıyla aynı kural.
  const yedek = rotaAdresi('kok', 'urunler', dil)
  const bulucu = kokBulucuPaketi(dolu, veri, dil, (tur, kimlik) => rotaAdresi(tur, kimlik, dil) ?? yedek)
  if (bulucu === null) return null
  const urunler = dolu.flatMap((g) =>
    g.modeller.map((m): KokUrunu => ({
      sku: m.sku,
      ad: m.ad,
      seri: m.seri,
      tur: m.tur,
      adlar: m.adlar,
      adresler: m.adresler,
      ...(m.href === undefined ? {} : { href: m.href }),
      ...(m.marka === undefined ? {} : { marka: m.marka }),
      ...(m.gorsel === undefined ? {} : { gorsel: m.gorsel }),
    })),
  )
  const turler = dolu.flatMap((g) =>
    g.turler.map((t): KokTurKarti => {
      const href = t.href ?? grupAdresi.get(g.id)
      return { id: t.id, ad: t.ad, grupId: g.id, ...(href === undefined ? {} : { href }), ...(t.foto === undefined ? {} : { foto: t.foto }) }
    }),
  )
  return { bulucu, urunler, turler }
}
