'use client'

import React from 'react'
import { SelectField } from '../form/SelectField'
import { TextField } from '../form/TextField'
import { Button } from '../button/Button'
import { sozluk, type Metin } from './metin'

/* CostSplit · Dağıtım (f-134 · OPS-586) — bir gideri yüzdeyle birden çok şube, departman ya da projeye paylaştırır (Odoo analytic distribution).
 * Tek parça: alış faturası, satınalma siparişi ve masraf fişi aynı denetimi kullanır. Tür başına toplam %100 olmalı (çağıran denetler: VHMasraf.dagitimHata);
 * boş liste = belgenin kendi alanı (tam pay). Ürüne özgü bir şey bilmez: türler, seçenekler ve yazılar çağırandan. */
export interface CostSplitSatir { tur: string; id: string; yuzde: string | number }
export interface CostSplitProps {
  satirlar: CostSplitSatir[]
  /** Dağıtılabilecek türler ve her türün kayıtları (şubeler, departmanlar, projeler). */
  turler: Array<{ id: string; ad: string; secenekler: Array<{ deger: string; ad: string }> }>
  onDegis?: (satirlar: CostSplitSatir[]) => void
  /** Kesilmiş belgede salt okunur. */
  salt?: boolean
  /** Yazılar; verilmezse `metin`den (cs.*). toplam(türAdı, yüzde) tür başına toplam satırı. */
  etiketler?: { baslik?: string; aciklama?: string; tur?: string; kayit?: string; yuzde?: string; ekle?: string; kaldir?: string; toplam?: (tur: string, yuzde: number) => string }
  /** Sözlük (cs.baslik, cs.tur, cs.kayit, cs.yuzde, cs.ekle, cs.kaldir, cs.toplam). */
  metin?: Metin
  hata?: string
  style?: React.CSSProperties
}

/** Tür başına yüzde toplamı, iki ondalığa yuvarlı (arşiv: Math.round(x * 100) / 100). Türsüz satır sayılmaz. */
export function dagitimToplamlari(satirlar: CostSplitSatir[]): Record<string, number> {
  const T: Record<string, number> = {}
  satirlar.forEach((x) => { if (x && x.tur) T[x.tur] = (T[x.tur] || 0) + (Number(x.yuzde) || 0) })
  return Object.fromEntries(Object.entries(T).map(([k, v]) => [k, Math.round(v * 100) / 100]))
}

export function CostSplit({ satirlar = [], turler = [], onDegis, salt = false, etiketler = {}, metin, hata = '', style }: CostSplitProps) {
  const M = sozluk(metin)
  const E = { baslik: M('cs.baslik'), aciklama: '', tur: M('cs.tur'), kayit: M('cs.kayit'), yuzde: M('cs.yuzde', null, '%'), ekle: M('cs.ekle', null, '+'), kaldir: M('cs.kaldir', null, '×'), toplam: (t: string, n: number) => M('cs.toplam', { tur: t, n }, t + ': %' + n), ...etiketler }
  const yaz = (L: CostSplitSatir[]) => onDegis?.(L)
  const T = dagitimToplamlari(satirlar)
  /* Toplam 100'den farkı ham değerle ölçülür (arşivdeki eşik 0,01). */
  const ham = (tur: string) => satirlar.reduce((a, x) => a + (x && x.tur === tur ? Number(x.yuzde) || 0 : 0), 0)
  const turAd = (id: string) => turler.find((t) => t.id === id)?.ad || id
  return (
    <div data-cost-split="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', fontFamily: 'var(--font-sans)', ...style }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)' }}>
        <span style={{ fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--text-strong))' }}>{E.baslik}</span>
        {E.aciklama ? <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))', textWrap: 'pretty' }}>{E.aciklama}</span> : null}
      </div>
      {satirlar.map((x, i) => {
        const tr = turler.find((t) => t.id === x.tur) ?? turler[0] ?? { secenekler: [] }
        const deg = (o: Partial<CostSplitSatir>) => yaz(satirlar.map((y, j) => (j === i ? { ...y, ...o } : y)))
        return (
          <div key={i} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,2fr) 88px auto', gap: 'var(--bosluk-8)', alignItems: 'end' }}>
            <SelectField hucre etiket={E.tur} secenekler={turler.map((t) => ({ deger: t.id, ad: t.ad }))} secili={x.tur} onSec={(v) => { if (!salt) deg({ tur: v, id: '' }) }} />
            <SelectField hucre etiket={E.kayit} aranir={tr.secenekler.length > 8} secenekler={[{ deger: '', ad: '—' }, ...tr.secenekler]} secili={x.id || ''} onSec={(v) => { if (!salt) deg({ id: v }) }} />
            <TextField hucre etiket={E.yuzde} deger={x.yuzde == null ? '' : String(x.yuzde)} onDeger={(v) => { if (!salt) deg({ yuzde: String(v).replace(/[^\d.,]/g, '').replace(',', '.').slice(0, 6) }) }} />
            {salt ? <span /> : <Button tur="sade" type="button" aria-label={E.kaldir} title={E.kaldir} onClick={() => yaz(satirlar.filter((_, j) => j !== i))}>×</Button>}
          </div>
        )
      })}
      {Object.keys(T).length ? <div role="status" style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-12)', fontSize: 'var(--size-caption)', fontWeight: 600 }}>{Object.entries(T).map(([k, v]) => <span key={k} style={{ color: Math.abs(ham(k) - 100) > 0.01 ? 'hsl(var(--status-danger))' : 'hsl(var(--text-body))' }}>{E.toplam(turAd(k), v)}</span>)}</div> : null}
      {hata ? <p role="alert" style={{ margin: 0, fontSize: 'var(--size-caption)', fontWeight: 600, color: 'hsl(var(--status-danger))' }}>{hata}</p> : null}
      {salt || !turler.length ? null : <div><Button tur="baglanti" type="button" onClick={() => yaz(satirlar.concat([{ tur: turler[0]?.id ?? '', id: '', yuzde: '' }]))}>{E.ekle}</Button></div>}
    </div>
  )
}
