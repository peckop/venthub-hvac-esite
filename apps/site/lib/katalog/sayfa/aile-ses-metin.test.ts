import { describe, expect, it } from 'vitest'
import { sozluk } from '@/i18n'
import { EKSIK_ANAHTARLAR, OLCUT_ANAHTARI, sesKartAltyazisi, YEDEK_METIN } from './aile-ses-metin'

describe('sesKartAltyazisi (URN-377 A3)', () => {
  const tr = sozluk('tr')
  const en = sozluk('en')

  it('ortam yokken bugünkü altyazı: "{cap} · {m} m"; mesafe de yoksa yalnız çap', () => {
    expect(sesKartAltyazisi(tr, 'tr', 'Ø160', 3, null)).toBe('Ø160 · 3 m')
    expect(sesKartAltyazisi(tr, 'tr', 'Ø160', 3, '  ')).toBe('Ø160 · 3 m')
    expect(sesKartAltyazisi(tr, 'tr', 'Ø160', null, 'serbest alan')).toBe('Ø160')
  })

  it('ortam doluyken "{cap} · {m} m, {olcut}" (prototip ds.ses-fark-alt: "Ø160 · 3 m, serbest alan"); iki dilde', () => {
    expect(sesKartAltyazisi(tr, 'tr', 'Ø160', 3, 'serbest alan')).toBe('Ø160 · 3 m, serbest alan')
    expect(sesKartAltyazisi(en, 'en', 'Ø160', 2.5, 'free field')).toBe('Ø160 · 2.5 m, free field')
  })

  it('sözlükte olmayan anahtar yedek metne düşer; sözlükte dolu değer varsa o kazanır; EKSIK_ANAHTARLAR sözlükte bulunmaz', () => {
    for (const dil of ['tr', 'en'] as const) {
      const s: Readonly<Record<string, string | undefined>> = sozluk(dil)
      expect(EKSIK_ANAHTARLAR.filter((k) => typeof s[k] === 'string' && s[k] !== '')).toEqual([])
      expect(Object.keys(YEDEK_METIN[dil])).toEqual([...EKSIK_ANAHTARLAR])
    }
    expect(sesKartAltyazisi({ [OLCUT_ANAHTARI]: '{cap} / {m} m / {olcut}' }, 'tr', 'Ø100', 3, 'serbest alan')).toBe('Ø100 / 3 m / serbest alan')
  })
})
