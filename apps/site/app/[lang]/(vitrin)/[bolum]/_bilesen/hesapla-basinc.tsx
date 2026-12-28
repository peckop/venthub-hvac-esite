'use client'

import React from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ds/button/Button'
import { QuoteRequestButton } from '@/components/ds/button/QuoteRequestButton'
import { PageTitle } from '@/components/ds/cover/PageTitle'
import { SelectField } from '@/components/ds/form/SelectField'
import { TextField } from '@/components/ds/form/TextField'
import { Card } from '@/components/ds/surface/Card'
import { HAT_CAPLARI, HAT_ELEMANLARI, hatHesapla, kanalMi, sayiYaz, turDegistir, VARSAYILAN_HAT, yeniKanalSatiri, yerSecimi, type HatSatiri, type HatTip } from '@/lib/hesaplayici/hesap'
import { sorguluAdres, type HesaplaMetinFn } from './hesapla-ortak'

/**
 * Hesapla: Basınç kaybı kartı (TSR-166, HS-26…HS-58; prototip H:19-31, H:116-140, H:152-158). Formül `components/ds/data/basinc.ts`'te tek kopya;
 * hattın sayfaya bağlanışı `lib/hesaplayici/hesap.ts` `hatHesapla`. Çizilmeyenler (OPS kararı): `ds.bk-not`, eleman notu, hız uzun uyarısı, hat debisi altı notu.
 */

export interface HesaplaBasincKartiProps {
  A: HesaplaMetinFn
  dil: 'TR' | 'EN'
  /** Hava debisi kartındaki Q (hat debisi kutusu boşsa kullanılır). */
  Q: number | null
  /** "Uygun fanları göster": ürün grubu adresi; `ihtD`/`ihtP` sorgusu eklenir (süzmeyi okumak Ürün'ün işi, HS-143). */
  fanHref: string
  /** "Bu hatla teklif iste": teklif formu adresi; `ihtD`/`ihtP` sorgusu eklenir (alıcı taraf Satış, HS-144). */
  teklifHref: string
}

const SUTUNLAR = '24px minmax(170px,1.3fr) minmax(150px,1fr) 76px repeat(3,62px) 84px 36px' /* URN-422 (25): "Giriş/çıkış" sütunu 62'den 84 px, başlık tek satır */
const BASLIK_HUCRESI: React.CSSProperties = { fontSize: 'var(--size-overline)', fontWeight: 600, letterSpacing: '0.04em', color: 'hsl(var(--text-body))', textAlign: 'right' }

export function HesaplaBasincKarti({ A, dil, Q, fanHref, teklifHref }: HesaplaBasincKartiProps) {
  const router = useRouter()
  const yer = yerSecimi(dil)
  const [hat, setHat] = React.useState<readonly HatSatiri[]>(VARSAYILAN_HAT)
  const [sira, setSira] = React.useState(VARSAYILAN_HAT.length)
  const [hDebi, setHDebi] = React.useState('')
  const odak = React.useRef<number | null>(null)
  const tabloRef = React.useRef<HTMLDivElement | null>(null)

  /* "+ Satır ekle" sonrası odak yeni satıra geçer: DOM ile eşitleme (dış sistem), durum yazmaz. */
  React.useEffect(() => {
    const id = odak.current
    if (id === null) return
    odak.current = null
    const satir = tabloRef.current?.querySelector<HTMLElement>('[data-satir-id="' + String(id) + '"]')
    satir?.querySelector<HTMLElement>('button, input, select, [tabindex="0"]')?.focus()
  }, [hat])

  const S = hatHesapla(hat, hDebi, Q)
  const fmt = (x: number | null, n = 0): string => sayiYaz(x, yer, n)
  const koy = (id: number, o: Partial<HatSatiri>): void => setHat((h) => h.map((r) => (r.id === id ? { ...r, ...o } : r)))
  const ekle = (): void => {
    const id = sira + 1
    setSira(id)
    odak.current = id
    setHat((h) => [...h, yeniKanalSatiri(id)])
  }
  const tipSecenekleri = [
    { deger: 'yuvarlak', ad: A('ds.bk-kanal-yuvarlak') },
    { deger: 'dikdortgen', ad: A('ds.bk-kanal-dik') },
    ...HAT_ELEMANLARI.map((e) => ({ deger: e, ad: A('ds.bk-el-' + e) })),
  ]
  const capSecenekleri = HAT_CAPLARI.map((c) => ({ deger: String(c), ad: 'Ø' + String(c) }))
  const tc = (r: HatSatiri, a: 'a' | 'b' | 'boy' | 'dirsek' | 'te' | 'damper' | 'gc', etiket: string, ek?: { yerTutucu?: string; sayiAdim: { min: number; max: number; adim?: number } }) => (
    <TextField hucre sayisal etiket={etiket} deger={r[a] ?? ''} onDeger={(v) => koy(r.id, { [a]: v })} {...(ek?.yerTutucu === undefined ? {} : { yerTutucu: ek.yerTutucu })} {...(ek ? { sayiAdim: ek.sayiAdim } : {})} />
  )
  const topYazi = fmt(S.topPa) + ' Pa'
  const fanVar = Boolean(S.HQ && S.TOP > 0)
  const sorgu = { ihtD: S.HQ ? String(S.HQ) : undefined, ihtP: S.TOP ? String(S.topPa) : undefined }
  const teklifAc = (): void => router.push(sorguluAdres(teklifHref, sorgu))

  return (
    <Card>
      <section data-hesap="basinc" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)', minWidth: 0 }}>
        <PageTitle kart seviye={2} baslik={A('ds.bk-baslik')} alt={A('ds.bk-alt')} />
        <div data-bk-izgara="" style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-20)', alignItems: 'flex-start' }}>
          <div data-bk-tablo="" ref={tabloRef} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', minWidth: 0, flex: '1 1 680px' }}>
            <div role="table" aria-label={A('ds.bk-baslik')} style={{ overflowX: 'auto', overflowY: 'hidden', margin: '0 calc(-1 * var(--bosluk-6))', padding: '0 var(--bosluk-6)' }}>
              <div style={{ minWidth: 680, display: 'flex', flexDirection: 'column' }}>
                <div role="row" style={{ display: 'grid', gridTemplateColumns: SUTUNLAR, gap: 'var(--bosluk-8)', alignItems: 'center', minHeight: 36, padding: '0 var(--bosluk-8)', background: 'hsl(var(--p2-tint))', borderRadius: 'var(--radius-kucuk)' }}>
                  <span role="columnheader" style={{ ...BASLIK_HUCRESI, textAlign: 'left' }}>#</span>
                  <span role="columnheader" style={{ ...BASLIK_HUCRESI, textAlign: 'left' }}>{A('ds.bk-k-parca')}</span>
                  <span role="columnheader" style={{ ...BASLIK_HUCRESI, textAlign: 'left' }}>{A('ds.bk-k-olcu')}</span>
                  <span role="columnheader" style={BASLIK_HUCRESI}>{A('ds.bk-k-boy')}</span>
                  <span role="columnheader" style={BASLIK_HUCRESI}>{A('ds.bk-k-dirsek')}</span>
                  <span role="columnheader" style={BASLIK_HUCRESI}>{A('ds.bk-k-te')}</span>
                  <span role="columnheader" style={BASLIK_HUCRESI}>{A('ds.bk-k-damper')}</span>
                  <span role="columnheader" style={BASLIK_HUCRESI}>{A('ds.bk-k-gc')}</span>
                  <span role="columnheader" aria-label={A('ds.bk-sil-l')}></span>
                </div>
                {hat.map((r, i) => {
                  const kanal = kanalMi(r)
                  return (
                    <div key={r.id} role="row" data-hat-satir="" data-satir-id={r.id} style={{ display: 'grid', gridTemplateColumns: SUTUNLAR, gap: 'var(--bosluk-8)', alignItems: 'center', minHeight: 48, padding: '0 var(--bosluk-8)', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-row))' }}>
                      <span role="cell" style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{String(i + 1).padStart(2, '0')}</span>
                      <span role="cell" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)', minWidth: 0 }}>
                        <SelectField hucre etiket={A('ds.bk-k-parca')} secenekler={tipSecenekleri} secili={r.tip} onSec={(v) => setHat((h) => h.map((y) => (y.id === r.id ? turDegistir(y, v as HatTip) : y)))} />
                        {S.hizUyarisi[i] === true ? <span style={{ fontSize: 'var(--size-overline)', fontWeight: 600, color: 'hsl(var(--action-terracotta-deep))' }}>{A('ds.bk-hiz-kisa')}</span> : null}
                      </span>
                      {r.tip === 'yuvarlak' ? (
                        <span role="cell"><SelectField hucre etiket={A('ds.bk-cap')} secenekler={capSecenekleri} secili={r.cap ?? null} onSec={(v) => koy(r.id, { cap: v })} /></span>
                      ) : null}
                      {r.tip === 'dikdortgen' ? (
                        <span role="cell" style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto minmax(0,1fr)', alignItems: 'center', gap: 'var(--bosluk-4)' }}>
                          {tc(r, 'a', A('ds.bk-genislik'), { yerTutucu: 'a', sayiAdim: { min: 50, max: 3000, adim: 50 } })}
                          <span aria-hidden="true" style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>×</span>
                          {tc(r, 'b', A('ds.bk-yukseklik'), { yerTutucu: 'b', sayiAdim: { min: 50, max: 3000, adim: 50 } })}
                        </span>
                      ) : null}
                      {kanal ? (
                        <>
                          <span role="cell">{tc(r, 'boy', A('ds.bk-boy'), { sayiAdim: { min: 0, max: 500, adim: 0.5 } })}</span>
                          <span role="cell">{tc(r, 'dirsek', A('ds.bk-dirsek'), { sayiAdim: { min: 0, max: 50 } })}</span>
                          <span role="cell">{tc(r, 'te', A('ds.bk-te'), { sayiAdim: { min: 0, max: 50 } })}</span>
                          <span role="cell">{tc(r, 'damper', A('ds.bk-damper'), { sayiAdim: { min: 0, max: 50 } })}</span>
                          <span role="cell">{tc(r, 'gc', A('ds.bk-gc'), { sayiAdim: { min: 0, max: 2 } })}</span>
                        </>
                      ) : (
                        <span role="cell" style={{ gridColumn: '3 / 9' }}></span>
                      )}
                      <span role="cell">
                        <Button tur="baglanti" onClick={() => setHat((h) => h.filter((y) => y.id !== r.id))} aria-label={A('ds.bk-sil-l')}>×</Button>
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
            <div>
              <Button tur="baglanti" onClick={ekle}>{A('ds.bk-satir-ekle')}</Button>
            </div>
          </div>
          <aside aria-label={A('ds.bk-sonuc')} style={{ flex: '1 1 280px', maxWidth: 340, boxSizing: 'border-box', position: 'sticky', top: 'calc(var(--kabuk-ust, 0px) + var(--bosluk-14))', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)', padding: 'var(--bosluk-16)', borderRadius: 'var(--radius-kart)', background: 'hsl(var(--surface-page))', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))' }}>
            <div>
              <TextField etiket={A('ds.bk-hat-debi')} birim="m³/h" sayisal deger={hDebi} onDeger={setHDebi} sayiAdim={{ min: 0, max: 100000, adim: 25 }} yerTutucu={Q ? fmt(Q) : ''} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)', paddingTop: 'var(--bosluk-12)', borderTop: 'var(--cizgi-ince) solid hsl(var(--border-row))' }}>
              <span style={{ fontSize: 'var(--size-caption)', fontWeight: 600, color: 'hsl(var(--text-body))' }}>{A('ds.bk-sonuc-toplam')}</span>
              <b aria-live="polite" style={{ fontSize: 'var(--size-h1)', lineHeight: 1.1, fontVariantNumeric: 'tabular-nums', color: 'hsl(var(--text-strong))' }}>{topYazi}</b>
              <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))', fontVariantNumeric: 'tabular-nums' }}>{S.HQ ? A('ds.bk-nokta', { q: fmt(S.HQ), p: fmt(S.topPa) }) : ''}</span>
            </div>
            <Button tur="cerceveli" tam disabled={!fanVar} href={sorguluAdres(fanHref, { ihtD: sorgu.ihtD, ihtP: String(S.topPa) })}>{A('ds.bk-fan-bul')}</Button>
            <QuoteRequestButton boyut="etiket" tam etiket={A('ds.bk-teklif-iste')} eklendiGoster={false} onClick={teklifAc} />
          </aside>
        </div>
      </section>
    </Card>
  )
}
