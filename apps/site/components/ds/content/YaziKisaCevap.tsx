'use client'

import React from 'react'

/* YaziKisaCevap — Bilgi Merkezi yazısının "Kısa cevap" panosu (TSR-169, BM-85, BM-86, BM-93, BM-94): navy zeminli kutu; üst etiket, cevap cümlesi, alt cevap ve sesli okuma düğmesi.
 * Kutu: --radius-kart-buyuk (telefon 20), padding --bosluk-32 --bosluk-24, iç sütun en çok 72ch. Cevap --font-baslik --size-yazi-cevap 600; alt cevap --size-body.
 * Sesli okuma: tarayıcı `speechSynthesis` (yalnız istemcide); aria-pressed anahtar düğmesi (Button aria-pressed taşımaz). Destek yoksa `destekYok` notu çizilir.
 * Sayfadan çıkınca okuma iptal edilir. Metinleri çağıran verir (sözlükten); bu dosya sözlük almaz. */
export interface YaziKisaCevapProps {
  /** Üst etiket ("Kısa cevap"); aynı zamanda bölümün erişilebilir adı. */
  etiket: string
  cevap: string
  cevapAlt?: string
  /** Sesli okunacak metin (atıfsız); verilmezse düğme çizilmez. */
  okunacak?: string
  dinle: string
  durdur: string
  destekYok: string
  dil?: 'TR' | 'EN'
  mobil?: boolean
  style?: React.CSSProperties
}

/** Sunucuda 'bilinmiyor': ne düğme ne "destek yok" notu çizilir (yanlış beyan olmaz). */
type Destek = 'bilinmiyor' | 'var' | 'yok'
const SUNUCU_DESTEGI = (): Destek => 'bilinmiyor'
function destekAbone(): () => void { return () => undefined }
function destekOlc(): Destek { return typeof window !== 'undefined' && 'speechSynthesis' in window ? 'var' : 'yok' }

export function YaziKisaCevap({ etiket, cevap, cevapAlt, okunacak, dinle, durdur, destekYok, dil = 'TR', mobil = false, style }: YaziKisaCevapProps) {
  /* Destek istemcide ölçülür; sunucu çıktısında "yok" (hidrasyon güvenli, useSyncExternalStore). */
  const destekDurumu = React.useSyncExternalStore(destekAbone, destekOlc, SUNUCU_DESTEGI)
  const destek = destekDurumu === 'var'
  const [okuyor, setOkuyor] = React.useState(false)
  React.useEffect(() => () => { try { window.speechSynthesis.cancel() } catch { /* destek yok */ } }, [])
  const tikla = () => {
    if (!destek || !okunacak) return
    const S = window.speechSynthesis
    if (okuyor) { S.cancel(); setOkuyor(false); return }
    const u = new SpeechSynthesisUtterance(okunacak)
    u.lang = dil === 'EN' ? 'en-GB' : 'tr-TR'
    u.onend = () => setOkuyor(false)
    S.cancel()
    S.speak(u)
    setOkuyor(true)
  }
  return (
    <section data-vh-yazi-kisa="" aria-label={etiket} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-24)', padding: 'var(--bosluk-32) var(--bosluk-24)', borderRadius: mobil ? 'var(--radius-kart)' : 'var(--radius-kart-buyuk)', background: 'hsl(var(--primary-navy))', color: 'hsl(var(--text-on-dark))', ...style }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-10)', maxWidth: '72ch' }}>
        <span style={{ fontSize: 'var(--size-overline)', fontWeight: 'var(--weight-overline)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>{etiket}</span>
        <p style={{ margin: 0, fontFamily: 'var(--font-baslik)', fontSize: 'var(--size-yazi-cevap)', fontWeight: 600, lineHeight: 1.25, letterSpacing: '-0.01em', textWrap: 'pretty' }}>{cevap}</p>
        {cevapAlt ? <p style={{ margin: 0, fontSize: 'var(--size-body)', lineHeight: 1.55, textWrap: 'pretty' }}>{cevapAlt}</p> : null}
        {okunacak && destek ? (
          <button type="button" aria-pressed={okuyor} onClick={tikla} style={{ alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', gap: 'var(--bosluk-8)', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-16)', border: 'var(--cizgi-ince) solid hsl(var(--text-on-dark))', borderRadius: 'var(--radius-hap)', background: 'transparent', color: 'hsl(var(--text-on-dark))', font: 'inherit', fontSize: 'var(--size-caption)', fontWeight: 600, whiteSpace: 'nowrap', cursor: 'pointer' }}>
            <span aria-hidden="true">{okuyor ? '■' : '▶'}</span>{okuyor ? durdur : dinle}
          </button>
        ) : null}
        {okunacak && destekDurumu === 'yok' ?<span style={{ fontSize: 'var(--size-caption)' }}>{destekYok}</span> : null}
      </div>
    </section>
  )
}
