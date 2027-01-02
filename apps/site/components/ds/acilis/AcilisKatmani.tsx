'use client'

import React from 'react'
import { ACILIS_SVG } from './acilisSvg'

/* AcilisKatmani (istemci ucu; sayfa AcilisEkrani'ni bağlar, stiller orada) — açılış marka animasyonu (karar 408, MARKA "13c Tek nefes"; prototip AnaSayfa.dc.html 58-96).
 * SVG ve CSS MARKA'nın dosyalarıdır, değiştirilmez (kopya eşliğini test ölçer). Sunucuda hiçbir şey çizilmez: sayfa içeriği
 * arkada görünür kalır, katman istemcide üstüne gelir. Oturumda bir kez; depolama erişilemezse de süreyle kapanır. */

export type AcilisGrubu = 'fan' | 'igk' | 'kontrol' | 'sart' | 'perde'

export interface AcilisEkraniProps {
  /** "Geç" düğmesinin metni (sözlük: t.gec). */
  gec: string
  /** SVG'deki ürün grubu adları (katalog adları). Verilmeyen grup MARKA dosyasındaki yazıyla kalır. */
  etiketler?: Partial<Record<AcilisGrubu, string>>
}

const ANAHTAR = 'vh-acilis-oturum'
const GEC_MS = 500
const SURE_MS = 4300
const AZ_HAREKET_SURE_MS = 1600
const SOLMA_MS = 600

const abone = () => () => {}

export type AcilisKipi = 'kapali' | 'bir-kez' | 'her-acilista'

/** `?acilis=` değeri (prototip AnaSayfa.dc.html:60, AN-9): bilinmeyen ya da boş değer `bir-kez` sayılır. Yalnız istemcide okunur; sayfa statik kalır. */
export function acilisKipi(arama: string): AcilisKipi {
  const v = new URLSearchParams(arama).get('acilis')
  return v === 'kapali' || v === 'her-acilista' ? v : 'bir-kez'
}

function oturumdaGoruldu(): boolean {
  if (typeof window === 'undefined') return false
  const kip = acilisKipi(window.location.search)
  if (kip === 'kapali') return true
  if (kip === 'her-acilista') return false
  try {
    return window.sessionStorage.getItem(ANAHTAR) === '1'
  } catch {
    return false
  }
}

function oturumaYaz(): void {
  try {
    window.sessionStorage.setItem(ANAHTAR, '1')
  } catch {
    /* depolama kapalı: katman yine kapanır, bir sonraki açılışta yeniden oynar */
  }
}

const kacir = (metin: string) => metin.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Dar ekran eşiği (prototip `window.innerWidth < 600`): kutu tam genişlik, çizimin boş kenarı kırpılır (VRP-30 madde 2, AN-16). */
export const ACILIS_DAR_ESIK = 600
/** Dar ekranda görünen pencere (prototip `viewBox '70 0 580 400'`); oran 580/400. */
const DAR_GORUNUM = '70 0 580 400'

function isaretleme(etiketler: AcilisEkraniProps['etiketler'], dar: boolean): string {
  const metinli = Object.entries(etiketler ?? {}).reduce(
    (svg, [grup, ad]) => (ad ? svg.replace(new RegExp(`(data-anahtar="grup\\.${grup}">)[^<]*`), (_, bas: string) => bas + kacir(ad)) : svg),
    ACILIS_SVG,
  )
  return dar ? metinli.replace('viewBox="0 0 720 400"', `viewBox="${DAR_GORUNUM}"`) : metinli
}

function darEkranMi(): boolean {
  return typeof window !== 'undefined' && window.innerWidth < ACILIS_DAR_ESIK
}

export function AcilisKatmani({ gec, etiketler }: AcilisEkraniProps) {
  /* sunucuda ve hydrate sırasında false: ilk istemci çıktısı sunucuyla aynı (boş) */
  const istemci = React.useSyncExternalStore(abone, () => true, () => false)
  const [goruldu] = React.useState(oturumdaGoruldu)
  const [faz, setFaz] = React.useState<'oyna' | 'sol' | 'bitti'>('oyna')
  const [gecVar, setGecVar] = React.useState(false)
  /* bir kez kurulur: yeni nesne innerHTML'i yeniden yazar ve animasyon baştan başlar */
  const [dar] = React.useState(darEkranMi)
  const [svg] = React.useState(() => ({ __html: isaretleme(etiketler, dar) }))
  const acik = istemci && !goruldu && faz !== 'bitti'
  const oynuyor = acik && faz === 'oyna'

  const kapat = React.useCallback(() => {
    oturumaYaz()
    setFaz((f) => (f === 'oyna' ? 'sol' : f))
  }, [])

  React.useEffect(() => {
    if (!oynuyor) return
    const azHareket = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const gecSaat = window.setTimeout(() => setGecVar(true), GEC_MS)
    const kapanSaat = window.setTimeout(kapat, azHareket ? AZ_HAREKET_SURE_MS : SURE_MS)
    const tus = (e: KeyboardEvent) => {
      if (e.key === 'Escape') kapat()
    }
    window.addEventListener('keydown', tus)
    return () => {
      window.clearTimeout(gecSaat)
      window.clearTimeout(kapanSaat)
      window.removeEventListener('keydown', tus)
    }
  }, [oynuyor, kapat])

  React.useEffect(() => {
    if (faz !== 'sol') return
    const t = window.setTimeout(() => setFaz('bitti'), SOLMA_MS)
    return () => window.clearTimeout(t)
  }, [faz])

  if (!acik) return null

  return (
    <div
      data-vh-acilis=""
      role="presentation"
      onClick={kapat}
      style={{ position: 'fixed', inset: 0, zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'hsl(var(--primary-navy))', cursor: 'pointer', animation: faz === 'sol' ? `vhAcSol ${SOLMA_MS}ms cubic-bezier(0.2,0.9,0.25,1) forwards` : undefined }}
    >
      {/* AN-12 (prototip `AnaSayfa.dc.html` satır 94, VRP-30 madde 2): solma sırasında çizimdeki VentHub yazısı sayfa başlığının üstünde kalıp iki yazı üst üste görünmesin; çizim 160 ms'de söner, zemin 600 ms'de. */}
      <div className="vh-acilis-kutu" data-dar={dar ? '' : undefined} style={{ opacity: faz === 'sol' ? 0 : 1, transition: 'opacity 160ms ease-out' }} dangerouslySetInnerHTML={svg} />
      {gecVar && faz === 'oyna' ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            kapat()
          }}
          style={{ position: 'absolute', right: 'var(--bosluk-18)', bottom: 'var(--bosluk-18)', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-18)', borderRadius: 'var(--radius-hap)', border: 'var(--cizgi-ince) solid hsl(var(--text-on-dark))', background: 'transparent', color: 'hsl(var(--text-on-dark))', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-body-small)', fontWeight: 600, cursor: 'pointer', animation: 'vhAcGec 200ms ease-out' }}
        >
          {gec}
        </button>
      ) : null}
    </div>
  )
}
