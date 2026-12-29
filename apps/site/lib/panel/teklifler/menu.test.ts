import { describe, expect, it } from 'vitest'

import { UI_DURUMLARI, type UiDurum } from './durum'
import { MENU_SIMGE, numaraMenusu, satirMenusu, siradakiAdim } from './menu'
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
  it('HER ekran durumu için elle yazılmış beklenen liste (prototip belge.js DURUM.teklif 28-39 + teklifler-mantik.js 185-190; durum başına ayrı, eksiksiz)', () => {
    // Prototip sırası: durum işleri (riskli olmayanlar) · Çoğalt (eski sürümde yok) · Önizle · Not / Görev · riskli işler. Numaralı kayıt: Sil yok.
    const beklenen: Record<UiDurum, string[]> = {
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
      // Prototip eylemler0: Çoğalt `b.durum !== 'eski_surum'` koşulludur.
      eski_surum: ['onizle', 'not_gorev'],
    }
    expect(Object.keys(beklenen).sort()).toEqual([...UI_DURUMLARI].sort())
    for (const durum of UI_DURUMLARI) expect(kimlikler(T(durum)), durum).toEqual(beklenen[durum])
  })

  it('Yazdır, Numarayı kopyala ve Bağlantıyı kopyala satır menüsünde hiçbir durumda yoktur (prototipte yalnız numara menüsünde)', () => {
    for (const durum of UI_DURUMLARI) {
      for (const no of ['TK20260001', null]) {
        const k = kimlikler(T(durum, { no }))
        expect(k, `${durum}/${String(no)}`).not.toContain('yazdir')
        expect(k, `${durum}/${String(no)}`).not.toContain('no_kopyala')
        expect(k, `${durum}/${String(no)}`).not.toContain('bag_kopyala')
        expect(new Set(k).size).toBe(k.length)
      }
    }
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

  it('tanınan her durum menü üretir (Önizle/Not her durumda var, Çoğalt eski sürüm dışında), "Aç" maddesi hiçbirinde yok', () => {
    for (const d of UI_DURUMLARI) {
      const k = kimlikler(T(d))
      expect(k, d).toEqual(expect.arrayContaining(d === 'eski_surum' ? ['onizle', 'not_gorev'] : ['cogalt', 'onizle', 'not_gorev']))
      expect(k, d).not.toContain('ac')
    }
  })
})

describe('numaraMenusu (prototip belge.js `noMenuOgeler` 1320-1329: Çoğalt, Revize, Yazdır, Gönder, Numarayı kopyala, Bağlantıyı kopyala, Sil)', () => {
  const numara = (t: TeklifKaydi): string[] => numaraMenusu(t).map((m) => m.id)

  it('HER ekran durumu için elle yazılmış beklenen liste (numaralı kayıt): Çoğalt eski sürümde yok, Revize yalnız durum makinesinde revize eylemi olan durumlarda, Sil yalnız taslakta', () => {
    const beklenen: Record<UiDurum, string[]> = {
      talep: ['cogalt', 'yazdir', 'gonder', 'no_kopyala', 'bag_kopyala'],
      taslak: ['cogalt', 'yazdir', 'gonder', 'no_kopyala', 'bag_kopyala', 'sil'],
      onay_bekliyor: ['cogalt', 'yazdir', 'gonder', 'no_kopyala', 'bag_kopyala'],
      gonderildi: ['cogalt', 'revize', 'yazdir', 'gonder', 'no_kopyala', 'bag_kopyala'],
      kabul: ['cogalt', 'revize', 'yazdir', 'gonder', 'no_kopyala', 'bag_kopyala'],
      kismi_siparis: ['cogalt', 'revize', 'yazdir', 'gonder', 'no_kopyala', 'bag_kopyala'],
      is_emrine_dondu: ['cogalt', 'revize', 'yazdir', 'gonder', 'no_kopyala', 'bag_kopyala'],
      siparise_dondu: ['cogalt', 'revize', 'yazdir', 'gonder', 'no_kopyala', 'bag_kopyala'],
      suresi_doldu: ['cogalt', 'revize', 'yazdir', 'gonder', 'no_kopyala', 'bag_kopyala'],
      kayip: ['cogalt', 'yazdir', 'gonder', 'no_kopyala', 'bag_kopyala'],
      iptal: ['cogalt', 'yazdir', 'gonder', 'no_kopyala', 'bag_kopyala'],
      eski_surum: ['yazdir', 'gonder', 'no_kopyala', 'bag_kopyala'],
    }
    expect(Object.keys(beklenen).sort()).toEqual([...UI_DURUMLARI].sort())
    for (const durum of UI_DURUMLARI) expect(numara(T(durum)), durum).toEqual(beklenen[durum])
  })

  it('numarasız kayıtta (taslak) Numarayı kopyala yoktur, Bağlantıyı kopyala vardır', () => {
    for (const durum of UI_DURUMLARI) {
      const k = numara(T(durum, { no: null }))
      expect(k, durum).not.toContain('no_kopyala')
      expect(k, durum).toContain('bag_kopyala')
    }
    expect(numara(T('taslak', { no: null }))).toEqual(['cogalt', 'yazdir', 'gonder', 'bag_kopyala', 'sil'])
  })

  it('adlar prototipteki sözlük anahtarlarıdır; yalnız Sil tehlikelidir, hiçbir ad "…" ile bitmez', () => {
    const m = numaraMenusu(T('taslak'))
    expect(m.map((x) => [x.id, x.anahtarlar.join('/')])).toEqual([
      ['cogalt', 'nm.cogalt'],
      ['yazdir', 'nm.yazdir'],
      ['gonder', 'gp.tek'],
      ['no_kopyala', 'nm.no-kopyala'],
      ['bag_kopyala', 'nm.bag-kopyala'],
      ['sil', 'nm.sil'],
    ])
    expect(numaraMenusu(T('gonderildi')).find((x) => x.id === 'revize')?.anahtarlar).toEqual(['nm.revize'])
    expect(m.filter((x) => x.tehlike).map((x) => x.id)).toEqual(['sil'])
    expect(m.every((x) => !x.uc)).toBe(true)
  })

  it('satır menüsü bu işten etkilenmez: satırda Yazdır ve kopyalama maddeleri hiçbir durumda yok', () => {
    for (const durum of UI_DURUMLARI) expect(kimlikler(T(durum))).not.toContain('yazdir')
  })

  it('her menü maddesinin prototip simgesi tanımlı: simgesiz işler açıkça null (kopyalama, hazırla, işaretleme, Önizle)', () => {
    // Prototip islemSimgeAd sonuçları (TR adlara regex koşturuldu): bu eşleme prototiple birebir kalmalı.
    expect(MENU_SIMGE).toMatchObject({
      gonder: 'ileri',
      kabul_taslak: 'onay',
      kabul: 'onay',
      siparise: 'teklif-listesi',
      cogalt: 'arti',
      not_gorev: 'iletisim',
      yazdir: 'indir-pdf',
      iptal: 'kaldir',
      sil: 'kaldir',
      revize: 'duzenle',
      is_emri_git: 'ayar',
      onizle: null,
      no_kopyala: null,
      bag_kopyala: null,
    })
    // Menüde çıkabilen her madde eşlemede var (yeni madde eklenip simgesi unutulmasın).
    for (const durum of UI_DURUMLARI) {
      for (const madde of [...satirMenusu(T(durum)), ...numaraMenusu(T(durum))]) expect(MENU_SIMGE).toHaveProperty(madde.id)
    }
  })
})
