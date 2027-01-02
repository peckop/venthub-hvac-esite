import type { ReactNode } from 'react'
import { AgacliSayfa } from '@/components/ds/navigation/AgacliSayfa'
import type { MobileTreeDugum } from '@/components/ds/navigation/MobileTree'
import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { kokGruplari, modelSayisiHaritasi } from '@/lib/katalog/sayfa/icerik'
import { BASLIK_ANAHTARLARI } from '@/lib/katalog/sayfa/metin'
import { LISTE_YUKLEYICILERI, MARKA_YUKLEYICILERI } from '@/lib/katalog/sayfa/yukleyiciler'
import { rotaAdresi } from '@/lib/rota'
import { agacDugumleri, agacMetni } from './urunler-koku'

/**
 * Ağaçlı ürün sayfası yerleşimi (URN-219 grup, URN-220 tür; prototip `urun-grubu` ve `urun-turu`): masaüstünde solda "Kategoriler"
 * ağacı (ürünler kökündekiyle AYNI düğümler ve kural, `urunler-koku.tsx`), sağda sayfa içeriği; telefonda ağaç yok (ortak `AgacliSayfa`).
 * Ağaç verisi ürünler kökünün önbellekli okumalarıdır (kategori ağacı, model sayıları, seriler, markalar): yeni okuma yok, hata yutulmaz
 * (sayfa önbelleğe girmez). Veri sayfada (`agacVerisi`) okunur, yerleşim senkron bileşendir (async bileşen testte çizilemez).
 */

export interface KategoriAgacVerisi {
  dugumler: MobileTreeDugum[]
  bulunulan: string
}

/** Sayfanın kanonik adresine denk gelen ağaç düğümü (grup, tür ya da seri); bulunamazsa null. */
function bulunanDugum(dugumler: readonly MobileTreeDugum[], adres: string): string | null {
  for (const dugum of dugumler) {
    if (dugum.href === adres) return dugum.id
    const alt = dugum.cocuklar === undefined ? null : bulunanDugum(dugum.cocuklar, adres)
    if (alt !== null) return alt
  }
  return null
}

/** Ağaç verisi: ürünler kökünün okumaları (önbellekli); okuma hatası fırlatılır. Ağaç kurulamazsa düğüm listesi boştur (içerik tam genişlik). */
export async function agacVerisi(dil: Dil, adres: string): Promise<KategoriAgacVerisi> {
  const [agac, sayimlar, seriler, markalar] = await Promise.all([
    LISTE_YUKLEYICILERI.kategoriAgaci(),
    LISTE_YUKLEYICILERI.modelSayilari(),
    MARKA_YUKLEYICILERI.seriler(),
    MARKA_YUKLEYICILERI.markalar(),
  ])
  const gruplar = kokGruplari(agac, dil, modelSayisiHaritasi(sayimlar), seriler, markalar)
  const dugumler = agacDugumleri(gruplar, { ad: sozluk(dil)[BASLIK_ANAHTARLARI.urunler], href: rotaAdresi('kok', 'urunler', dil) }) ?? []
  return { dugumler, bulunulan: bulunanDugum(dugumler, adres) ?? '' }
}

/** Ağaç verisi yoksa (ağaçsız türler) içerik olduğu gibi çizilir. */
export function KategoriAgacli({
  dil,
  veri,
  ilkDar,
  bolumAraligi,
  children,
}: {
  dil: Dil
  veri: KategoriAgacVerisi | null
  ilkDar?: boolean
  bolumAraligi?: 'blok' | 'dar'
  children: ReactNode
}) {
  if (veri === null) return <>{children}</>
  return (
    <AgacliSayfa dugumler={veri.dugumler} bulunulan={veri.bulunulan} metin={agacMetni(dil)} {...(ilkDar === undefined ? {} : { ilkDar })} {...(bolumAraligi === undefined ? {} : { bolumAraligi })}>
      {children}
    </AgacliSayfa>
  )
}
