'use client'

import { useRouter } from 'next/navigation'
import { useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { ModuleShell, type ModuleShellItem, type ModuleShellModule, type ModuleShellProps } from '../ds/erp/ModuleShell'
import { OlcuBaglam, ToastBaglam } from '../ds/shell/KiyasBaglam'
import { dilMi, VARSAYILAN_DIL, type Dil } from '@/lib/dil'
import type { YardimIcerigi } from '@/lib/panel/yardim/tipler'
import { simgeTablosuKur } from '../ds/shell/islemSimge'
import { KabukTost } from './kabuk-tost'
import { useMobil } from './mobil-mi'
import { bildirimKurucu, girisAdresi, hesapKurucu, islerKurucu, tekKutuKurucu, uygulamaBelirle, uygulamaKurucu, uygulamaSuz, yardimKurucu } from './panel-ust-serit'
import { panelCikisi } from './panel-cikis'
import { tabloYogunluguOku, tabloYogunluguUygula, tabloYogunluguYaz, tercihAbone, uygulamaTercihiOku, uygulamaTercihiYaz, type TabloYogunlugu, type UygulamaKimligi } from './panel-tercih'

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
  /**
   * Simge adresleri (modül kimliği → .svg adresi; `isler` ve `bildirim` anahtarları telefon alt çubuğu içindir). SUNUCUDA `panelSimgeleri()` ile
   * kurulup verilir: istemci kabuk SVG dosyası içe almaz. Verilmezse kabuk adın ilk harfini çizer.
   */
  simgeler?: Readonly<Record<string, string>>
  /**
   * Yardım içeriği sunucu eylemi (TSR-279). Rota düzeni SUNUCUDA `panelYardimiGetir`i prop olarak verir; kabuk onu içe almaz, çünkü eylem
   * dosyası sözlüğü okur ve istemci içe alma kapanışı sözlüğe ulaşamaz (INV-YENI-SITE-SOZLUK-3). Verilmezse yardım paneli `yd.bos` der.
   */
  yardimGetir?: (dil: string, secili: string) => Promise<YardimIcerigi>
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

/** "Henüz açık değil" bildirimi (+ Yeni satırları): `KabukTost` bağlamı üstünden kısa tost. */
function useHenuz(metin: Record<string, string>): () => void {
  const tost = useContext(ToastBaglam)
  const yazi = metin['pu.henuz-acik-degil'] ?? ''
  return () => tost?.goster({ metin: yazi })
}

export function PanelModulKabugu({ modul, children }: { modul: PanelModul; children: ReactNode }) {
  return (
    <KabukTost metin={modul.metin}>
      <PanelModulIc modul={modul}>{children}</PanelModulIc>
    </KabukTost>
  )
}

function PanelModulIc({ modul, children }: { modul: PanelModul; children: ReactNode }) {
  const mobil = useMobil()
  const hazir = useHazir()
  const router = useRouter()
  const henuz = useHenuz(modul.metin)
  const dil: Dil = modul.dil ?? hrefDili(modul.moduller)
  const yardimAnahtari = `${dil}|${modul.secili ?? ''}`
  const [yardimVeri, setYardimVeri] = useState<{ anahtar: string; icerik: YardimIcerigi } | null>(null)

  useEffect(() => {
    const kok = document.documentElement
    const onceki = kok.dataset.gorsel
    kok.dataset.gorsel = '2'
    // Kısa sayfada kaydırma çubuğu yer ayırsın: içerik genişliği sayfa boyuna göre oynamaz (prototip: hep aynı genişlik).
    const oncekiGutter = kok.style.scrollbarGutter
    kok.style.scrollbarGutter = 'stable'
    return () => {
      kok.style.scrollbarGutter = oncekiGutter
      if (onceki === undefined || onceki === '2') delete kok.dataset.gorsel
      else kok.dataset.gorsel = onceki
    }
  }, [])

  // Tarayıcı tercihleri (sunucu ve ilk istemci çizimi varsayılan: ERP, sık tablo; hidrasyondan sonra saklanan değer okunur).
  const tercih: UygulamaKimligi | undefined = useSyncExternalStore(tercihAbone, () => uygulamaTercihiOku(), () => undefined)
  const yogunluk: TabloYogunlugu = useSyncExternalStore(tercihAbone, () => tabloYogunluguOku(), (): TabloYogunlugu => 'sik')
  // Uygulama süzgeci (prototip `moduller.js` 69-75): Mağaza uygulamasında yalnız Ürün, Mağaza ve Ayarlar; ev (Masa) yalnız ERP'de.
  const uyg = uygulamaBelirle(modul.moduller, modul.secili, tercih)
  const gorunen = uygulamaSuz(modul.moduller, uyg)

  // Uygulamaya ait sayfa (tercihten bağımsız çözülen) son seçileni kendisi yazar; ortak sayfa (Ürün, Ayarlar) tercihi okur, yazmaz
  // (hidrasyonda ilk çizim tercihi henüz okumaz: yazsaydı saklanan seçimi ezerdi).
  useEffect(() => {
    const sabit = uygulamaBelirle(modul.moduller, modul.secili, 'erp') === uygulamaBelirle(modul.moduller, modul.secili, 'magaza')
    if (sabit && tercih !== uyg) uygulamaTercihiYaz(uyg)
  }, [modul.moduller, modul.secili, tercih, uyg])
  useEffect(() => {
    tabloYogunluguUygula(yogunluk)
    return () => tabloYogunluguUygula('sik')
  }, [yogunluk])

  const git = (adres: string) => () => router.push(adres)
  // ModuleShell menüsüz modüle tıklayınca bağlantıyı engelleyip `onClick` çağırır; işlev burada (istemcide) verilir.
  // Menülü modül yalnız menüsünü açar, menü satırları `href` ile gider.
  // Simge: prototip modül simgeleri (panel-simge.ts); Masa'nın ev simgesi üst menüde ve alt çubukta harf "M" yerine çizilir.
  const moduller: ModuleShellModule[] = gorunen.map((m) => {
    const simge = m.simge ?? modul.simgeler?.[m.id]
    const kayit = simge ? { ...m, simge } : m
    if (!m.menu?.length && m.href) return { ...kayit, onClick: git(m.href) }
    // Menülü ve `href`li modül (Ayarlar, TSR-285 düzeltme; prototip `ac`): başka modüldeyken simgesi `href`i açar, bulunulan modülde menüyü açar/kapar.
    return m.menu?.length && m.href ? { ...kayit, ac: git(m.href) } : kayit
  })
  const girisHref = girisAdresi(gorunen)
  // İşler sekmesi (telefon alt çubuğu): düzen vermediyse menüdeki İş takibi satırından (prototip `bundle.js:47564`); Mağaza uygulamasında satır yok, yerinde Ara.
  const islerKaynagi: Omit<NonNullable<ModuleShellProps['isler']>, 'onClick'> | undefined = modul.isler ?? islerKurucu(gorunen)
  const isler = islerKaynagi?.href ? { ...islerKaynagi, simge: islerKaynagi.simge ?? modul.simgeler?.isler, onClick: git(islerKaynagi.href) } : islerKaynagi

  // Arka ucu olmayan yüzeyler "Henüz açık değil" diye işaretli; sayı ve sonuç uydurulmaz (panel-ust-serit.ts).
  simgeTablosuKur(modul.simgeler) // sunucu ve istemci ilk çizimi aynı tabloyla başlar; şerit, ⋯ menüsü ve Pano başlığı ad ile simge çözer
  const tekKutu = { ...tekKutuKurucu(gorunen, modul.metin, (adres) => router.push(adres), dil, henuz), araSimge: modul.simgeler?.['ui-arama'] }
  const bildirim = bildirimKurucu(modul.metin, modul.simgeler?.bildirim)
  // Yardım (TSR-279): yalnız panel AÇILINCA, yalnız bu sayfanın bölümleri sunucu eyleminden gelir; yardım sözlüğü istemci paketinde değildir.
  // Hata (ağ yok, yetki yok) ya da yardımsız sayfa: bölüm boş kalır ve `yd.bos` görünür; sonraki açılışta yeniden denenir.
  const yardimAc = () => {
    if (!modul.yardimGetir || yardimVeri?.anahtar === yardimAnahtari) return
    // Yanıt kendi anahtarıyla saklanır: sayfa değişmişse eski yanıt yeni sayfada görünmez (anahtar eşleşmez).
    modul.yardimGetir(dil, modul.secili ?? '').then(
      (icerik) => setYardimVeri({ anahtar: yardimAnahtari, icerik }),
      () => undefined,
    )
  }
  const yardim = yardimKurucu(modul.metin, yardimVeri?.anahtar === yardimAnahtari ? yardimVeri.icerik : undefined, yardimAc)
  const uygulama = uygulamaKurucu({ moduller: modul.moduller, secili: modul.secili, metin: modul.metin, git: (adres) => router.push(adres), tercih, sec: uygulamaTercihiYaz })
  const hesap = hesapKurucu({
    dil,
    metin: modul.metin,
    kullaniciAd: modul.kullaniciAd,
    siteHref: modul.siteHref,
    git: (adres) => router.push(adres),
    cikis: () => { void panelCikisi({ dil, git: (adres) => window.location.assign(adres) }) },
    henuz,
    tablo: { ferah: yogunluk === 'ferah', degistir: () => tabloYogunluguYaz(yogunluk === 'ferah' ? 'sik' : 'ferah') },
    simgeler: modul.simgeler,
  })

  return (
    <OlcuBaglam.Provider value={mobil}>
      {/* Görsel 2 işareti prototipteki gibi YALNIZ `<html>` üstündedir (kabuk div'inde değil): jeton bildirimi `[data-gorsel="2"]` kabukta olursa `var(--size-body)` gibi başvurular
          kabuğun kendi (13 px) değerine çözülüp bölüm başlığı 13'e düşüyordu; html'de çözülünce prototipteki 16 / 14 olur. İşaret, ilk boyamadan ÖNCE yazılsın diye gövdede satır içi betikle konur
          (efekt hidrasyondan sonra çalışır; kayma olmasın). */}
      <script dangerouslySetInnerHTML={{ __html: "document.documentElement.dataset.gorsel='2'" }} />
      <div data-panel-shell="" data-olcu={mobil ? 'mobil' : 'panel'} className={hazir ? 'flex flex-1 flex-col' : 'flex flex-1 flex-col max-md:invisible'}>
        <ModuleShell
          yeniGorunum
          mobil={mobil}
          moduller={moduller}
          secili={modul.secili}
          isaret={modul.isaret ?? modul.simgeler?.isaret}
          onIsaret={girisHref ? git(girisHref) : undefined}
          kullaniciHarf={modul.kullaniciHarf}
          kullaniciAd={modul.kullaniciAd}
          siteHref={modul.siteHref}
          isler={isler}
          uygulama={uygulama}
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
