'use client'

import { createContext, type ReactNode, useContext, useState } from 'react'

import { adresiOku } from '@/lib/panel/liste/adres'
import type { HizliKimlik } from '@/lib/panel/teklifler/gorunum'
import type { TarihAraligi } from '@/lib/panel/teklifler/suzgec'

/**
 * Teklifler ekranının SÜZGEÇ DURUMU yuvası (STS-141): liste (`TeklifListesi`) süzgeçleri bellekte tutar, "CSV indir" düğmesi ise sayfa başlığındadır (başka dal).
 * İkisi bu yuvayı paylaşır: liste yazar, düğme TIKLANIRKEN okur ve taşınabilirlik durumuna abone olur. Arama metni müşteri adı olabilir: yalnız BELLEKTEDİR, adrese,
 * depoya ya da günlüğe yazılmaz; düğme onu yalnız sunucu eylemine parametre olarak verir (sunucuda uygulanır).
 *  - Yuva, sayfanın ADRES SORGUSUNDAN gelen başlangıç süzgeciyle kurulur (hızlı görünüm, tarih, kaynak, durum): liste henüz bağlanmamışken (iskelet) ya da okuma başarısızken
 *    bile düğme süzgeçsiz TÜM listeyi vermez; liste bağlanınca kendi değerini yazar (başlangıç değerleri listeninkiyle aynı kaynaktan gelir).
 *  - CSV'ye taşınamayan süzgeç (adreste `lk-s-<sütun>` ile gelen, durum dışı sütun) ekranda uygulanır ama dosyaya geçemez: `tasinamayan` iken düğme KAPALI kalır.
 * Sağlayıcı yoksa (tek başına düğme testi) yuva `null`dır ve düğme süzgeçsiz çağırır.
 */
export interface EkranSuzgeci {
  readonly hizli: HizliKimlik
  readonly tarih: TarihAraligi
  readonly site: boolean
  /** Durum süzgeci sütun KODU (`taslak`...); yoksa `''`. Doğrulama sunucudadır. */
  readonly durum: string
  /** Arama kutusundaki metin (kişisel veri olabilir; yalnız bellekte). */
  readonly q: string
}

export interface YuvaAni {
  readonly suzgec: EkranSuzgeci
  /** Ekranda uygulanan ama dosyaya geçemeyen süzgeç var mı (durum dışı sütun süzgeci). */
  readonly tasinamayan: boolean
}

export interface EkranSuzgeciYuvasi {
  /** Listenin hızlı görünüm / tarih / kaynak durumu. */
  readonly yazGorunum: (g: Pick<EkranSuzgeci, 'hizli' | 'tarih' | 'site'>) => void
  /** Liste kalıbının süzgeç sütunu değerleri (durum + öteki sütunlar) ve arama metni. */
  readonly yazListe: (l: { suzgec: Readonly<Record<string, string>>; q: string }) => void
  /** STS-154: ekranda yalnız ekrandaki süzgeç (sorumlu, kâr aralığı, alan seçiliyken arama) var mı. Sunucu bilmez; varken ekrandaki küme dosyaya taşınamaz (`tasinamayan`). */
  readonly yazEkranSuzgeci: (secili: boolean) => void
  /** Kararlı anlık görüntü: yalnız değer değişince yeni nesne. */
  readonly oku: () => YuvaAni
  readonly abone: (f: () => void) => () => void
}

export interface YuvaBaslangici {
  readonly hizli: HizliKimlik
  readonly tarih: TarihAraligi
  readonly site: boolean
  /** Sayfanın `lk-` sorgusu (başında `?` olmadan). */
  readonly sorgu: string
}

/** Süzgeç sütunu değerlerinden (durum ve öteki) CSV'ye giden durum kodu ve "taşınamayan var mı" bilgisi. */
export function suzgecOzeti(suzgec: Readonly<Record<string, string>>): { durum: string; tasinamayan: boolean } {
  return { durum: suzgec['durum'] ?? '', tasinamayan: Object.entries(suzgec).some(([sutun, deger]) => sutun !== 'durum' && deger !== '') }
}

/** Kapanım tabanlı küçük depo: iki parçalı durum, okuma tıklama anında, abonelik düğmenin kapalılığı için. */
export function yuvaKur(ilk: YuvaBaslangici): EkranSuzgeciYuvasi {
  const oz = suzgecOzeti(adresiOku(ilk.sorgu).suzgec)
  let gorunum: Pick<EkranSuzgeci, 'hizli' | 'tarih' | 'site'> = { hizli: ilk.hizli, tarih: ilk.tarih, site: ilk.site }
  let liste = { durum: oz.durum, q: '', tasinamayan: oz.tasinamayan }
  let ekranSuzgeciVar = false
  const aboneler = new Set<() => void>()
  const kur = (): YuvaAni => ({ suzgec: { ...gorunum, durum: liste.durum, q: liste.q }, tasinamayan: liste.tasinamayan || ekranSuzgeciVar })
  let an = kur()
  const yenile = (): void => {
    const yeni = kur()
    const ayni = yeni.tasinamayan === an.tasinamayan && (Object.keys(yeni.suzgec) as (keyof EkranSuzgeci)[]).every((k) => yeni.suzgec[k] === an.suzgec[k])
    if (ayni) return
    an = yeni
    for (const f of aboneler) f()
  }
  return {
    yazGorunum: (g) => {
      gorunum = g
      yenile()
    },
    yazListe: (l) => {
      const o = suzgecOzeti(l.suzgec)
      liste = { durum: o.durum, q: l.q, tasinamayan: o.tasinamayan }
      yenile()
    },
    yazEkranSuzgeci: (secili) => {
      ekranSuzgeciVar = secili
      yenile()
    },
    oku: () => an,
    abone: (f) => {
      aboneler.add(f)
      return () => {
        aboneler.delete(f)
      }
    },
  }
}

const Baglam = createContext<EkranSuzgeciYuvasi | null>(null)

export function EkranSuzgeciSaglayici({ ilk, children }: { ilk: YuvaBaslangici; children: ReactNode }) {
  const [yuva] = useState(() => yuvaKur(ilk))
  return <Baglam.Provider value={yuva}>{children}</Baglam.Provider>
}

/** Yuva ya da (sağlayıcı yoksa) `null`. */
export const useEkranSuzgeciYuvasi = (): EkranSuzgeciYuvasi | null => useContext(Baglam)
