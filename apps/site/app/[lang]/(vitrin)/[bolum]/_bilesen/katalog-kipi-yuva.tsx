import type { ReactElement } from 'react'
import type { Dil } from '@/lib/dil'
import { katalogModuHazirMi, katalogModuSayfalari } from '@/lib/katalog/icerik/katalog-modu'
import { KATALOG_DOSYASI, katalogKipiModelleri } from '@/lib/katalog/sayfa/katalog-kipi'
import { katalogKipiEtiketleri, katalogKipiMetni } from '@/lib/katalog/sayfa/katalog-kipi-metin'
import type { SeriModeli } from '@/lib/katalog/sayfa/seri-sayfasi'
import { KatalogKipi } from './katalog-kipi'

/**
 * Katalog modu giriş yuvası (URN-324, KM-1): SUNUCU tarafı. Her katalog sayfasında zemin görseli varken (`katalogModuHazirMi`) etkin düğme + görüntüleyici
 * çizilir; zemin eksikse (ya da veri dosyası bozuksa) hiçbir şey çizilmez. Veri dosyası burada yalnız sunucuda okunur (~220 KB, sayfa önbelleğe girer);
 * istemciye tıklanınca ayrı parça olarak iner.
 */
export async function katalogKipiHazirMi(dil: Dil): Promise<boolean> {
  return katalogModuHazirMi(await katalogModuSayfalari(KATALOG_DOSYASI, dil))
}

export interface KatalogKipiYuvaGirdisi {
  dil: Dil
  /** `katalogKipiHazirMi(dil)` sonucu; yanlışsa yuva boş kalır. */
  hazir: boolean
  /** Görüntüleyici başlığı (`katalogModu.baslik`); yoksa yuva boş kalır (başlıksız kip açılmaz). */
  baslik: string | undefined
  modeller: readonly SeriModeli[]
  sutunlar: readonly string[]
  /** Seri sayfasında serinin `[tablo, eğri]` sayfaları; ailede yok. */
  seriSayfalari?: { tablo: number; egri: number }
}

export function katalogKipiYuvasi({ dil, hazir, baslik, modeller, sutunlar, seriSayfalari }: KatalogKipiYuvaGirdisi): ReactElement | null {
  if (!hazir || baslik === undefined || baslik === '') return null
  const e = katalogKipiEtiketleri(dil)
  return (
    <KatalogKipi
      dil={dil}
      dugme={e.dugme}
      hata={e.hata}
      baslik={baslik}
      modeller={katalogKipiModelleri(modeller, sutunlar)}
      {...(seriSayfalari === undefined ? {} : { seriSayfalari: { ...seriSayfalari, tabloAd: e.tablo, egriAd: e.egri } })}
      metin={katalogKipiMetni(dil)}
    />
  )
}
