import { describe, expect, it } from 'vitest'
import { aileFarkSatirlari, aileModelleri, aileSesKartlari, aileVarsayilanEgri, seriKartiKisaMetni, seriMakaleSayilari, sesOrani } from './aile-gorunum'
import type { EgriKademesi } from './model-sayfasi'
import type { SeriModeli, SeriSayfasi } from './seri-sayfasi'

/** Beklenen değerler düz yazıdır (bağımsız kaynak: şartname AL-26, AL-29, AL-38; canlı Lineo ölçümü). */

function model(sku: string, cap: number, debi: number | null, ek: Partial<SeriModeli> = {}): SeriModeli {
  return { sku, ad: sku, degerler: [], suz: { cap }, gorseller: [], adlar: { tr: sku, en: sku }, adresler: { tr: null, en: null }, debi, egri: [], ...ek }
}

function seri(modeller: SeriModeli[], ek: Partial<SeriSayfasi> = {}): SeriSayfasi {
  return {
    ad: 'Seri', adres: '/tr/urunler/x', tanim: null, kategoriler: [], ustAile: null, modelSayisi: modeller.length, modeller, sutunlar: ['debi'], suzgecler: [],
    ozet: { ses: null, cap: null, debi: null, basinc: null }, ses: [], sesTablosuVar: false, egri: null, ailedekiler: [], tur: null, olcu: null, kayit: null, kasalar: [], ...ek,
  }
}

const hiz = (db: number[]) => db.map((d, i) => ({ ad: `${i + 1}`, db: d }))

describe('aileModelleri', () => {
  it('model listeleri birleşir; süzgeç seçenekleri toplanır, sayılar toplanır, tek seçenekli grup düşer', () => {
    const a = seri([model('A', 100, 200)], { suzgecler: [{ id: 'cap', baslik: 'Çap', secenekler: [{ deger: 100, ad: '100', n: 1 }, { deger: 150, ad: '150', n: 2 }] }] })
    const b = seri([model('B', 100, 300)], { suzgecler: [{ id: 'cap', baslik: 'Çap', secenekler: [{ deger: 100, ad: '100', n: 1 }] }, { id: 'koruma', baslik: 'IP', secenekler: [{ deger: 'IPX4', ad: 'IPX4', n: 1 }] }] })
    const r = aileModelleri([a, b])
    expect(r.modeller.map((m) => m.sku)).toEqual(['A', 'B'])
    expect(r.suzgecler).toHaveLength(1)
    expect(r.suzgecler[0]?.secenekler).toEqual([{ deger: 100, ad: '100', n: 2 }, { deger: 150, ad: '150', n: 2 }])
  })
})

describe('seri makalesi sayıları ve kapak kartı (AL-26, AL-29)', () => {
  const lineo = seri([model('A', 100, 200), model('B', 315, 2590)], { ozetSayi: { ses: 37.9, capAlt: 100, capUst: 315, debi: 2590, basinc: 559 } })
  it('debi aralığı, en yüksek basınç, en düşük ses (TR biçimi)', () => {
    expect(seriMakaleSayilari(lineo, 'tr', { debi: 'Debi', basinc: 'Basınç', ses: 'Ses' })).toEqual([
      { v: '200–2.590 m³/h', e: 'Debi' },
      { v: '559 Pa', e: 'Basınç' },
      { v: '37,9 dB(A)', e: 'Ses' },
    ])
    expect(seriKartiKisaMetni(lineo, 'tr')).toBe('200–2.590 m³/h · 37,9 dB(A)')
  })
  it('veri olmayan sayı çıkmaz; hiç veri yoksa kart alt satırı null', () => {
    const bos = seri([model('A', 100, null)])
    expect(seriMakaleSayilari(bos, 'tr', { debi: 'D', basinc: 'B', ses: 'S' })).toEqual([])
    expect(seriKartiKisaMetni(bos, 'tr')).toBeNull()
  })
})

describe('aileFarkSatirlari', () => {
  it('hiçbir seride değeri olmayan satır çıkmaz; motor tipleri birleşir', () => {
    const a = seri([model('A', 100, 1, { motor: 'AC' }), model('B', 100, 1, { motor: 'EC' })], { ozet: { ses: '30,0', cap: 'Ø100', debi: '800', basinc: null } })
    const b = seri([model('C', 100, 1)], { ozet: { ses: '25,0', cap: 'Ø100', debi: '900', basinc: null } })
    const s = aileFarkSatirlari([a, b], { cap: 'Çap', debi: 'En çok debi', ses: 'Ses', motor: 'Motor' })
    expect(s.map((x) => x.ad)).toEqual(['Çap', 'En çok debi', 'Ses', 'Motor'])
    expect(s[3]?.degerler).toEqual(['AC · EC', null])
    const yalnizCap = aileFarkSatirlari([seri([model('A', 100, 1)], { ozet: { ses: null, cap: 'Ø100', debi: null, basinc: null } }), seri([])], { cap: 'Çap', debi: 'D', ses: 'S', motor: 'M' })
    expect(yalnizCap.map((x) => x.ad)).toEqual(['Çap'])
  })
})

describe('aileSesKartlari (AL-37/38)', () => {
  const a = seri([model('A1', 100, 1), model('A2', 150, 1)], { ses: [{ sku: 'A1', ad: 'A1', hizlar: hiz([20, 30]) }, { sku: 'A2', ad: 'A2', hizlar: hiz([22, 35]) }] })
  const b = seri([model('B1', 100, 1)], { ses: [{ sku: 'B1', ad: 'B1', hizlar: hiz([18, 25]) }] })
  it('yalnız ≥2 serinin ses değeri olduğu çap; değer = en yüksek hız, en sessiz seri işaretli, oran değer/80', () => {
    const k = aileSesKartlari([a, b], ['Lineo', 'Quiet'], 'tr', (cap) => `${cap} · 3 m`)
    expect(k).toHaveLength(1)
    expect(k[0]?.baslik).toBe('Ø100 · 3 m')
    expect(k[0]?.satirlar).toEqual([
      { ad: 'Lineo', deger: '30,0 dB(A)', oran: 30 / 80, enSessiz: false },
      { ad: 'Quiet', deger: '25,0 dB(A)', oran: 25 / 80, enSessiz: true },
    ])
  })
  it('ses verisi yoksa kart yok; oran en az 0,04', () => {
    expect(aileSesKartlari([seri([model('A', 100, 1)]), seri([model('B', 100, 1)])], ['a', 'b'], 'tr', (c) => c)).toEqual([])
    expect(sesOrani(1)).toBe(0.04)
    expect(sesOrani(40)).toBe(0.5)
  })
})

describe('aileVarsayilanEgri (AL-40)', () => {
  it('eğrisi olan en yüksek debili model; hiç eğri yoksa null', () => {
    const egri: EgriKademesi[] = [{ ad: 'H1', pq: [[0, 100], [100, 0]] }]
    const a = seri([model('A', 100, 300, { egri }), model('B', 315, 2890, { egri }), model('C', 200, 5000)])
    expect(aileVarsayilanEgri([a])?.sku).toBe('B')
    expect(aileVarsayilanEgri([a])?.cap).toBe(315)
    expect(aileVarsayilanEgri([seri([model('A', 100, 300)])])).toBeNull()
  })
})
