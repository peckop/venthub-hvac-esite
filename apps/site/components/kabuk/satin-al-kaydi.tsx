'use client'

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { MobileBuyBar, type MobileBuyBarProps } from '../ds/product/MobileBuyBar'

/**
 * Telefon satın alma çubuğunun kabuğa kaydı (TSR-105, OPS emri 22 Aralık). Prototipte `SiteShell satinAl` verilince kabuk
 * çubuğu çizer, alt sekme çubuğunu kaldırır, alt bilgi payını ve kıyas tepsisini çubuğun ÖLÇÜLEN yüksekliğine göre ayarlar.
 * Sayfa kabuğa prop veremediği için (kabuk layout'tadır) sayfa çubuğun ayarını `useSatinAl` ile kaydeder; sayfa sökülünce
 * kayıt silinir. Çubuğu kabuk çizer (`SatinAlCubugu`); sayfa kendi çubuğunu ÇİZMEZ.
 *
 * Yalnız telefonda görünür (`md:hidden`); masaüstünde kayıt olsa da çubuk yoktur. `metin` kabuğun sözlüğünden gelir, kayıtta yoktur.
 */
export type SatinAlAyari = Omit<MobileBuyBarProps, 'metin'>

/** Alt bilginin telefondaki alt boşluğu (site-alt-bant.tsx `mb-bosluk-96`); çubuk daha uzunsa fark kadar pay eklenir. */
const ALT_BILGI_BOSLUGU = 96
/** Çubuğun üstündeki nefes payı (prototip `altPay` ... + 14). */
const NEFES = 14

const KayitBaglam = createContext<{ ayar: SatinAlAyari | null; yukseklik: number }>({ ayar: null, yukseklik: 0 })
const YazBaglam = createContext<{ kaydet: (ayar: SatinAlAyari | null) => void; olc: (px: number) => void } | null>(null)

export function SatinAlSaglayici({ children }: { children: ReactNode }) {
  const [ayar, setAyar] = useState<SatinAlAyari | null>(null)
  const [yukseklik, setYukseklik] = useState(0)
  // Kaydet ve ölç işlevleri sabittir: kaydı yazan sayfa, kayıt değişince yeniden çizilmez (döngü olmaz).
  const yaz = useMemo(() => ({ kaydet: setAyar, olc: setYukseklik }), [])
  const okuma = useMemo(() => ({ ayar, yukseklik: ayar ? yukseklik : 0 }), [ayar, yukseklik])
  return (
    <YazBaglam.Provider value={yaz}>
      <KayitBaglam.Provider value={okuma}>{children}</KayitBaglam.Provider>
    </YazBaglam.Provider>
  )
}

/**
 * Sayfa çubuğun ayarını kaydeder (her çizimde güncel ayar yazılır, sökülünce silinir). `null`: kayıt yok (ör. fiyat/eylem
 * hazır değilken). Sağlayıcı yoksa (kabuksuz test) hiçbir şey yapmaz.
 */
export function useSatinAl(ayar: SatinAlAyari | null): void {
  const yaz = useContext(YazBaglam)
  const kaydet = yaz?.kaydet
  useEffect(() => {
    kaydet?.(ayar)
  })
  useEffect(() => () => kaydet?.(null), [kaydet])
}

/** Kabuğun okuması: kayıt var mı (alt sekme çubuğunu gizlemek, başlıkta sayacı göstermek için) ve ölçülen yükseklik. */
export function useSatinAlKaydi(): { var: boolean; yukseklik: number } {
  const { ayar, yukseklik } = useContext(KayitBaglam)
  return { var: ayar !== null, yukseklik }
}

/**
 * Kabuğun çizdiği çubuk: ekranın altına sabit (`bottom: 0`), yüksekliği ölçülür. Çubuğun yerini tutan boşluk alt bilginin
 * altına eklenir, böylece sayfa sonu çubuğun altında kalmaz. `metin`: DS sözlük parçası (`bant.metin`).
 */
export function SatinAlCubugu({ metin }: { metin: Record<string, string> }) {
  const { ayar, yukseklik } = useContext(KayitBaglam)
  const yaz = useContext(YazBaglam)
  const olc = yaz?.olc
  const kutu = useRef<HTMLDivElement>(null)
  const var_ = ayar !== null
  const olcumuYenile = useCallback(() => {
    const el = kutu.current
    olc?.(el ? el.offsetHeight : 0)
  }, [olc])
  useLayoutEffect(() => {
    const el = kutu.current
    if (!var_ || !el) {
      olc?.(0)
      return undefined
    }
    olcumuYenile()
    if (typeof ResizeObserver === 'undefined') return undefined
    const gozlem = new ResizeObserver(olcumuYenile)
    gozlem.observe(el)
    return () => gozlem.disconnect()
  }, [var_, olc, olcumuYenile])
  if (!ayar) return null
  return (
    <>
      <div aria-hidden="true" className="md:hidden" style={{ height: Math.max(0, yukseklik + NEFES - ALT_BILGI_BOSLUGU) }} />
      <div ref={kutu} className="md:hidden" style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 30 /* DS SiteShell ile aynı */ }}>
        <MobileBuyBar metin={metin} {...ayar} />
      </div>
    </>
  )
}
