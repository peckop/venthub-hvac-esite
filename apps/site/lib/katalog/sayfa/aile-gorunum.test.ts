import { describe, expect, it } from 'vitest'
import { aileFarkSatirlari, aileKiyasSatirlari, aileModelleri, aileSesKartlari, aileVarsayilanEgri, seriKartiKisaMetni, seriMakaleSayilari, sesOrani } from './aile-gorunum'
import type { EgriKademesi } from './model-sayfasi'
import { SERI_SUZGEC, type SeriModeli, type SeriSayfasi } from './seri-sayfasi'
import { seriSuzgecEtiketleri } from './seri-sayfasi-metin'

/** Beklenen değerler düz yazıdır (bağımsız kaynak: şartname AL-26, AL-29, AL-38; canlı Lineo ölçümü). */

function model(sku: string, cap: number, debi: number | null, ek: Partial<SeriModeli> = {}): SeriModeli {
  return { sku, ad: sku, degerler: [], suz: { cap }, gorseller: [], adlar: { tr: sku, en: sku }, adresler: { tr: null, en: null }, debi, egri: [], ...ek }
}

function seri(modeller: SeriModeli[], ek: Partial<SeriSayfasi> = {}): SeriSayfasi {
  return {
    ad: 'Seri', adres: '/tr/urunler/x', tanim: null, kategoriler: [], ustAile: null, modelSayisi: modeller.length, modeller, sutunlar: ['debi'], suzgecler: [],
    ozet: { ses: null, cap: null, debi: null, basinc: null }, ses: [], sesTablosuVar: false, egri: null, ailedekiler: [], tur: null, olcu: null, olcuAdlari: {}, kayit: null, kasalar: [], ...ek,
  }
}

const hiz = (db: number[], mesafe: number | null = null) => db.map((d, i) => ({ ad: `${i + 1}`, db: d, mesafe }))

const ETIKET = { seri: 'Ürün', cap: 'Çap', koruma: 'Koruma sınıfı', motor: 'Motor' }
const v = (d: string) => ({ v: d })

describe('aileModelleri', () => {
  it('URN-370: filtre çipi sırası prototipteki gibi Ürün · Motor · Çap · Koruma sınıfı (Aile.dc.html, 1366 ölçümü)', () => {
    const m = (sku: string, cap: number, koruma: string, motor: string) => model(sku, cap, 1, { suz: { cap, [SERI_SUZGEC.koruma]: koruma }, motor })
    const a = seri([m('A1', 100, 'IPX4', 'AC'), m('A2', 150, 'IP44', 'EC')])
    const b = seri([m('B1', 100, 'IPX4', 'AC'), m('B2', 150, 'IP44', 'EC')])
    const r = aileModelleri([a, b], ETIKET, ['A', 'B'])
    expect(r.suzgecler.map((g) => g.baslik)).toEqual(['Ürün', 'Motor', 'Çap', 'Koruma sınıfı'])
  })

  it('karışık kategorili aile: tek sütun kümesi, her değer kendi başlığının altında (E1)', () => {
    // A serisi: debi + ses; B serisi: debi + basınç. Ortak sütun yalnız debi; "ses" sütunundaki 30 basınç başlığı altına düşmemeli.
    const a = seri([model('A', 100, 200, { degerler: [v('200'), v('30')] })], { sutunlar: ['debi', 'ses'] })
    const b = seri([model('B', 100, 300, { degerler: [v('300'), v('80')] })], { sutunlar: ['debi', 'basinc'] })
    const r = aileModelleri([a, b], ETIKET, ['A', 'B'])
    expect(r.sutunlar).toEqual(['debi'])
    expect(r.modeller.map((m) => m.degerler)).toEqual([[{ v: '200' }], [{ v: '300' }]])
  })

  it('aynı sütunlu seriler: değerler sütun sırasıyla korunur; hiçbir modelde değeri olmayan sütun düşer', () => {
    const a = seri([model('A', 100, 200, { degerler: [v('200'), { v: null }, v('30')] })], { sutunlar: ['debi', 'basinc', 'ses'] })
    const b = seri([model('B', 100, 300, { degerler: [v('300'), { v: null }, v('41')] })], { sutunlar: ['debi', 'basinc', 'ses'] })
    const r = aileModelleri([a, b], ETIKET, ['A', 'B'])
    expect(r.sutunlar).toEqual(['debi', 'ses'])
    expect(r.modeller.map((m) => m.degerler.map((d) => d.v))).toEqual([['200', '30'], ['300', '41']])
  })

  it('süzgeçler birleşik modeller üzerinde bir kez kurulur: serilerde tek seçenek olsa da ailede iki ise grup çıkar (E3)', () => {
    // Radon örneği: bir seride yalnız IPX7, ötekinde yalnız IP45; seri başına süzgeç çıkmaz, ailede çıkar.
    const a = seri([model('A', 100, 200, { suz: { cap: 100, koruma: 'IPX7' }, motor: 'AC' })])
    const b = seri([model('B', 150, 300, { suz: { cap: 150, koruma: 'IP45' }, motor: 'EC' })])
    const r = aileModelleri([a, b], ETIKET, ['A', 'B'])
    expect(r.suzgecler.map((g) => [g.id, g.baslik])).toEqual([['seri', 'Ürün'], ['motor', 'Motor'], ['cap', 'Çap'], ['koruma', 'Koruma sınıfı']])
    expect(r.suzgecler.find((g) => g.id === 'koruma')?.secenekler.map((o) => o.deger).sort()).toEqual(['IP45', 'IPX7'])
    expect(r.suzgecler.find((g) => g.id === 'cap')?.secenekler.map((o) => o.ad)).toEqual(['\u00D8100 mm', '\u00D8150 mm'])
    expect(r.suzgecler.find((g) => g.id === 'seri')?.secenekler).toEqual([{ deger: 'A', ad: 'A', n: 1 }, { deger: 'B', ad: 'B', n: 1 }])
    expect(r.modeller[1]?.suz).toMatchObject({ seri: 'B', motor: 'EC', koruma: 'IP45' })
  })

  it('tek seçenekli grup çizilmez; tek serili listede "Ürün" süzgeci yok', () => {
    const a = seri([model('A', 100, 200), model('B', 100, 300)])
    expect(aileModelleri([a], ETIKET, ['A']).suzgecler).toEqual([])
  })

  it('gerçek yükleyici etiketleri boş değil, hız adı "n. hız" (E2)', () => {
    for (const dil of ['tr', 'en'] as const) {
      const e = seriSuzgecEtiketleri(dil)
      expect(e.cap).not.toBe('')
      expect(e.koruma).not.toBe('')
      expect(e.hiz(1)).not.toBe('1')
    }
    expect(seriSuzgecEtiketleri('tr').hiz(2)).toBe('2. hız')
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
    const a = seri([model('A', 100, 1, { motor: 'AC' }), model('B', 100, 1, { motor: 'EC' })], { aralik: { cap: { alt: 100, ust: 100 }, debi: { alt: 800, ust: 800 }, ses: { alt: 30, ust: 30 } } })
    const b = seri([model('C', 100, 1)], { aralik: { cap: { alt: 100, ust: 100 }, debi: { alt: 900, ust: 900 }, ses: { alt: 25, ust: 25 } } })
    const s = aileFarkSatirlari([a, b], { cap: 'Çap', debi: 'En çok debi', ses: 'Ses', motor: 'Motor' }, 'tr')
    expect(s.map((x) => x.ad)).toEqual(['Çap', 'En çok debi', 'Ses', 'Motor'])
    expect(s[3]?.degerler).toEqual(['AC · EC', null])
    const yalnizCap = aileFarkSatirlari([seri([model('A', 100, 1)], { aralik: { cap: { alt: 100, ust: 100 }, debi: null, ses: null } }), seri([])], { cap: 'Çap', debi: 'D', ses: 'S', motor: 'M' }, 'tr')
    expect(yalnizCap.map((x) => x.ad)).toEqual(['Çap'])
  })

  it('URN-410: her satır serinin TÜM modellerinin aralığı, 0 ondalık, "Ø" öneki yok, tek değer aralık olmaz (prototip rg, Lineo ölçümü)', () => {
    const lineo = seri([model('A', 100, 200)], { aralik: { cap: { alt: 100, ust: 315 }, debi: { alt: 200, ust: 2740 }, ses: { alt: 37.9, ust: 62.2 } } })
    const tek = seri([model('B', 100, 1)], { aralik: { cap: { alt: 125, ust: 125 }, debi: { alt: 800, ust: 800 }, ses: { alt: 40.4, ust: 40.4 } } })
    const s = aileFarkSatirlari([lineo, tek], { cap: 'Çap', debi: 'En çok debi', ses: 'Ses', motor: 'Motor' }, 'tr')
    expect(s[0]?.degerler).toEqual(['100–315', '125'])
    expect(s[1]?.degerler).toEqual(['200–2.740', '800'])
    expect(s[2]?.degerler).toEqual(['38–62', '40'])
  })
})

describe('aileKiyasSatirlari (URN-410, prototip Aile.dc.html:175 serikiyas)', () => {
  const kol = (k: string): string => ({ debi: 'Debi', basinc: 'Basınç', ses: 'Ses', cap: 'Çap' })[k] ?? k
  const d = (v: string, b?: string) => ({ v, ...(b === undefined ? {} : { birim: b }) })
  const a = seri([model('A1', 100, 1, { degerler: [d('200', 'm³/h'), d('50', 'Pa'), d('37,9', 'dB(A)')] }), model('A2', 100, 1, { degerler: [d('2.590', 'm³/h'), d('559', 'Pa'), d('62,2', 'dB(A)')] })], { sutunlar: ['debi', 'basinc', 'ses'] })

  it('satırlar: Modeller + türün ilk üç sütunu; Çap satırı ve birim sütunu yok, değer aralık + birim (37,9–62,2 dB(A))', () => {
    const s = aileKiyasSatirlari([a, a], { modeller: 'Modeller', sutun: kol }, 'tr')
    expect(s.map((x) => x.ad)).toEqual(['Modeller', 'Debi', 'Basınç', 'Ses'])
    expect(s[1]?.degerler[0]).toBe('200–2.590 m³/h')
    expect(s[2]?.degerler[0]).toBe('50–559 Pa')
    expect(s[3]?.degerler[0]).toBe('37,9–62,2 dB(A)')
    expect(s.every((x) => x.birim === undefined)).toBe(true)
  })

  it('tek değer aralık yazılmaz; hiçbir seride değeri olmayan sütun satırı çıkmaz', () => {
    const t = seri([model('B1', 100, 1, { degerler: [d('300', 'm³/h'), { v: null }, d('40,0', 'dB(A)')] })], { sutunlar: ['debi', 'basinc', 'ses'] })
    const s = aileKiyasSatirlari([t, t], { modeller: 'Modeller', sutun: kol }, 'tr')
    expect(s.map((x) => x.ad)).toEqual(['Modeller', 'Debi', 'Ses'])
    expect(s[1]?.degerler[0]).toBe('300 m³/h')
    expect(s[2]?.degerler[0]).toBe('40 dB(A)')
  })

  it('İngilizce biçim: ondalık nokta, binlik virgül', () => {
    const e = seri([model('C1', 100, 1, { degerler: [d('200', 'm³/h'), d('50', 'Pa'), d('37.9', 'dB(A)')] }), model('C2', 100, 1, { degerler: [d('2,590', 'm³/h'), d('559', 'Pa'), d('62.2', 'dB(A)')] })], { sutunlar: ['debi', 'basinc', 'ses'] })
    const s = aileKiyasSatirlari([e, e], { modeller: 'Models', sutun: kol }, 'en')
    expect(s[1]?.degerler[0]).toBe('200–2,590 m³/h')
    expect(s[3]?.degerler[0]).toBe('37.9–62.2 dB(A)')
  })
})

describe('aileSesKartlari (AL-37/38)', () => {
  const a = seri([model('A1', 100, 1), model('A2', 150, 1)], { ses: [{ sku: 'A1', ad: 'A1', hizlar: hiz([20, 30]) }, { sku: 'A2', ad: 'A2', hizlar: hiz([22, 35]) }] })
  const b = seri([model('B1', 100, 1)], { ses: [{ sku: 'B1', ad: 'B1', hizlar: hiz([18, 25]) }] })
  it('yalnız ≥2 serinin ses değeri olduğu çap; değer = en yüksek hız, en sessiz seri işaretli, oran değer/80', () => {
    const k = aileSesKartlari([a, b], ['Lineo', 'Quiet'], 'tr', (cap, mesafe) => (mesafe === null ? cap : `${cap} · ${mesafe} m`))
    expect(k).toHaveLength(1)
    expect(k[0]?.baslik).toBe('Ø100') // mesafe bilinmiyor: başlık mesafe iddia etmez
    expect(k[0]?.satirlar).toEqual([
      { ad: 'Lineo', deger: '30,0 dB(A)', oran: 30 / 80, enSessiz: false },
      { ad: 'Quiet', deger: '25,0 dB(A)', oran: 25 / 80, enSessiz: true },
    ])
  })
  it('aynı seride aynı çapta birden çok model: değer modellerin EN YÜKSEĞİ (prototip Aile.dc.html:186 Math.max)', () => {
    const lineo = seri([model('L1', 100, 1), model('L2', 100, 1)], { ses: [{ sku: 'L1', ad: 'L1', hizlar: hiz([30, 37]) }, { sku: 'L2', ad: 'L2', hizlar: hiz([33, 39]) }] })
    const k = aileSesKartlari([lineo, b], ['Lineo', 'Quiet'], 'tr', (cap) => cap)
    expect(k[0]?.satirlar[0]).toEqual({ ad: 'Lineo', deger: '39,0 dB(A)', oran: 39 / 80, enSessiz: false })
  })
  it('URN-377 A3: başlık üreticisine kartı oluşturan serilerin sırası verilir (kaynak doğrulaması için)', () => {
    const c = (sku: string, db: number) => seri([model(sku, 100, 1)], { ses: [{ sku, ad: sku, hizlar: hiz([db], 3) }] })
    const k = aileSesKartlari([c('X', 30), c('Z', 20), c('Y', 28)], ['X', 'Z', 'Y'], 'tr', (cap, m, siralar) => `${cap}|${m}|${siralar.join(',')}`)
    expect(k.map((x) => x.baslik)).toEqual(['Ø100|3|0,1,2'])
    // yalnız ikisinde ses verisi olan çap: üçüncü seri kartta yok
    const k2 = aileSesKartlari([c('X', 30), seri([model('Q', 100, 1)]), c('Y', 28)], ['X', 'Q', 'Y'], 'tr', (cap, m, siralar) => `${cap}|${m}|${siralar.join(',')}`)
    expect(k2.map((x) => x.baslik)).toEqual(['Ø100|3|0,2'])
  })

  it('ses verisi yoksa kart yok; oran en az 0,04', () => {
    expect(aileSesKartlari([seri([model('A', 100, 1)]), seri([model('B', 100, 1)])], ['a', 'b'], 'tr', (c) => c)).toEqual([])
    expect(sesOrani(1)).toBe(0.04)
    expect(sesOrani(40)).toBe(0.5)
  })

  it('URN-366: ikiden fazla uygun çap varsa prototipteki gibi küçükten sıralı listenin ilki ve ortancası (Aile.dc.html:187); kaç serili olduğuna bakılmaz', () => {
    const iki = (cap: number, ad: string, db: number[]) => seri([model(`${ad}${cap}`, cap, 1)], { ses: [{ sku: `${ad}${cap}`, ad: `${ad}${cap}`, hizlar: hiz(db) }] })
    const x = seri([model('X100', 100, 1), model('X150', 150, 1), model('X200', 200, 1)], { ses: [{ sku: 'X100', ad: 'X100', hizlar: hiz([30]) }, { sku: 'X150', ad: 'X150', hizlar: hiz([31]) }, { sku: 'X200', ad: 'X200', hizlar: hiz([32]) }] })
    const y = seri([model('Y100', 100, 1), model('Y150', 150, 1), model('Y200', 200, 1)], { ses: [{ sku: 'Y100', ad: 'Y100', hizlar: hiz([28]) }, { sku: 'Y150', ad: 'Y150', hizlar: hiz([29]) }, { sku: 'Y200', ad: 'Y200', hizlar: hiz([30]) }] })
    const z = iki(200, 'Z', [27])
    const k = aileSesKartlari([x, y, z], ['X', 'Y', 'Z'], 'tr', (cap) => cap)
    expect(k.map((c) => c.baslik)).toEqual(['Ø100', 'Ø150'])
  })

  /** Ölçüm mesafesi (URN-341): farklı mesafedeki değerler aynı kartta kıyaslanmaz ("en sessiz" çubuğu yanlış iddia olurdu); başlık mesafeyi veriden yazar. */
  describe('ölçüm mesafesi (URN-341)', () => {
    const baslik = (cap: string, mesafe: number | null) => (mesafe === null ? cap : `${cap} · ${mesafe} m`)
    const ikili = (m1: number | null, m2: number | null) =>
      aileSesKartlari(
        [seri([model('A1', 100, 1)], { ses: [{ sku: 'A1', ad: 'A1', hizlar: hiz([20, 30], m1) }] }), seri([model('B1', 100, 1)], { ses: [{ sku: 'B1', ad: 'B1', hizlar: hiz([18, 25], m2) }] })],
        ['Lineo', 'Quiet'],
        'tr',
        baslik,
      )

    it('2 m: başlık "Ø100 · 2 m"; 3 m: "Ø100 · 3 m"; mesafe boş: yalnız "Ø100" (sabit "3 m" yok)', () => {
      expect(ikili(2, 2).map((k) => k.baslik)).toEqual(['Ø100 · 2 m'])
      expect(ikili(3, 3).map((k) => k.baslik)).toEqual(['Ø100 · 3 m'])
      expect(ikili(null, null).map((k) => k.baslik)).toEqual(['Ø100'])
    })

    it('karışık: biri 2 m biri 3 m ise aynı çapta kart ÇIKMAZ (iki seri aynı kıyasa giremez), "en sessiz" işareti üretilmez', () => {
      expect(ikili(2, 3)).toEqual([])
      expect(ikili(null, 3)).toEqual([])
    })

    it('karışık: aynı mesafede ≥2 seri varsa o mesafenin kartı çıkar; öteki mesafedeki seri kıyasa girmez', () => {
      const uc = seri([model('C1', 100, 1)], { ses: [{ sku: 'C1', ad: 'C1', hizlar: hiz([10, 15], 3) }] })
      const k = aileSesKartlari(
        [seri([model('A1', 100, 1)], { ses: [{ sku: 'A1', ad: 'A1', hizlar: hiz([20, 30], 2) }] }), seri([model('B1', 100, 1)], { ses: [{ sku: 'B1', ad: 'B1', hizlar: hiz([18, 25], 2) }] }), uc],
        ['Lineo', 'Quiet', 'Üç'],
        'tr',
        baslik,
      )
      expect(k).toHaveLength(1)
      expect(k[0]?.baslik).toBe('Ø100 · 2 m')
      expect(k[0]?.satirlar.map((s) => [s.ad, s.enSessiz])).toEqual([['Lineo', false], ['Quiet', true]])
    })
  })
})

describe('aileVarsayilanEgri (AL-40)', () => {
  it('URN-372/A2 (prototip Aile.dc.html:124): eğrisi olan modellerin sonuncusu (debiye ya da ada bakılmaz); hiç eğri yoksa null', () => {
    const egri: EgriKademesi[] = [{ ad: 'H1', pq: [[0, 100], [100, 0]] }]
    const a = seri([model('A', 100, 300, { egri }), model('B', 315, 2890, { egri }), model('C', 200, 5000)])
    expect(aileVarsayilanEgri([a])?.sku).toBe('B')
    expect(aileVarsayilanEgri([a])?.cap).toBe(315)
    const b = seri([model('A', 100, 9000, { egri }), model('B', 315, 2890, { egri }), model('C', 200, 5000)])
    expect(aileVarsayilanEgri([b])?.sku).toBe('B')
    const iki = seri([model('X', 400, 1, { egri })])
    expect(aileVarsayilanEgri([b, iki])?.sku).toBe('X')
    expect(aileVarsayilanEgri([seri([model('A', 100, 300)])])).toBeNull()
  })

  it('URN-377/A2 (prototip Aile.dc.html:114 `kad`): hız etiketi veriden değil sıradan gelir ("1. hız", "2. hız", "3. hız"); veri etiketi (Min/Orta/Maks) yazılmaz', () => {
    const egri: EgriKademesi[] = [
      { ad: 'Min', pq: [[0, 100], [100, 0]] },
      { ad: 'Orta', pq: [[0, 200], [200, 0]] },
      { ad: 'Maks', pq: [[0, 300], [300, 0]] },
    ]
    const hizAdi = (n: number): string => `${n}. hız`
    const a = seri([model('A', 315, 2890, { egri })])
    expect(aileVarsayilanEgri([a], hizAdi)?.kademeler.map((k) => k.ad)).toEqual(['1. hız', '2. hız', '3. hız'])
    // Eğri noktaları değişmez; yalnız ad.
    expect(aileVarsayilanEgri([a], hizAdi)?.kademeler.map((k) => k.pq)).toEqual(egri.map((k) => k.pq))
    // Etiket üreticisi verilmezse (seri sayfası gibi) veri etiketi aynen kalır.
    expect(aileVarsayilanEgri([a])?.kademeler.map((k) => k.ad)).toEqual(['Min', 'Orta', 'Maks'])
    // Girdi değişmez.
    expect(a.modeller[0]?.egri.map((k) => k.ad)).toEqual(['Min', 'Orta', 'Maks'])
  })
})

describe('aileModelleri hız etiketi (URN-377/A2)', () => {
  it('model listesindeki eğri kademeleri de sıradan adlanır: ihtiyaç girilince grafik seçilen modelin eğrisini aynı etiketle çizer', () => {
    const egri: EgriKademesi[] = [{ ad: 'en düşük hız', pq: [[0, 100], [100, 0]] }, { ad: 'en yüksek hız', pq: [[0, 200], [200, 0]] }]
    const a = seri([model('A', 100, 200, { egri }), model('B', 125, 300)])
    const b = seri([model('C', 150, 400, { egri })])
    const r = aileModelleri([a, b], { ...ETIKET, hiz: (n: number): string => `${n}. hız` }, ['A', 'B'])
    expect(r.modeller.map((m) => m.egri.map((k) => k.ad))).toEqual([['1. hız', '2. hız'], [], ['1. hız', '2. hız']])
    // Etiket üreticisi yoksa dokunulmaz.
    expect(aileModelleri([a, b], ETIKET, ['A', 'B']).modeller[0]?.egri.map((k) => k.ad)).toEqual(['en düşük hız', 'en yüksek hız'])
  })
})
