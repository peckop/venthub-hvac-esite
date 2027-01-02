'use client'

import React from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ds/button/Button'
import { CatalogMode } from '@/components/ds/family/CatalogMode'
import { KiyasBaglam, ListeBaglam, OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import type { Dil } from '@/lib/dil'
import { katalogModuHazirMi, katalogModuSayfalari, type KatalogModuVerisi } from '@/lib/katalog/icerik/katalog-modu'
import { katalogKipiniYaz } from '@/components/kabuk/geri-kaydi'
import { useAileSecili } from './aile-secim'
import { katalogEgriSayfasi, katalogModeliBul, katalogYazisiniEsle, type KatalogKipiModeli } from '@/lib/katalog/sayfa/katalog-kipi'

/**
 * Katalog modu: kapaktaki giriş düğmesi + sayfa gövdesinin yerini alan görüntüleyici (URN-324; şartname KM-1…KM-11, prototip `Aile.dc.html` 14-15:
 * `CatalogMode` `SiteShell`'in İÇİNDE çizilir, sayfa gövdesinin yerini alır; üst menü ve telefonda alt gezinme görünür kalır).
 * Veri tıklanınca yüklenir (`katalogModuSayfalari`, dinamik içe aktarma: sayfa paketinde yok). Düğmeyi çizip çizmemek sunucunun kararıdır
 * (`katalogModuHazirMi`: her sayfada zemin görseli yoksa düğme hiç çizilmez).
 *
 * Yapı: `KatalogKipiKabi` sayfa gövdesini sarar ve durumu tutar; açıkken gövde `display: none` olur (DOM'da kalır, durumlar ve kaydırma korunur),
 * görüntüleyici aynı kapta onun yerine çizilir. `KatalogKipiDugmesi` kapak düğmesidir ve bağlam üzerinden kabı açar. Kabuk açık kaldığı için kip
 * modal DEĞİLDİR: `aria-modal`, Tab tuzağı ve gövde kilidi yoktur; odak açılışta görüntüleyiciye, kapanışta düğmeye gider.
 */

export interface KatalogKipiKabiProps {
  dil: Dil
  /** Katalog adı (`katalogModu.katalog`): yüklenecek veri dosyası. */
  katalog: string
  /** Veri yüklenemediğinde düğmenin yanında yazılan kısa metin. */
  hata: string
  /** Görüntüleyici başlığı (`katalogModu.baslik`). */
  baslik: string
  /** Eşleme havuzu: aile sayfasında tüm alt seriler, seri sayfasında da ailenin bütün serileri (prototip `T = concat(Object.values(S))`). */
  modeller: readonly KatalogKipiModeli[]
  /** Seri sayfasında "Tablo" ve "Eğri" sayfaları: açılış sayfası tablodur, atlama çipleri bunlardır. Ailede yok. */
  seriSayfalari?: { tablo: number; egri: number | null; sonraki: number | null; tabloAd: string; egriAd: string }
  /**
   * Aile sayfasında seçili serinin katalog sayfaları (prototip Aile.dc.html:127-128): görüntüleyici SEÇİLİ serinin tablo sayfasıyla açılır ve Tablo/Eğri
   * atlama şeridi çizilir. `sayfalar` seri dizinine göre; eşlemesi olmayan seri `null`: kataloğun ilk sayfası, şeritsiz. `seriSayfalari` (seri sayfası) varsa o kazanır.
   */
  seriSecimi?: { sayfalar: ReadonlyArray<{ tablo: number; egri: number | null; sonraki: number | null } | null>; tabloAd: string; egriAd: string }
  /** DS `CatalogMode` arayüz sözcükleri (sözlük anahtarı → yazı). */
  metin: Record<string, string>
  children: React.ReactNode
}

type Durum = 'kapali' | 'yukleniyor' | 'acik' | 'hata'

interface KipBaglami {
  durum: Durum
  hata: string
  ac: () => void
}

const KipBaglam = React.createContext<KipBaglami | null>(null)

const ODAKLANABILIR = 'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])'

export function KatalogKipiKabi({ dil, katalog, hata, baslik, modeller, seriSayfalari: sabitSeriSayfalari, seriSecimi, metin, children }: KatalogKipiKabiProps) {
  const aileSecili = useAileSecili()
  const secilenSayfalar = seriSecimi === undefined || aileSecili === null ? null : (seriSecimi.sayfalar[aileSecili] ?? null)
  const seriSayfalari = React.useMemo(
    () => sabitSeriSayfalari ?? (seriSecimi === undefined || secilenSayfalar === null ? undefined : { ...secilenSayfalar, tabloAd: seriSecimi.tabloAd, egriAd: seriSecimi.egriAd }),
    [sabitSeriSayfalari, seriSecimi, secilenSayfalar],
  )
  const router = useRouter()
  const mobil = React.useContext(OlcuBaglam)
  const liste = React.useContext(ListeBaglam)
  const kiyas = React.useContext(KiyasBaglam)
  const [durum, setDurum] = React.useState<Durum>('kapali')
  const [veri, setVeri] = React.useState<KatalogModuVerisi | null>(null)
  const [sayfa, setSayfa] = React.useState<number | undefined>(undefined)
  // Kaydırma konumu ve düğme bulma ref taşımaz: bağlama giren işlevler ref okursa tüketici `react-hooks/refs` hatası verir.
  const [kayma, setKayma] = React.useState(0)
  const kip = React.useRef<HTMLDivElement>(null)

  const ac = React.useCallback((): void => {
    if (durum === 'yukleniyor') return
    setKayma(window.scrollY)
    if (veri !== null) {
      setSayfa(seriSayfalari?.tablo ?? veri.sayfalar[0]?.no)
      setDurum('acik')
      return
    }
    setDurum('yukleniyor')
    void katalogModuSayfalari(katalog, dil).then((yuklenen) => {
      if (!katalogModuHazirMi(yuklenen)) {
        setDurum('hata')
        return
      }
      setVeri(yuklenen)
      setSayfa(seriSayfalari?.tablo ?? yuklenen.sayfalar[0]?.no)
      setDurum('acik')
    })
  }, [durum, veri, dil, katalog, seriSayfalari?.tablo])

  const kapat = React.useCallback((): void => {
    setDurum('kapali')
    requestAnimationFrame(() => {
      window.scrollTo(0, kayma)
      document.querySelector<HTMLElement>('[data-katalog-dugme] button, [data-katalog-dugme] a')?.focus()
    })
  }, [kayma])

  // Açılışta sayfa başına çıkılır ve odak görüntüleyicideki ilk düğmeye ("Siteye dön") taşınır.
  const acik = durum === 'acik'
  // URN-398: kip açıkken telefon başlığındaki Geri üst sayfa yerine "Anasayfa" kuralıyla çalışır (prototip bundle.js:51946-51952); kapanınca eski.
  React.useEffect(() => {
    if (!acik) return undefined
    katalogKipiniYaz(true)
    return () => katalogKipiniYaz(false)
  }, [acik])
  React.useEffect(() => {
    if (!acik) return undefined
    window.scrollTo(0, 0)
    const odakla = requestAnimationFrame(() => kip.current?.querySelector<HTMLElement>(ODAKLANABILIR)?.focus())
    return () => cancelAnimationFrame(odakla)
  }, [acik])

  const modelBul = (anahtar: string): { sku: string; ad: string; ozet?: string } | null => {
    const m = katalogModeliBul(anahtar, modeller)
    return m === null ? null : { sku: m.sku, ad: m.ad, ...(m.ozet === undefined ? {} : { ozet: m.ozet }) }
  }
  const modelOku = (sku: string): KatalogKipiModeli | undefined => modeller.find((m) => m.sku === sku)
  const ekle = liste?.ekle
  const cevir = kiyas?.cevir
  const egriNo = seriSayfalari === undefined ? null : (seriSayfalari.egri ?? (veri === null ? null : katalogEgriSayfasi(veri.sayfalar, seriSayfalari.tablo, seriSayfalari.sonraki)))
  const atlamalar = seriSayfalari === undefined ? [] : [{ ad: seriSayfalari.tabloAd, no: seriSayfalari.tablo }, ...(egriNo === null ? [] : [{ ad: seriSayfalari.egriAd, no: egriNo }])]

  const baglam = React.useMemo<KipBaglami>(() => ({ durum, hata, ac }), [durum, hata, ac])

  return (
    <KipBaglam.Provider value={baglam}>
      <div data-katalog-govde="" style={{ display: acik ? 'none' : 'contents' }}>
        {children}
      </div>
      {acik && veri !== null ? (
        <div ref={kip} role="region" aria-label={baslik} data-katalog-kip="" style={{ minWidth: 0 }}>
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
        </div>
      ) : null}
    </KipBaglam.Provider>
  )
}

/** Görüntüleyiciyi ilk sayfadan açan işlev (sayfa sonu "Kataloğu açın" adımı); kap yoksa `null`. */
export function useKatalogKipiAc(): (() => void) | null {
  return React.useContext(KipBaglam)?.ac ?? null
}

/** Kapaktaki giriş düğmesi; kap yoksa (zemin eksik ya da veri yok) hiçbir şey çizmez. */
export function KatalogKipiDugmesi({ dugme }: { dugme: string }) {
  const k = React.useContext(KipBaglam)
  if (k === null) return null
  return (
    <span data-katalog-dugme="" style={{ display: 'contents' }}>
      <Button tur="cerceveli" onClick={k.ac} aria-busy={k.durum === 'yukleniyor'} aria-haspopup="true">
        {dugme}
      </Button>
      {k.durum === 'hata' ? (
        <span role="status" style={{ alignSelf: 'center', fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>
          {k.hata}
        </span>
      ) : null}
    </span>
  )
}
