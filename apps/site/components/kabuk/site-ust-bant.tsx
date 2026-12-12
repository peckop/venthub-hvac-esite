'use client'

import { useState } from 'react'
import { BottomTabBar, type AltSekme } from '../ds/navigation/BottomTabBar'
import { FullMenu } from '../ds/shell/FullMenu'
import { ShellBand } from '../ds/shell/ShellBand'
import {
  ALT_SUTUNLAR,
  IKINCI_SAG,
  IKINCI_SIRA,
  TAM_MENU,
  YASAL,
  bantAdresi,
  bantBaglantilari,
  bantMetni,
  type BantAyari,
  type BantKimligi,
} from './bant-menu'
import { cerezBandiniAc } from './cerez-olayi'
import { useMobil } from './mobil-mi'

/** İkinci kat simgeleri (prototip `venthub-ui-*` dosyaları); yalnız `ikonKok` verilince. */
const IKINCI_SAG_SIMGESI: Partial<Record<BantKimligi, string>> = {
  'bilgi-merkezi': 'venthub-ui-yardim-22.svg',
  hesapla: 'venthub-ui-hesapla-22.svg',
  belgeler: 'venthub-ui-indir-22.svg',
}

/** Alt sekme → bant kimliği. `urunler` menü açar, `liste` teklif/sepet adresine gider. */
const SEKME_ADRESI: Partial<Record<AltSekme, BantKimligi>> = {
  anasayfa: 'anasayfa',
  iletisim: 'iletisim',
  hesap: 'hesap',
}

/**
 * Vitrin bandının etkileşimli ucu (sunucu kabuğundan `bant` verisiyle beslenir): DS `ShellBand` (üst), telefonda DS
 * `BottomTabBar`, ☰ ile DS `FullMenu`. Elle bant çizilmez. Ürün grupları Dalga 2'de `bant` ile gelir.
 */
export function SiteUstBant({ bant }: { bant: BantAyari }) {
  const mobil = useMobil()
  const [menuKurulu, setMenuKurulu] = useState(false)
  const [menuAcik, setMenuAcik] = useState(false)
  const m = (anahtar: string) => bantMetni(bant, anahtar)
  const git = (kimlik: BantKimligi) => () => {
    const adres = bantAdresi(bant, kimlik)
    if (adres) window.location.assign(adres)
  }
  const menuAc = () => {
    setMenuKurulu(true)
    // Önce kapalı halde bağlanır, sonraki karede açılır: açılış geçişi ilk basışta da çalışır.
    requestAnimationFrame(() => setMenuAcik(true))
  }

  const tel = bant.iletisim?.tel
  const whatsapp = bant.iletisim?.whatsapp
  const simge = (ad: string) => (bant.ikonKok ? `${bant.ikonKok}ui/${ad}` : undefined)
  const ikinciSag = [
    ...bantBaglantilari(bant, IKINCI_SAG).map((b) => {
      const dosya = IKINCI_SAG_SIMGESI[b.kimlik]
      return { ad: b.ad, href: b.href, ikon: dosya ? simge(dosya) : undefined }
    }),
    ...(tel ? [{ ad: m('ds.telefonla-ara'), ikon: simge('ui-telefon.svg'), href: `tel:${tel.replace(/\s/g, '')}` }] : []),
    ...(whatsapp
      ? [{ ad: 'WhatsApp', ikon: simge('venthub-ui-iletisim-22.svg'), href: `https://wa.me/${whatsapp}`, dis: true }]
      : []),
  ]

  const urunlerAdresi = bantAdresi(bant, 'urunler')
  const gruplar = bant.urunGruplari ?? []

  return (
    <>
      <ShellBand
        rol="header"
        ikiKat
        yapiskan
        mobil={mobil}
        metin={bant.metin}
        logoSrc={bant.logoAcik}
        // Logo dosyası henüz depoda yok: yerinde marka adı (ana sayfa bağlantısı).
        logoMetni="VentHub"
        // Arama bağlanana kadar kutu çizilmez (ölü denetim olmasın).
        arama={false}
        logoHref={bantAdresi(bant, 'anasayfa')}
        kip={bant.kip ?? 'teklif'}
        sayac={bant.sayac ?? 0}
        // Grup verisi yokken MegaMenu "Ürünler" düz bağlantısı çizer; adres de yoksa ikinci kat hiç çizilmez.
        urunMenu={
          gruplar.length > 0 || urunlerAdresi
            ? {
                gruplar,
                tumu: urunlerAdresi ? { ad: m('tx.e_agac'), href: urunlerAdresi } : undefined,
                yerel: bant.dil === 'EN' ? 'en-GB' : 'tr-TR',
              }
            : undefined
        }
        ikinciSira={bantBaglantilari(bant, IKINCI_SIRA)}
        ikinciSag={ikinciSag}
        onSayacClick={git('teklif')}
        onHesap={git('hesap')}
        onIndir={mobil ? undefined : git('belgeler')}
        onMenu={menuAc}
      />
      {menuKurulu ? (
        <FullMenu
          acik={menuAcik}
          onKapat={() => setMenuAcik(false)}
          mobil={mobil}
          dil={bant.dil}
          // Sayfa adresleri dile göre değiştiği için dil değiştirme o dilin ana sayfasına gider.
          onDil={(dil) => {
            if (dil !== bant.dil) window.location.assign(`/${dil.toLowerCase()}`)
          }}
          logo={bant.logoKoyu}
          metin={bant.metin}
          iletisim={bant.iletisim}
          gruplar={gruplar.map((g) => ({ id: g.id, ad: g.ad, href: g.href }))}
          baglantilar={bantBaglantilari(bant, TAM_MENU)}
          altBaglantilar={
            mobil
              ? [
                  {
                    b: m('t.yardim'),
                    l: bantBaglantilari(
                      bant,
                      ALT_SUTUNLAR.filter((s) => s.baslik === 'f.destek').flatMap((s) => s.baglantilar),
                    ),
                  },
                  {
                    b: m('ds.yasal'),
                    l: [
                      ...bantBaglantilari(bant, YASAL),
                      ...(bant.cerezTercihi ? [{ ad: m('f.cerezTercih'), onClick: cerezBandiniAc }] : []),
                    ],
                  },
                ]
              : undefined
          }
        />
      ) : null}
      {mobil ? (
        <BottomTabBar
          metin={bant.metin}
          isaretSrc={bant.logoIsaret}
          kip={bant.kip ?? 'teklif'}
          sayac={bant.sayac ?? 0}
          // Kabuk hangi sayfada olduğunu bilmez: hiçbir sekme "bulunulan sayfa" işaretlenmez (`yardim` çubukta çizilmez).
          secili="yardim"
          onSec={(sekme) => {
            if (sekme === 'urunler') return menuAc()
            const kimlik = sekme === 'liste' ? 'teklif' : SEKME_ADRESI[sekme]
            if (kimlik) git(kimlik)()
          }}
        />
      ) : null}
    </>
  )
}
