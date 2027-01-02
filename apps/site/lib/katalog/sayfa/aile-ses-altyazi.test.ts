import { describe, expect, it } from 'vitest'
import { SERBEST_ALAN_3M_SERILERI, sesKartAltyazisi } from './aile-ses-altyazi'

/** Beklenen metinler düz yazıdır: sözlükteki `ds.ses-fark-alt` (tr.ts:2017, en.ts:2017) ve `ses.fark-alt-mesafe` değerleri. */
const S_TR = { 'ds.ses-fark-alt': '{cap} · 3 m, serbest alan', 'ses.fark-alt-mesafe': '{cap} · {m} m' }
const S_EN = { 'ds.ses-fark-alt': '{cap} · 3 m, free field', 'ses.fark-alt-mesafe': '{cap} · {m} m' }

describe('sesKartAltyazisi (URN-377 A3: "serbest alan" kaynaklı seride yazılır)', () => {
  it('Lineo Quiet iki seri, 3 m: "serbest alan" (iki dil)', () => {
    const k = ['vortice-lineo-quiet', 'vortice-lineo-quiet-es']
    expect(sesKartAltyazisi(S_TR, 'tr', 'Ø160', 3, k)).toBe('Ø160 · 3 m, serbest alan')
    expect(sesKartAltyazisi(S_EN, 'en', 'Ø160', 3, k)).toBe('Ø160 · 3 m, free field')
  })

  it('karışık kart (biri kaynaksız seri): "serbest alan" yok, bugünkü "{cap} · 3 m"', () => {
    expect(sesKartAltyazisi(S_TR, 'tr', 'Ø100', 3, ['vortice-lineo-quiet', 'vortice-ca-in-line'])).toBe('Ø100 · 3 m')
    expect(sesKartAltyazisi(S_TR, 'tr', 'Ø100', 3, ['vortice-ca-in-line', 'vortice-ca-in-line-quiet'])).toBe('Ø100 · 3 m')
  })

  it('mesafe 3 m değil: "{cap} · {m} m" (Lineo serileri olsa da)', () => {
    expect(sesKartAltyazisi(S_TR, 'tr', 'Ø160', 2, ['vortice-lineo-quiet', 'vortice-lineo-quiet-es'])).toBe('Ø160 · 2 m')
    expect(sesKartAltyazisi(S_TR, 'tr', 'Ø160', 1.5, ['vortice-lineo'])).toBe('Ø160 · 1,5 m')
    expect(sesKartAltyazisi(S_EN, 'en', 'Ø160', 1.5, ['vortice-lineo'])).toBe('Ø160 · 1.5 m')
  })

  it('mesafe null: yalnız çap', () => {
    expect(sesKartAltyazisi(S_TR, 'tr', 'Ø160', null, ['vortice-lineo-quiet'])).toBe('Ø160')
  })

  it('seri listesi boşsa kaynak kanıtı yok sayılır', () => {
    expect(sesKartAltyazisi(S_TR, 'tr', 'Ø160', 3, [])).toBe('Ø160 · 3 m')
  })

  it('sabit: katalog sayfaları 12, 18, 28 ve 34 ile eşleşen dört Lineo serisi', () => {
    expect([...SERBEST_ALAN_3M_SERILERI].sort()).toEqual(['vortice-lineo', 'vortice-lineo-es', 'vortice-lineo-quiet', 'vortice-lineo-quiet-es'])
  })
})
