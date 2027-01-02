'use client'

import { useContext, useEffect, useRef, useState, type CSSProperties } from 'react'
import { Button } from '@/components/ds/button/Button'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { ProductCard } from '@/components/ds/listing/ProductCard'
import { ScrollArrows } from '@/components/ds/navigation/ScrollArrows'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import type { UrunKartiVerisi } from '@/lib/katalog/sayfa/anasayfa'

/**
 * Ana sayfa ürün şeridi (URN-212 D2; prototip `AnaSayfa.dc.html` satır 18, 35, 56): bölüm başlığı + "Tümü →", son şeritte devam
 * bağlantısı, masaüstünde taşma varken ‹ › okları, yatay kayan kart şeridi. İSTEMCİ ucu: oklar şeridin kaydırma kutusunu
 * yönetir (ölçü + kaydırma); RSC'den yalnız düz veri gelir. Kart GERÇEK bağlantıdır (`ProductCard href`, TSR-144) ve seri
 * satırı da gerçek adrestir (`urun.seriHref`, URN-245): gezinmeyi tarayıcı yapar, `onAc` ve `onSeri` yoktur.
 *
 * Ölçüler (prototip satır 13): masaüstünde ekranda en çok 4 kart (`(genişlik − 3 boşluk) / 4`, tabansız), telefonda 176 px kart; ikisi
 * tek ifadede (`KART_ENI`: medya sorgusu gerekmez, ilk çizimde sıçrama yok). Kart aralığı telefonda 10 px, masaüstünde 16 px
 * (prototip `[data-olcu="mobil"] [data-serit]{gap:10px}` ve masaüstü kuralı); kaydırma çubuğu gizli: `scrollbar-width: none` (Firefox,
 * yeni Chromium ve Safari) + `::-webkit-scrollbar` (eski WebKit; prototip `[data-serit]::-webkit-scrollbar{display:none}`, seçici varyant).
 * Oklar yalnız masaüstünde ve içerik kutudan genişken
 * (prototip `tasmaOlc`: `scrollWidth > clientWidth + 4`); kaydırma görünür genişliğin %80'i, en az 200 px (prototip `kay`).
 */
export interface UrunSeridiProps {
  id: string
  /** Sayfadaki ilk şerit (prototipte `grup1`: sıra sayfa düzeninde ayrıdır). */
  ilk: boolean
  /** Kişisel şerit ("Son baktıklarınız", prototip `data-as="kisisel"`): grup sırasından bağımsızdır. */
  kisisel?: boolean
  baslik: string
  /** Başlığın altındaki açıklama ("Bu cihazda saklanır…"). */
  alt?: string
  tumu?: { metin: string; href: string; aria: string }
  /** "Temizle" bağlantı düğmesi (yalnız "Son baktıklarınız"): kaydı boşaltır, şerit kalkar. */
  temizle?: { ad: string; onClick: () => void }
  /** Yalnız son şeritte ve yalnız ilk gelen ziyaretçide: "Tüm ürün ağacı →". */
  devam?: { ad: string; href: string }
  kartlar: readonly UrunKartiVerisi[]
  /** `ProductCard` sözcükleri (sözlük parçası, bkz. `anasayfa-metin.ts`). */
  metin: Record<string, string>
  oklar: { onceki: string; sonraki: string }
  yerel: string
}

/**
 * Kart eni (prototip: masaüstü `calc((100% − 3 boşluk) / 4)` TABANSIZ, telefon `176px`). Telefon kipi tarayıcıda bağlanınca açılır; sunucu ve ilk
 * çizim masaüstüdür. İlk çizimde telefonda 73 px'lik kart çıkmasın diye taban yalnız dar ekranda (< 768 px, `useMobil` eşiği) uygulanır: ifade
 * `clamp(0, (768px − ekran) × 1000, 176px)`: 767 px ve dar → 176 px; 768 px ve geniş → 0 (taban yok, 768-832 px arasında kart 176'dan küçük olabilir,
 * prototip gibi). Medya sorgusu ve keyfi sınıf gerekmez; sıçrama yok.
 */
const KART_ENI = 'max(clamp(0px, calc((768px - 100vw) * 1000), 176px), calc((100% - 3 * var(--bosluk-16)) / 4))'

const IZ_STILI: CSSProperties = {
  gridAutoColumns: KART_ENI,
  scrollbarWidth: 'none',
}

const KARTA_ENI_STILI: CSSProperties = { width: '100%' }
const BASLIK_STILI: CSSProperties = { flex: '1 1 320px', minWidth: 0 }

export function UrunSeridi({ id, ilk, kisisel = false, baslik, alt, tumu, temizle, devam, kartlar, metin, oklar, yerel }: UrunSeridiProps) {
  const mobil = useContext(OlcuBaglam)
  const iz = useRef<HTMLDivElement>(null)
  const [tasiyor, setTasiyor] = useState(false)

  useEffect(() => {
    const kutu = iz.current
    if (kutu === null || typeof ResizeObserver === 'undefined') return
    // İlk ölçüm de bu geri çağrıdır (gözlem başlayınca bir kez tetiklenir); kutu genişliği değişince yeniden ölçülür.
    const gozlemci = new ResizeObserver(() => setTasiyor(kutu.scrollWidth > kutu.clientWidth + 4))
    gozlemci.observe(kutu)
    return () => gozlemci.disconnect()
  }, [])

  const kaydir = (yon: 1 | -1) => {
    const kutu = iz.current
    if (kutu !== null) kutu.scrollBy({ left: yon * Math.max(200, kutu.clientWidth * 0.8), behavior: 'smooth' })
  }

  return (
    <section data-as={kisisel ? 'kisisel' : ilk ? 'grup1' : 'grup'} aria-label={baslik} className="flex min-w-0 flex-col gap-bosluk-12">
      <div className="flex items-center justify-between gap-x-bosluk-16 gap-y-bosluk-8">
        {/* Başlık satırın DOĞRUDAN çocuğudur: `BASLIK_STILI` (flex-basis 320px) sütun kabında yükseklik olur ve başlığın üstünde boşluk açar. */}
        <SectionHeading baslik={baslik} alt={alt} tumu={tumu} mobil={mobil} style={BASLIK_STILI} />
        <div className="flex items-center gap-bosluk-10">
          {devam === undefined ? null : (
            <Button tur="baglanti" href={devam.href}>
              {devam.ad}
            </Button>
          )}
          {temizle === undefined ? null : (
            <Button tur="baglanti" onClick={temizle.onClick}>
              {temizle.ad}
            </Button>
          )}
          {!mobil && tasiyor ? (
            <ScrollArrows onOnceki={() => kaydir(-1)} onSonraki={() => kaydir(1)} oncekiEtiket={oklar.onceki} sonrakiEtiket={oklar.sonraki} />
          ) : null}
        </div>
      </div>
      <div
        ref={iz}
        id={id}
        data-serit=""
        className="grid min-w-0 grid-flow-col snap-x snap-mandatory gap-bosluk-10 overflow-x-auto overflow-y-hidden pb-bosluk-6 md:gap-bosluk-16 [&::-webkit-scrollbar]:hidden"
        style={IZ_STILI}
      >
        {kartlar.map((kart) => {
          const { href, seriHref } = kart
          const urun = seriHref === undefined ? kart.urun : { ...kart.urun, seriHref }
          return (
            <div key={kart.urun.sku} data-kart="" className="flex min-w-0 snap-start self-stretch">
              {/* href = model sayfası adresi: kart gerçek `<a href>` olur (yeni sekmede açılır, tarayıcı gezdirir). Adresi çözülmeyen
                  kartta boş dize verilir: `undefined` DS'te role="link" + odak (ölü bağlantı) üretir, boş dize bağlantısız düz kart. */}
              <ProductCard urun={urun} ayrinti metin={metin} yerel={yerel} href={href ?? ''} style={KARTA_ENI_STILI} />
            </div>
          )
        })}
      </div>
    </section>
  )
}
