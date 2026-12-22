'use client'

import { usePathname } from 'next/navigation'
import { useContext, useEffect, useState } from 'react'
import { altYigin } from './alt-yigin'
import { KiyasPayi, KiyasTepsisi } from '../ds/shell/KiyasTepsisi'
import { ListeTepsisi } from '../ds/shell/ListeTepsisi'
import { BaslikGizliBaglam } from './baslik-gizleme'
import { bantAdresi, bantMetni, type BantAyari } from './bant-menu'
import { KabukKiyasBaglam } from './kiyas-saglayici'
import { KabukListeBaglam, ListePaneliBaglam } from './liste-saglayici'
import { useMobil } from './mobil-mi'
import { useSatinAlKaydi } from './satin-al-kaydi'

/**
 * Vitrinin alt tepsileri (prototip, DS `SiteShell` ile aynı parçalar): kıyas tepsisi (her sayfa, kıyas deposu doluyken) ve
 * liste tepsisi (yalnız masaüstü ana sayfa, teklif listesi doluyken). Alt bilgiden sonra çizilir: pay alt bilgi
 * bağlantılarının örtülmesini önler. İki depo da tarayıcıda okunduğundan sunucu çıktısında tepsi yoktur.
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

  const ogeler = kiyas?.ogeler ?? []
  const skular = ogeler.map((x) => x.sku)
  const m = (anahtar: string, degisken: Record<string, string | number> = {}) =>
    Object.entries(degisken).reduce((yazi, [ad, deger]) => yazi.replace(`{${ad}}`, String(deger)), bantMetni(bant, anahtar))
  // Tek modelde prototipin "Model ekle" yolu (seri sayfasının model listesi) burada yok: ölü düğme çizilmez.
  const hedefVar = !!(kiyas?.panelAdres || kiyas?.onKiyasla)
  const kiyasla = () => {
    if (kiyas?.panelAdres) window.location.assign(kiyas.panelAdres(skular))
    else kiyas?.onKiyasla?.(skular)
  }
  // Kabuğun alt yığını kökte CSS değişkeni olur (sayfaların sabit alt öğeleri bunun üstünde durur; bkz. alt-yigin.ts).
  const yigin = altYigin({ mobil, gizli, satinAlVar: satinAl.var, satinAlYukseklik: satinAl.yukseklik, kiyasAdet: ogeler.length })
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
      <KiyasPayi adet={ogeler.length} mobil={mobil} />
      {kiyas && ogeler.length ? (
        <KiyasTepsisi
          ogeler={ogeler}
          mobil={mobil}
          metin={bant.metin}
          // Telefonda alt sekme çubuğunun üstünde; çubuk gizlenince onunla iner. Satın alma çubuğu varsa onun ölçülen yüksekliğinin üstünde (DS SiteShell).
          alt={mobil ? (satinAl.var ? `${satinAl.yukseklik + 12}px` : `calc(${gizli ? 16 : 86}px + env(safe-area-inset-bottom, 0px))`) : '24px'}
          onKaldir={(sku) => kiyas.cevir(sku)}
          onTemizle={kiyas.temizle}
          ana={ogeler.length >= 2 && hedefVar ? { ad: m('ds.kaydir-kiyasla'), onClick: kiyasla } : undefined}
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
