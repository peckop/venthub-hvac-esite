'use client'

import { usePathname } from 'next/navigation'
import { useContext, useEffect, useEffectEvent, useState } from 'react'
import type { KarsilastirVerisi } from '@/lib/katalog/sayfa/karsilastir'
import { altYigin } from './alt-yigin'
import { KiyasPayi, KiyasTepsisi } from '../ds/shell/KiyasTepsisi'
import { ListeTepsisi } from '../ds/shell/ListeTepsisi'
import { bolumeKaydir } from '../ds/shell/SectionRail'
import { BaslikGizliBaglam } from './baslik-gizleme'
import { bantAdresi, bantMetni, type BantAyari } from './bant-menu'
import { KiyasPaneli } from './kiyas-paneli'
import { KIYAS_PANELI_AC, KabukKiyasBaglam, type KiyasPaneliAcDetay } from './kiyas-saglayici'
import { KabukListeBaglam, ListePaneliBaglam } from './liste-saglayici'
import { useMobil } from './mobil-mi'
import { useSatinAlKaydi } from './satin-al-kaydi'

const MODEL_BOLUMLERI = ['#modeller', '#k-seri', '#k-modeller']

/**
 * Tek modelde "Model ekle" sayfada model seçici yokken (KP-6): modelin serisini açar, oradan ikinci model seçilir. Modelin serisi kıyas
 * listesinde tutulmaz; `/api/karsilastir` tek modelde `seri.href` verir. Ağ ya da yanıt hatasında gidilecek yer yoktur: düğme bir şey yapmaz
 * (yanlış sayfaya götürmekten iyi), sayfa bozulmaz.
 */
async function modelinSerisineGit(sku: string, dil: 'tr' | 'en'): Promise<void> {
  try {
    const yanit = await fetch(`/api/karsilastir?skuler=${encodeURIComponent(sku)}&lang=${dil}`)
    if (!yanit.ok) return
    const govde = (await yanit.json()) as { durum?: string; veri?: KarsilastirVerisi }
    const href = govde.durum === 'ok' ? govde.veri?.seri?.href : undefined
    if (href !== undefined) window.location.assign(href)
  } catch {
    /* ağ yok: gidilecek adres bilinmiyor */
  }
}

/**
 * Vitrinin alt tepsileri (prototip, DS `SiteShell` ile aynı parçalar): kıyas tepsisi (her sayfa, kıyas deposu doluyken, kıyas sayfası hariç) ve
 * liste tepsisi (yalnız masaüstü ana sayfa, teklif listesi doluyken). Alt bilgiden sonra çizilir: pay alt bilgi
 * bağlantılarının örtülmesini önler. İki depo da tarayıcıda okunduğundan sunucu çıktısında tepsi yoktur.
 * "Kıyasla" (2+ model) sayfanın üstünde kıyas panelini açar (KP-8, `kiyas-paneli.tsx`); adres değişmez.
 */
export function BantTepsileri({ bant }: { bant: BantAyari }) {
  const mobil = useMobil()
  const { gizli } = useContext(BaslikGizliBaglam)
  const kiyas = useContext(KabukKiyasBaglam)
  const liste = useContext(KabukListeBaglam)
  const { acik: listeAcik, ayarla: setListeAcik } = useContext(ListePaneliBaglam)
  const sayfaYolu = usePathname()
  const satinAl = useSatinAlKaydi()
  // ✕ tepsiyi bu kabuk açık kaldıkça kapatır (prototip: sayfa yenilenince geri gelir).
  const [listeKapali, setListeKapali] = useState(false)
  // Kıyas paneli (KP-8): yalnız açıldığı sayfada açıktır; sayfa değişince (panelden bir bağlantıya gidilince) kendiliğinden kapanır, efektle sıfırlama yok.
  const [panelDurum, setPanelDurum] = useState<{ acik: boolean; yol: string }>({ acik: false, yol: '' })

  const ogeler = kiyas?.ogeler ?? []
  const skular = ogeler.map((x) => x.sku)
  const m = (anahtar: string, degisken: Record<string, string | number> = {}) =>
    Object.entries(degisken).reduce((yazi, [ad, deger]) => yazi.replace(`{${ad}}`, String(deger)), bantMetni(bant, anahtar))
  // Tek modelde "Model ekle" (KP-6, prototip SiteShell): sayfada model seçici bölümü varsa ona kaydırır; yoksa modelin serisini açar.
  // DOM'u basış anında okur (model bölümü sayfaya aittir).
  const modelEkle = () => {
    const hedef = MODEL_BOLUMLERI.map((q) => document.querySelector(q)).find((e) => e !== null)
    if (hedef) bolumeKaydir(hedef)
    else if (skular[0] !== undefined) void modelinSerisineGit(skular[0], bant.dil === 'EN' ? 'en' : 'tr')
  }
  // KP-2: kıyas sayfasında tepsi yoktur (tablonun alt satırlarını örtüyordu); pay ve alt yığın da ona uyar.
  const kiyasSayfasi = sayfaYolu === bantAdresi(bant, 'karsilastir')
  const tepsiAdedi = kiyasSayfasi ? 0 : ogeler.length
  // Yol (pathname + sorgu) açıldığındakinden farklıysa panel kapanır VE durum sıfırlanır: aksi hâlde tarayıcı Geri'si yolu eski değerine döndürünce panel kendiliğinden açılırdı.
  const simdikiYol = typeof window === 'undefined' ? sayfaYolu : `${sayfaYolu}${window.location.search}`
  const panelAcik = panelDurum.acik && panelDurum.yol === simdikiYol
  if (panelDurum.acik && !panelAcik) setPanelDurum({ acik: false, yol: '' })
  const panelKapat = () => setPanelDurum({ acik: false, yol: '' })
  // `onKiyasla` veren kabuk (kendi kıyas yüzeyi olan) onu kullanır; yoksa kabuğun kıyas paneli açılır.
  const kiyasla = () => {
    if (kiyas?.onKiyasla) kiyas.onKiyasla(skular)
    else setPanelDurum({ acik: true, yol: `${sayfaYolu}${window.location.search}` })
  }
  // Model sayfası "Kıyasla (n)" kartı (URN-434): sayfa gövdesi paneli bu olayla açar; kıyas listesi o anda bir tık geride olabileceğinden sayı denetlenmez (kart yalnız 2+ modelde yollar).
  const panelOlayi = useEffectEvent((ev: Event) => {
    const detay = (ev as CustomEvent<KiyasPaneliAcDetay>).detail
    if (!kiyas || kiyasSayfasi) return
    detay.ustlenildi = true
    if (kiyas.onKiyasla) kiyas.onKiyasla(detay.skular)
    else setPanelDurum({ acik: true, yol: `${sayfaYolu}${window.location.search}` })
  })
  useEffect(() => {
    const dinle = (ev: Event) => panelOlayi(ev)
    window.addEventListener(KIYAS_PANELI_AC, dinle)
    return () => window.removeEventListener(KIYAS_PANELI_AC, dinle)
  }, [])
  // Kabuğun alt yığını kökte CSS değişkeni olur (sayfaların sabit alt öğeleri bunun üstünde durur; bkz. alt-yigin.ts).
  const yigin = altYigin({ mobil, gizli, satinAlVar: satinAl.var, satinAlYukseklik: satinAl.yukseklik, kiyasAdet: tepsiAdedi })
  useEffect(() => {
    const kok = document.documentElement
    kok.style.setProperty('--alt-yigin', `${yigin}px`)
    return () => {
      kok.style.removeProperty('--alt-yigin')
    }
  }, [yigin])
  const listeTepsisi =
    !mobil && !listeAcik && !listeKapali && !!liste?.urunler.length && sayfaYolu === bantAdresi(bant, 'anasayfa')

  return (
    <>
      <KiyasPayi adet={tepsiAdedi} mobil={mobil} />
      {kiyas && tepsiAdedi ? (
        <KiyasTepsisi
          ogeler={ogeler}
          mobil={mobil}
          metin={bant.metin}
          // Telefonda alt sekme çubuğunun üstünde; çubuk gizlenince onunla iner. Satın alma çubuğu varsa onun ölçülen yüksekliğinin üstünde (DS SiteShell).
          alt={mobil ? (satinAl.var ? `${satinAl.yukseklik + 12}px` : `calc(${gizli ? 16 : 86}px + env(safe-area-inset-bottom, 0px))`) : '24px'}
          onKaldir={(sku) => kiyas.cevir(sku)}
          onTemizle={kiyas.temizle}
          ana={ogeler.length >= 2 ? { ad: m('ds.kaydir-kiyasla'), onClick: kiyasla } : { ad: m('ds.kiyas-model-ekle'), onClick: modelEkle }}
        />
      ) : null}
      {kiyas && panelAcik && !kiyasSayfasi ? (
        <KiyasPaneli
          bant={bant}
          mobil={mobil}
          adet={ogeler.length}
          onKapat={panelKapat}
          onTemizle={() => {
            kiyas.temizle()
            panelKapat()
          }}
        />
      ) : null}
      {listeTepsisi && liste ? (
        <ListeTepsisi
          urunler={liste.urunler}
          satis={bant.kip === 'satis'}
          kiyasVar={ogeler.length > 0}
          M={m}
          onAc={() => setListeAcik(true)}
          onKapat={() => setListeKapali(true)}
        />
      ) : null}
    </>
  )
}
