import { describe, expect, it } from 'vitest'

import { UI_DURUMLARI, type UiDurum } from './durum'
import { satirMenusu } from './menu'
import type { TeklifKaydi } from './okuma'

const T = (durum: UiDurum, ek: Partial<TeklifKaydi> = {}): TeklifKaydi => ({
  id: 'id-1',
  no: 'TK20260001',
  revizyon: 1,
  durum,
  kaynak: 'pdp',
  musteri: 'Örnek',
  para: 'TRY',
  vergisiz: 100,
  genel: 120,
  gecerlilik: null,
  gonderim: null,
  olusturma: '2026-12-20T10:00:00Z',
  siparisBagli: false,
  projeBagli: false,
  kalemler: [],
  kar: null,
  sorumlu: null,
  ...ek,
})

const kimlikler = (t: TeklifKaydi): string[] => satirMenusu(t).map((m) => m.id)

describe('satirMenusu (prototip sırası: işler, Çoğalt, Önizle, Not/Görev, riskli, Sil)', () => {
  it('her durum için elle yazılmış beklenen sıra', () => {
    const beklenen: Record<string, string[]> = {
      talep: ['hazirla', 'kayip', 'cogalt', 'onizle', 'not_gorev'],
      taslak: ['gonder', 'kabul_taslak', 'siparise', 'cogalt', 'onizle', 'not_gorev', 'iptal'],
      onay_bekliyor: ['onayla', 'reddet', 'cogalt', 'onizle', 'not_gorev', 'iptal'],
      gonderildi: ['kabul', 'kayip', 'sure_doldu', 'cogalt', 'onizle', 'not_gorev', 'revize', 'geri_cek'],
      kabul: ['siparise', 'cogalt', 'onizle', 'not_gorev', 'revize'],
      kismi_siparis: ['siparise', 'kalani_kapat', 'cogalt', 'onizle', 'not_gorev', 'revize'],
      is_emrine_dondu: ['is_emri_git', 'cogalt', 'onizle', 'not_gorev', 'revize'],
      siparise_dondu: ['cogalt', 'onizle', 'not_gorev', 'revize'],
      suresi_doldu: ['cogalt', 'onizle', 'not_gorev', 'revize'],
      kayip: ['cogalt', 'onizle', 'not_gorev'],
      iptal: ['cogalt', 'onizle', 'not_gorev'],
    }
    for (const [durum, sira] of Object.entries(beklenen)) expect(kimlikler(T(durum as UiDurum)), durum).toEqual(sira)
  })

  it('Sil yalnız numarasız ve siparişe bağsız teklifte, hep en sonda', () => {
    expect(kimlikler(T('taslak', { no: null })).at(-1)).toBe('sil')
    expect(kimlikler(T('taslak', { no: 'TK20260001' }))).not.toContain('sil')
    expect(kimlikler(T('taslak', { no: null, siparisBagli: true }))).not.toContain('sil')
  })

  it('riskli maddeler "…" ile biter ve tehlikelidir; Not/Görev iki anahtarı birleştirir', () => {
    const m = satirMenusu(T('gonderildi'))
    expect(m.filter((x) => x.tehlike).map((x) => [x.id, x.uc])).toEqual([['revize', true], ['geri_cek', true]])
    expect(m.find((x) => x.id === 'not_gorev')?.anahtarlar).toEqual(['cp.y-not', 'cp.y-gorev'])
  })

  it('tanınan her durum menü üretir (Çoğalt/Önizle/Not her durumda var), "Aç" maddesi hiçbirinde yok', () => {
    for (const d of UI_DURUMLARI) {
      const k = kimlikler(T(d))
      expect(k, d).toEqual(expect.arrayContaining(['cogalt', 'onizle', 'not_gorev']))
      expect(k, d).not.toContain('ac')
    }
  })
})
