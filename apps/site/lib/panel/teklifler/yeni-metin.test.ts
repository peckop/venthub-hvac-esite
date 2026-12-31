import { describe, expect, it } from 'vitest'

import { YENI_SOZLUK_ANAHTARLARI, YENI_YEREL_METINLER, yeniTeklifMetniDilden } from './yeni-metin'

describe('yeni teklif sözlüğü', () => {
  it('iki dilde aynı yerel anahtarlar, hiçbiri boş değil', () => {
    expect(Object.keys(YENI_YEREL_METINLER.en).sort()).toEqual(Object.keys(YENI_YEREL_METINLER.tr).sort())
    for (const d of ['tr', 'en'] as const) for (const [a, v] of Object.entries(YENI_YEREL_METINLER[d])) expect(v, `${d}:${a}`).not.toBe('')
  })
  it('üretilmiş sözlükteki prototip anahtarları iki dilde var', () => {
    for (const d of ['tr', 'en'] as const) {
      const m = yeniTeklifMetniDilden(d)
      for (const a of YENI_SOZLUK_ANAHTARLARI) expect(m[a], `${d}:${a}`).toBeTruthy()
    }
  })
  it('yer tutucular iki dilde aynıdır', () => {
    const yer = (s: string) => (s.match(/\{[a-z]+\}/g) ?? []).sort().join()
    for (const [a, v] of Object.entries(YENI_YEREL_METINLER.tr)) expect(yer((YENI_YEREL_METINLER.en as Record<string, string>)[a] ?? ''), a).toBe(yer(v))
  })
})
