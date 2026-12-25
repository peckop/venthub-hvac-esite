'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useSyncExternalStore, type ReactNode } from 'react'
import { ModuleShell, type ModuleShellItem, type ModuleShellModule, type ModuleShellProps } from '../ds/erp/ModuleShell'
import { OlcuBaglam } from '../ds/shell/KiyasBaglam'
import { dilMi, VARSAYILAN_DIL, type Dil } from '@/lib/dil'
import { useMobil } from './mobil-mi'
import { bildirimKurucu, hesapKurucu, tekKutuKurucu, yardimKurucu } from './panel-ust-serit'
import { panelCikisi } from './panel-cikis'

/** Menü satırı: işlev taşımaz (sunucu düzeninden istemciye geçirilebilir), gezinme `href` ile. */
export type PanelMenuOge = Omit<ModuleShellItem, 'onClick' | 'alti'> & { alti?: PanelMenuOge[] }

/** Modül kaydı: `ModuleShellModule`'ün serileştirilebilir alt kümesi. */
export type PanelModulKaydi = Omit<ModuleShellModule, 'onClick' | 'ac' | 'menu' | 'alti'> & {
  menu?: PanelMenuOge[] | null
  alti?: PanelMenuOge[]
}

/**
 * `ModuleShell` prop'larının Dalga 1 alt kümesi. Modül listesi SUNUCUDA hesaplanıp verilir (rol ∩ abonelik, Dalga 2);
 * kabuk listeyi süzmez ve kendi listesini taşımaz. İşlev gerektiren yüzeyler (tek kutu, bildirim, hesap, belge
 * sekmeleri, yardım) istemcide `panel-ust-serit.ts` ile kurulur (TSR-268); sunucudan işlev geçmez.
 */
export interface PanelModul {
  moduller: PanelModulKaydi[]
  /** `ModuleShell` sözlüğü: `modulMetniDilden(dil)` (dilden-metin.ts). */
  metin: Record<string, string>
  secili?: string
  isaret?: string
  kullaniciHarf?: string
  kullaniciAd?: string
  siteHref?: string
  /** Verilmezse menü adreslerinin dil önekinden okunur. */
  dil?: Dil
  isler?: Omit<NonNullable<ModuleShellProps['isler']>, 'onClick'>
}

/**
 * `ModuleShell`'i prototipin "yeni görünüm" (üst menü) hâliyle mount eder. Kök öğe prototip `PanelShell`'inin
 * jeton kapsamlarını taşır (`data-panel-shell`, `data-olcu`, `data-gorsel="2"`); `tokens/panel.css`'teki
 * `html[data-gorsel="2"]` seçicileri için aynı işaret `<html>` üstüne de yazılır (istemcide, ayrılınca geri alınır).
 *
 * Telefon/masaüstü ayrımı `useMobil` ile: sunucu ve ilk istemci çizimi masaüstüdür (hidrasyon eşit), telefonda
 * sonra telefon kabuğuna geçilir. `ModuleShell` tek ağaçtır, ayrım CSS ile yapılamaz (çocuklar iki kez çizilemez). Bu yüzden
 * telefonda ilk (masaüstü) çizim görünmez tutulur (`max-md:invisible`): görünen ilk yerleşim telefon kabuğudur (TSR-107).
 */
const bosAbone = () => () => {}

/** Dil verilmediyse menü adreslerinin dil önekinden (`/<dil>/panel/...`); bulunamazsa varsayılan dil. */
function hrefDili(moduller: readonly PanelModulKaydi[]): Dil {
  const adresler: string[] = []
  const topla = (ogeler: readonly PanelMenuOge[] | null | undefined) => {
    for (const o of ogeler ?? []) {
      if (o.href) adresler.push(o.href)
      topla(o.alti)
    }
  }
  for (const m of moduller) {
    if (m.href) adresler.push(m.href)
    topla(m.menu)
    topla(m.alti)
  }
  for (const a of adresler) {
    const ilk = a.split('/')[1]
    if (ilk !== undefined && dilMi(ilk)) return ilk
  }
  return VARSAYILAN_DIL
}

/** Sunucuda ve ilk istemci çiziminde false, hemen ardından true. */
const useHazir = () => useSyncExternalStore(bosAbone, () => true, () => false)

export function PanelModulKabugu({ modul, children }: { modul: PanelModul; children: ReactNode }) {
  const mobil = useMobil()
  const hazir = useHazir()
  const router = useRouter()
  const dil: Dil = modul.dil ?? hrefDili(modul.moduller)

  useEffect(() => {
    const kok = document.documentElement
    const onceki = kok.dataset.gorsel
    kok.dataset.gorsel = '2'
    return () => {
      if (onceki === undefined) delete kok.dataset.gorsel
      else kok.dataset.gorsel = onceki
    }
  }, [])

  const git = (adres: string) => () => router.push(adres)
  // ModuleShell menüsüz modüle tıklayınca bağlantıyı engelleyip `onClick` çağırır; işlev burada (istemcide) verilir.
  // Menülü modül yalnız menüsünü açar, menü satırları `href` ile gider.
  const moduller: ModuleShellModule[] = modul.moduller.map((m) =>
    !m.menu?.length && m.href ? { ...m, onClick: git(m.href) } : m,
  )
  const anaHref = modul.moduller.find((m) => m.ana)?.href
  const isler = modul.isler?.href ? { ...modul.isler, onClick: git(modul.isler.href) } : modul.isler

  // Arka ucu olmayan yüzeyler "Henüz açık değil" diye işaretli; sayı ve sonuç uydurulmaz (panel-ust-serit.ts).
  const tekKutu = tekKutuKurucu(modul.moduller, modul.metin, (adres) => router.push(adres), dil)
  const bildirim = bildirimKurucu(modul.metin)
  const yardim = yardimKurucu(modul.metin)
  const hesap = hesapKurucu({ dil, metin: modul.metin, kullaniciAd: modul.kullaniciAd, siteHref: modul.siteHref, git: (adres) => router.push(adres), cikis: () => { void panelCikisi({ dil, git: (adres) => window.location.assign(adres) }) } })

  return (
    <OlcuBaglam.Provider value={mobil}>
      <div data-panel-shell="" data-olcu={mobil ? 'mobil' : 'panel'} data-gorsel="2" className={hazir ? 'flex flex-1 flex-col' : 'flex flex-1 flex-col max-md:invisible'}>
        <ModuleShell
          yeniGorunum
          mobil={mobil}
          moduller={moduller}
          secili={modul.secili}
          isaret={modul.isaret}
          onIsaret={anaHref ? git(anaHref) : undefined}
          kullaniciHarf={modul.kullaniciHarf}
          kullaniciAd={modul.kullaniciAd}
          siteHref={modul.siteHref}
          isler={isler}
          metin={modul.metin}
          belgeler={[]}
          tekKutu={tekKutu}
          bildirim={bildirim}
          yardim={yardim}
          hesap={hesap}
        >
          {children}
        </ModuleShell>
      </div>
    </OlcuBaglam.Provider>
  )
}
