import type { ReactElement, ReactNode } from 'react'
import type { Dil } from '@/lib/dil'
import { katalogModuHazirMi, katalogModuSayfalari } from '@/lib/katalog/icerik/katalog-modu'
import { aileSayfasi } from '@/lib/katalog/sayfa/aile-sayfasi'
import { AILE_YUKLEYICILERI } from '@/lib/katalog/sayfa/aile-sayfasi-yukleyiciler'
import { katalogKipiModelleri, type KatalogKipiModeli } from '@/lib/katalog/sayfa/katalog-kipi'
import { katalogKipiEtiketleri, katalogKipiMetni } from '@/lib/katalog/sayfa/katalog-kipi-metin'
import type { SeriSayfasi } from '@/lib/katalog/sayfa/seri-sayfasi'
import { KatalogKipiDugmesi, KatalogKipiKabi, type KatalogKipiKabiProps } from './katalog-kipi'

/**
 * Katalog modu giriş yuvası (URN-324, KM-1): SUNUCU tarafı. Her katalog sayfasında zemin görseli varken (`katalogModuHazirMi`) etkin düğme + sayfa
 * gövdesinin yerini alan görüntüleyici çizilir; zemin eksikse (ya da veri dosyası bozuksa) hiçbir şey çizilmez. Katalog veri dosyası burada yalnız
 * sunucuda okunur (~220 KB, sayfa önbelleğe girer); istemciye tıklanınca ayrı parça olarak iner.
 */
export async function katalogKipiHazirMi(katalog: string, dil: Dil): Promise<boolean> {
  return katalogModuHazirMi(await katalogModuSayfalari(katalog, dil))
}

/**
 * Seri sayfasında eşleme havuzu ailenin BÜTÜN serileridir (prototip `Aile.dc.html` 128: `T = concat(Object.values(S))`): görüntüleyici 17 sayfanın hepsinde
 * gezer, başka serinin sayfasındaki "LINEO 100" yazısı o serinin modeline gitmeli, bu serinin "en az fazla sözcüklü" modeline değil. Alt seri sayfaları
 * aile sayfasıyla AYNI önbellekli yükleyicilerden gelir. Aile okunamazsa `undefined`: çağıran serinin kendi modellerine düşer.
 */
export async function katalogSeriHavuzu(dil: Dil, veri: Pick<SeriSayfasi, 'ustAile' | 'modeller' | 'sutunlar'>): Promise<KatalogKipiModeli[] | undefined> {
  // Üst ailesi olmayan tek seri (katalog modu `seri_kaydi.katalogModu`'dan gelir, OPS kararı 24 Aralık): havuz serinin kendi modelleridir; ailesi
  // olmadığı için "ailenin bütün serileri" yoktur ve görüntüleyicinin atlayacağı başka seri sayfası da yoktur.
  if (veri.ustAile === null) {
    const kendi = katalogKipiModelleri(veri.modeller, veri.sutunlar)
    return kendi.length === 0 ? undefined : kendi
  }
  const adres = veri.ustAile?.href
  const slug = adres?.split('/').filter((p) => p !== '').pop()
  if (adres === undefined || slug === undefined) return undefined
  try {
    const aile = await aileSayfasi(slug, adres, dil, AILE_YUKLEYICILERI)
    if (aile === null) return undefined
    const tekil = new Map<string, KatalogKipiModeli>()
    for (const d of aile.detay) for (const m of katalogKipiModelleri(d.modeller, d.sutunlar)) tekil.set(m.sku, m)
    return tekil.size === 0 ? undefined : [...tekil.values()]
  } catch {
    return undefined
  }
}

export interface KatalogKipiYuvaGirdisi {
  dil: Dil
  /** `katalogKipiHazirMi(dil)` sonucu; yanlışsa yuva boş kalır. */
  hazir: boolean
  /** Katalog adı (`katalogModu.katalog`): görüntüleyici bu ada ait veri dosyasını yükler. */
  katalog: string
  /** Görüntüleyici başlığı (`katalogModu.baslik`); yoksa yuva boş kalır (başlıksız kip açılmaz). */
  baslik: string | undefined
  /** Eşleme havuzu (model + görünür özet). */
  modeller: readonly KatalogKipiModeli[]
  /** Seri sayfasında serinin `[tablo, eğri]` sayfaları; ailede yok. */
  seriSayfalari?: { tablo: number; egri: number | null; sonraki: number | null }
  /** Aile sayfasında seri dizinine göre serilerin `[tablo, eğri]` sayfaları (seçili seriye göre açılış ve şerit; eşlemesi olmayan seri `null`). */
  seriSecimi?: ReadonlyArray<{ tablo: number; egri: number | null; sonraki: number | null } | null>
}

export interface KatalogKipiYuvasi {
  /** Kabın girdileri (görüntüleyici durumu + veri). */
  kabi: Omit<KatalogKipiKabiProps, 'children'>
  /** Kapağa konacak giriş düğmesi. */
  dugme: ReactElement
}

export function katalogKipiHazirla({ dil, hazir, katalog, baslik, modeller, seriSayfalari, seriSecimi }: KatalogKipiYuvaGirdisi): KatalogKipiYuvasi | null {
  if (!hazir || baslik === undefined || baslik === '') return null
  const e = katalogKipiEtiketleri(dil)
  return {
    kabi: {
      dil,
      katalog,
      hata: e.hata,
      baslik,
      modeller,
      ...(seriSayfalari === undefined ? {} : { seriSayfalari: { ...seriSayfalari, tabloAd: e.tablo, egriAd: e.egri } }),
      ...(seriSecimi === undefined ? {} : { seriSecimi: { sayfalar: seriSecimi, tabloAd: e.tablo, egriAd: e.egri } }),
      metin: katalogKipiMetni(dil),
    },
    dugme: <KatalogKipiDugmesi dugme={e.dugme} />,
  }
}

/** Sayfa gövdesini sarar: yuva yoksa gövde olduğu gibi çizilir. */
export function KatalogKipiSar({ yuva, children }: { yuva: KatalogKipiYuvasi | null; children: ReactNode }) {
  return yuva === null ? <>{children}</> : <KatalogKipiKabi {...yuva.kabi}>{children}</KatalogKipiKabi>
}
