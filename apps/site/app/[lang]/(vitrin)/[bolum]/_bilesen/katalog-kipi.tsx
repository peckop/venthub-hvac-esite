'use client'

import React from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ds/button/Button'
import { CatalogMode } from '@/components/ds/family/CatalogMode'
import { KiyasBaglam, ListeBaglam, OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import type { Dil } from '@/lib/dil'
import { katalogModuHazirMi, katalogModuSayfalari, type KatalogModuVerisi } from '@/lib/katalog/icerik/katalog-modu'
import { KATALOG_DOSYASI, katalogModeliBul, katalogYazisiniEsle, type KatalogKipiModeli } from '@/lib/katalog/sayfa/katalog-kipi'

/**
 * Katalog modu: kapaktaki giriş düğmesi + tam ekran görüntüleyici (URN-324; şartname KM-1…KM-11, prototip `Aile.dc.html` `kat/kp` durumu ve DS `CatalogMode`).
 * Veri tıklanınca yüklenir (`katalogModuSayfalari`, dinamik içe aktarma: sayfa paketinde yok). Düğmeyi çizip çizmemek sunucunun kararıdır
 * (`katalogModuHazirMi`: her sayfada zemin görseli yoksa düğme hiç çizilmez); bu bileşen yalnız çizilmesine karar verilmiş düğmeyi taşır.
 * Katman `document.body`'ye taşınır (kabuğun `content-visibility` ve dönüşümlerinden etkilenmez); bağlamlar (teklif listesi, kıyas, ölçü) portaldan geçer.
 */

export interface KatalogKipiProps {
  dil: Dil
  /** Giriş düğmesinin yazısı (`ds.katalog-modu`). */
  dugme: string
  /** Veri yüklenemediğinde düğmenin yanında yazılan kısa metin. */
  hata: string
  /** Görüntüleyici başlığı (`katalogModu.baslik`). */
  baslik: string
  /** Sayfadaki modeller (seri sayfasında serinin kendi modelleri, aile sayfasında tüm alt seriler). */
  modeller: readonly KatalogKipiModeli[]
  /** Seri sayfasında "Tablo" ve "Eğri" sayfaları: açılış sayfası tablodur, atlama çipleri bunlardır. Ailede yok. */
  seriSayfalari?: { tablo: number; egri: number; tabloAd: string; egriAd: string }
  /** DS `CatalogMode` arayüz sözcükleri (sözlük anahtarı → yazı). */
  metin: Record<string, string>
}

type Durum = 'kapali' | 'yukleniyor' | 'acik' | 'hata'

const ODAKLANABILIR = 'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])'

export function KatalogKipi({ dil, dugme, hata, baslik, modeller, seriSayfalari, metin }: KatalogKipiProps) {
  const router = useRouter()
  const mobil = React.useContext(OlcuBaglam)
  const liste = React.useContext(ListeBaglam)
  const kiyas = React.useContext(KiyasBaglam)
  const [durum, setDurum] = React.useState<Durum>('kapali')
  const [veri, setVeri] = React.useState<KatalogModuVerisi | null>(null)
  const [sayfa, setSayfa] = React.useState<number | undefined>(undefined)
  const dugmeKutusu = React.useRef<HTMLSpanElement>(null)
  const katman = React.useRef<HTMLDivElement>(null)
  const acan = React.useRef<HTMLElement | null>(null)

  const ac = async (): Promise<void> => {
    if (durum === 'yukleniyor') return
    acan.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    if (veri !== null) {
      setSayfa(seriSayfalari?.tablo ?? veri.sayfalar[0]?.no)
      setDurum('acik')
      return
    }
    setDurum('yukleniyor')
    const yuklenen = await katalogModuSayfalari(KATALOG_DOSYASI, dil)
    if (!katalogModuHazirMi(yuklenen)) {
      setDurum('hata')
      return
    }
    setVeri(yuklenen)
    setSayfa(seriSayfalari?.tablo ?? yuklenen.sayfalar[0]?.no)
    setDurum('acik')
  }

  const kapat = React.useCallback((): void => {
    setDurum('kapali')
    const donus = acan.current ?? dugmeKutusu.current?.querySelector('button, a') ?? null
    if (donus instanceof HTMLElement) requestAnimationFrame(() => donus.focus())
  }, [])

  // Açıkken: gövde kaydırması kilitli, odak katmana taşınır, Tab katman içinde döner (model kartı ya da panel açıkken onların kendi tuzağı çalışır).
  const acik = durum === 'acik'
  React.useEffect(() => {
    if (!acik) return undefined
    const onceki = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const odakla = requestAnimationFrame(() => katman.current?.querySelector<HTMLElement>(ODAKLANABILIR)?.focus())
    const tus = (e: KeyboardEvent): void => {
      const kok = katman.current
      if (kok === null) return
      const ic = kok.querySelector('div[role=dialog]') !== null
      // Prototip: Esc kipi KAPATMAZ (yalnız model kartı ve panel kendi başına kapanır, DS); kapatma "‹ Siteye dön" ile.
      if (e.key !== 'Tab' || ic) return
      const dugmeler = [...kok.querySelectorAll<HTMLElement>(ODAKLANABILIR)].filter((x) => x.offsetParent !== null)
      const ilk = dugmeler[0]
      const son = dugmeler[dugmeler.length - 1]
      if (ilk === undefined || son === undefined) return
      const simdiki = document.activeElement
      if (!kok.contains(simdiki)) {
        e.preventDefault()
        ilk.focus()
      } else if (e.shiftKey && simdiki === ilk) {
        e.preventDefault()
        son.focus()
      } else if (!e.shiftKey && simdiki === son) {
        e.preventDefault()
        ilk.focus()
      }
    }
    document.addEventListener('keydown', tus)
    return () => {
      cancelAnimationFrame(odakla)
      document.removeEventListener('keydown', tus)
      document.body.style.overflow = onceki
    }
  }, [acik, kapat])

  const modelBul = (anahtar: string): { sku: string; ad: string; ozet?: string } | null => {
    const m = katalogModeliBul(anahtar, modeller)
    return m === null ? null : { sku: m.sku, ad: m.ad, ...(m.ozet === undefined ? {} : { ozet: m.ozet }) }
  }
  const modelOku = (sku: string): KatalogKipiModeli | undefined => modeller.find((m) => m.sku === sku)
  const ekle = liste?.ekle
  const cevir = kiyas?.cevir
  const atlamalar = seriSayfalari === undefined ? [] : [{ ad: seriSayfalari.tabloAd, no: seriSayfalari.tablo }, { ad: seriSayfalari.egriAd, no: seriSayfalari.egri }]

  return (
    <>
      <span ref={dugmeKutusu} style={{ display: 'contents' }}>
        <Button tur="cerceveli" onClick={() => void ac()} aria-busy={durum === 'yukleniyor'} aria-haspopup="dialog">
          {dugme}
        </Button>
        {durum === 'hata' ? (
          <span role="status" style={{ alignSelf: 'center', fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>
            {hata}
          </span>
        ) : null}
      </span>
      {acik && veri !== null
        ? createPortal(
            <div ref={katman} role="dialog" aria-modal="true" aria-label={baslik} data-katalog-katman="" style={{ position: 'fixed', inset: 0, zIndex: 100, overflowY: 'auto', overscrollBehavior: 'contain', background: 'hsl(var(--primary-navy))' }}>
              <CatalogMode
                baslik={baslik}
                sayfalar={veri.sayfalar}
                {...(sayfa === undefined ? {} : { sayfa })}
                onSayfa={setSayfa}
                atlamalar={atlamalar}
                onSiteyeDon={kapat}
                onModel={() => undefined}
                adEsle={(yazi) => katalogYazisiniEsle(yazi, modeller)}
                modelBul={modelBul}
                onUrun={(sku) => {
                  const adres = modelOku(sku)?.adresler[dil]
                  if (adres === null || adres === undefined) return
                  setDurum('kapali')
                  router.push(adres)
                }}
                {...(ekle === undefined
                  ? {}
                  : {
                      onTeklif: (sku: string) => {
                        const m = modelOku(sku)
                        if (m !== undefined) ekle({ sku, adlar: m.adlar, adresler: m.adresler, ...(m.foto === undefined ? {} : { foto: m.foto }) })
                      },
                    })}
                {...(cevir === undefined
                  ? {}
                  : {
                      onKiyas: (sku: string) => {
                        const m = modelOku(sku)
                        cevir(sku, m === undefined ? undefined : { adlar: m.adlar, adresler: m.adresler, ...(m.foto === undefined ? {} : { foto: m.foto }) })
                      },
                      kiyasta: (sku: string) => kiyas?.skular.includes(sku) === true,
                    })}
                mobil={mobil}
                metin={metin}
              />
            </div>,
            document.body,
          )
        : null}
    </>
  )
}
