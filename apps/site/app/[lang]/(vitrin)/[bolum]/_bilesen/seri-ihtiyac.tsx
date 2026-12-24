'use client'

import { useSearchParams } from 'next/navigation'
import React from 'react'
import { ihtiyacOku } from '@/lib/katalog/sayfa/grup-istemci'
import type { PerformanceOneri } from '@/components/ds/product/Performance'
import { egriModeliSec, seriBuyuguBul, type SeriEgriAdayi } from '@/lib/katalog/sayfa/seri-egri-oneri'
import { ModelEgri, type ModelEgriProps } from './model-egri'

/**
 * Seri sayfasının ortak çalışma noktası durumu (URN-278, SR-37): "Fan performansı" bölümüne girilen debi ve basınç, "Modeller" listesinin
 * ihtiyaç süzmesini (DS `ModelList` `ihtiyac`) besler. İki bileşen sayfada ayrı bölümlerdir ve arada başka bölümler vardır; bu yüzden durum
 * ortak üst bileşendedir. Sağlayıcı yalnız bağlam taşır (DOM üretmez, sayfa düzenini değiştirmez) ve sunucu bileşeni çocuklarını aynen geçirir:
 * sayfa statik kalır, `searchParams` okunmaz (kural 5). Durum yalnız istemcide, kullanıcı giriş yapınca oluşur; başlangıç boştur (SSR'da süzme yok).
 */

export interface SeriIhtiyaci {
  debi: number | null
  basinc: number | null
}

interface SeriIhtiyacBaglami {
  ihtiyac: SeriIhtiyaci
  koy: (v: SeriIhtiyaci) => void
  /** Seri içi öneri adayları (eğrisi olan modeller): "Modeller" listesi KENDİ verisinden kaydeder, eğriler sayfa yanıtında ikinci kez taşınmaz. */
  adaylar: readonly SeriEgriAdayi[]
  adayKaydet: (a: readonly SeriEgriAdayi[]) => void
}

const BOS: SeriIhtiyaci = { debi: null, basinc: null }
const SeriIhtiyacBaglam = React.createContext<SeriIhtiyacBaglami | null>(null)

export function SeriIhtiyacSaglayici({ children }: { children: React.ReactNode }) {
  const [ihtiyac, koy] = React.useState<SeriIhtiyaci>(BOS)
  const [adaylar, adayKaydet] = React.useState<readonly SeriEgriAdayi[]>([])
  const deger = React.useMemo(() => ({ ihtiyac, koy, adaylar, adayKaydet }), [ihtiyac, adaylar])
  return (
    <SeriIhtiyacBaglam.Provider value={deger}>
      {/* AL-31: adresten gelen ihtiyaç (`?ihtD=&ihtP=`) yalnız bu uçta okunur ve kendi Suspense'indedir (kural 5); sayfa statik kalır. */}
      <React.Suspense fallback={null}>
        <AdresIhtiyaci koy={koy} />
      </React.Suspense>
      {children}
    </SeriIhtiyacBaglam.Provider>
  )
}

/**
 * Adres sorgusundan başlangıç ihtiyacı (AL-31, prototip `Aile?seri=lineo&ihtD=500&ihtP=100`): geçerliyse ortak duruma bir kez yazılır, sonra
 * kullanıcı girişi ve "Seçimi kaldır" durumu yönetir. Sayı biçimi ve üst sınır `ihtiyacOku`da denetlenir (sorgu dışarıdan gelir); geçersiz sorgu yok sayılır.
 */
function AdresIhtiyaci({ koy }: { koy: (v: SeriIhtiyaci) => void }) {
  const sorgu = useSearchParams()
  const ihtD = sorgu?.get('ihtD') ?? null
  const ihtP = sorgu?.get('ihtP') ?? null
  React.useEffect(() => {
    const deger = ihtiyacOku(ihtD, ihtP)
    if (deger !== null) koy({ debi: deger.debi, basinc: deger.basinc })
  }, [ihtD, ihtP, koy])
  return null
}

/** Sağlayıcı yoksa (tek başına çizilen liste) ihtiyaç yoktur ve yazılamaz. */
export function useSeriIhtiyac(): SeriIhtiyacBaglami | null {
  return React.useContext(SeriIhtiyacBaglam)
}

/** Seri sayfasının "Fan performansı" gövdesi: DS `Performance` çalışma noktasını ortak duruma yazar ve oradan okur. */
/** Seride yeten büyük modele gider: seri sayfasında model seçici yoktur (SR-65), öneri o modelin sayfasını açar. */
function oneriyeGit(href: string | undefined): (() => void) | undefined {
  return href === undefined ? undefined : () => window.location.assign(href)
}

/**
 * Grafikteki model (URN-286, prototip `Aile.dc.html:124`): çalışma noktası girilmemişse varsayılan model; girilmişse eğrili modellerden yetenlerin en küçüğü,
 * hiçbiri yetmiyorsa en büyük model. Girdi kırpılmaz: yazılan değer olduğu gibi kalır, model değişir.
 */
export function useSeriEgriModeli(): SeriEgriAdayi | null {
  const baglam = useSeriIhtiyac()
  if (baglam === null) return null
  return egriModeliSec(baglam.adaylar, baglam.ihtiyac.debi, baglam.ihtiyac.basinc)
}

/** "Fan performansı" başlığının altındaki model etiketi: grafikteki modelle birlikte değişir; seçilen yoksa sunucunun verdiği varsayılan ad. */
export function SeriEgriEtiketi({ varsayilanAd }: { varsayilanAd: string }) {
  return <>{useSeriEgriModeli()?.ad ?? varsayilanAd}</>
}

export function SeriEgri({ gorunenSku, kademeler, cap, ...props }: Omit<ModelEgriProps, 'ihtiyac' | 'onIhtiyac' | 'seriBuyugu'> & { gorunenSku: string }) {
  const baglam = useSeriIhtiyac()
  const adaylar = baglam?.adaylar
  const secilen = useSeriEgriModeli()
  const model = secilen ?? { sku: gorunenSku, cap, kademeler }
  const seriBuyugu = React.useCallback((debi: number, basinc: number): PerformanceOneri | null => {
    const o = seriBuyuguBul(adaylar ?? [], model.sku, debi, basinc)
    if (o === null) return null
    const git = oneriyeGit(o.href)
    return { ad: o.ad, kademe: o.kademe, ...(git === undefined ? {} : { onSec: git }) }
  }, [adaylar, model.sku])
  return <ModelEgri {...props} kademeler={model.kademeler} {...(model.cap === undefined ? {} : { cap: model.cap })} seriBuyugu={seriBuyugu} {...(baglam === null ? {} : { ihtiyac: baglam.ihtiyac, onIhtiyac: baglam.koy })} />
}
