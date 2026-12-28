import { describe, expect, it } from 'vitest'

import { UI_DURUMLARI, type UiDurum } from './durum'
import { satirMenusu, siradakiAdim } from './menu'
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
  maliyet: null,
  sorumlu: null,
  ...ek,
})

const kimlikler = (t: TeklifKaydi): string[] => satirMenusu(t).map((m) => m.id)

describe('satirMenusu (prototip sırası: işler, Çoğalt, Önizle, Not/Görev, riskli, Sil)', () => {
  it('her durum için elle yazılmış beklenen sıra', () => {
    // Numara menüsü (belge.js 1320-1330) ile birleşik ortak dizi: Çoğalt, Önizle, Yazdır, Not/Görev, Numarayı kopyala (numaralıysa), Bağlantıyı kopyala.
    const ORTAK = ['cogalt', 'onizle', 'yazdir', 'not_gorev', 'no_kopyala', 'bag_kopyala']
    const beklenen: Record<string, string[]> = {
      talep: ['hazirla', 'kayip', ...ORTAK],
      taslak: ['gonder', 'kabul_taslak', 'siparise', ...ORTAK, 'iptal'],
      onay_bekliyor: ['onayla', 'reddet', ...ORTAK, 'iptal'],
      gonderildi: ['kabul', 'kayip', 'sure_doldu', ...ORTAK, 'revize', 'geri_cek'],
      kabul: ['siparise', ...ORTAK, 'revize'],
      kismi_siparis: ['siparise', 'kalani_kapat', ...ORTAK, 'revize'],
      is_emrine_dondu: ['is_emri_git', ...ORTAK, 'revize'],
      siparise_dondu: [...ORTAK, 'revize'],
      suresi_doldu: [...ORTAK, 'revize'],
      kayip: [...ORTAK],
      iptal: [...ORTAK],
    }
    for (const [durum, sira] of Object.entries(beklenen)) expect(kimlikler(T(durum as UiDurum)), durum).toEqual(sira)
  })

  it('numarasız taslakta "Numarayı kopyala" yoktur, "Bağlantıyı kopyala" vardır; çakışan madde (Çoğalt, Revize, Gönder, Sil) bir kez çıkar', () => {
    const k = kimlikler(T('taslak', { no: null }))
    expect(k).not.toContain('no_kopyala')
    expect(k).toContain('bag_kopyala')
    expect(new Set(k).size).toBe(k.length)
    const g = kimlikler(T('gonderildi'))
    expect(g.filter((x) => x === 'revize' || x === 'cogalt')).toHaveLength(2)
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

  it('siradakiAdim: prototipteki ana (ana: true) iş; elle yazılmış durum tablosu (belge.js 28-39), ana işi olmayan durumda null', () => {
    const beklenen: Record<UiDurum, string | null> = {
      talep: 'hazirla',
      taslak: 'gonder',
      onay_bekliyor: 'onayla',
      gonderildi: 'kabul',
      kabul: 'siparise',
      kismi_siparis: 'siparise',
      is_emrine_dondu: 'is_emri_git',
      // Prototipte süresi dolan teklifin tek (ve ana) işi Revize'dir (riskli listede durur, ama `ana: true`).
      suresi_doldu: 'revize',
      siparise_dondu: null,
      kayip: null,
      iptal: null,
      eski_surum: null,
    }
    for (const d of UI_DURUMLARI) expect(siradakiAdim(d)?.id ?? null, d).toBe(beklenen[d])
  })

  it('tanınan her durum menü üretir (Çoğalt/Önizle/Not her durumda var), "Aç" maddesi hiçbirinde yok', () => {
    for (const d of UI_DURUMLARI) {
      const k = kimlikler(T(d))
      expect(k, d).toEqual(expect.arrayContaining(['cogalt', 'onizle', 'not_gorev']))
      expect(k, d).not.toContain('ac')
    }
  })
})
