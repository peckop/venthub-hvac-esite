import { describe, expect, it } from 'vitest'

import type { UiDurum } from './durum'
import { ISLEM_ANAHTARI, satirIslemleri } from './eylem'
import type { TeklifKaydi } from './okuma'

const T = (durum: UiDurum, ek: Partial<TeklifKaydi> = {}): TeklifKaydi => ({
  id: 'a',
  no: 'TK-1',
  revizyon: 1,
  durum,
  kaynak: 'pdp',
  musteri: 'Örnek',
  para: 'TRY',
  vergisiz: null,
  genel: null,
  gecerlilik: null,
  gonderim: null,
  olusturma: '2026-12-20T10:00:00Z',
  siparisBagli: false,
  projeBagli: false,
  kalemler: [],
  maliyet: null,
  sorumlu: null,
  ...ek,
})

/** Satır işlemleri durum makinesine göre ÇİZİLİR (hepsi kapalı); beklenen listeler prototip belge.js:28-39'dan elle yazılmıştır. */
describe('satirIslemleri', () => {
  it.each([
    ['taslak', ['gonder', 'iptal']],
    ['gonderildi', ['kabul', 'revize', 'kayip', 'iptal']],
    ['kabul', ['siparise', 'revize']],
    ['siparise_dondu', ['revize']],
    ['suresi_doldu', ['revize']],
    ['talep', ['kayip']],
    ['kayip', []],
    ['iptal', []],
  ] as const)('%s', (durum, beklenen) => {
    expect(satirIslemleri(T(durum, { no: 'TK-1' }))).toEqual(beklenen)
  })

  it('taslaktan doğrudan kabul ve siparişe yoktur; sil yalnız numarasız ve siparişe bağsız teklifte', () => {
    expect(satirIslemleri(T('taslak'))).not.toContain('kabul')
    expect(satirIslemleri(T('taslak'))).not.toContain('siparise')
    expect(satirIslemleri(T('taslak', { no: null }))).toEqual(['gonder', 'iptal', 'sil'])
    expect(satirIslemleri(T('taslak', { no: null, siparisBagli: true }))).toEqual(['gonder', 'iptal'])
    expect(satirIslemleri(T('gonderildi'))).not.toContain('sil')
  })

  it('her işlemin sözlük anahtarı vardır', () => {
    expect(Object.keys(ISLEM_ANAHTARI).sort()).toEqual(['gonder', 'iptal', 'kabul', 'kayip', 'revize', 'sil', 'siparise'])
  })
})
