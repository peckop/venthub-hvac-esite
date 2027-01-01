import { describe, expect, it } from 'vitest'
import { olcuBolumleri, type OlcuBolumGirdisi } from './karsilastir-olcu'

/** URN-447: karşılaştırmanın harfli ölçü bölümü. Çizim ortaksa tek bölüm, ayrıysa her çizim kendi bölümü; harf konumu modelin KENDİ sürüm çiziminden gelir. */

const K = 'https://medya.example/olcu/'
const girdi = (ek: Partial<OlcuBolumGirdisi> & { sku: string }): OlcuBolumGirdisi => ({ teknik: {}, olcuCizimi: null, seriAdi: 'Vortice Lineo', ...ek })

const ORTAK = {
  harf: ['A', 'ØD', 'N'],
  birim: 'mm',
  olcu: { 'VRT-1': { A: 210, ØD: 97, N: 320 }, 'VRT-2': { A: 232, ØD: 97 } },
  cizim: [{ gorsel: `${K}ortak.png`, modeller: [], kaynakSayfa: 13, konum: { A: [0.1, 0.2], ØD: [0.3, 0.4], N: 'çizimde yok', etiketEk: { A: [[0.5, 0.6]] } } }],
  kaynak: { belge: 'Vortice LINEO', sayfa: '13, 29' },
}

describe('olcuBolumleri', () => {
  it('ortak çizim: tek bölüm, harf sırası kayıttaki sıra, konum ve ek yer çizimden, eksik değer null (sıfır değil), kaynak sayfası çizimin kendi sayfası', () => {
    const o = olcuBolumleri([girdi({ sku: 'VRT-1', olcuCizimi: ORTAK }), girdi({ sku: 'VRT-2', olcuCizimi: ORTAK })], 'tr')
    expect(o.cizimsiz).toEqual([])
    expect(o.bolumler).toHaveLength(1)
    const b = o.bolumler[0]!
    expect(b.uye).toEqual([0, 1])
    expect(b.birim).toBe('mm')
    expect(b.kaynak).toEqual({ belge: 'Vortice LINEO', sayfa: '13' })
    expect(b.cizimler).toEqual([{ src: `${K}ortak.png`, konum: { A: [0.1, 0.2], ØD: [0.3, 0.4] }, ek: { A: [[0.5, 0.6]] } }])
    expect(b.satirlar).toEqual([
      { harf: 'A', degerler: ['210', '232'] },
      { harf: 'ØD', degerler: ['97', '97'] },
      { harf: 'N', degerler: ['320', null], cizimdeYok: true },
    ])
  })

  it('modelin adıyla anılan sürüm çizimi, seri geneli çizimin önüne geçer: konum o çizimindir (OPS kural 2)', () => {
    const surumlu = {
      harf: ['A'],
      olcu: { 'VRT-1': { A: 1 }, 'VRT-2': { A: 2 } },
      cizim: [
        { gorsel: `${K}genel.png`, modeller: [], kaynakSayfa: 5, konum: { A: [0.9, 0.9] } },
        { gorsel: `${K}surum-2.png`, modeller: ['VRT-2'], kaynakSayfa: 6, konum: { A: [0.2, 0.2] } },
      ],
      kaynak: { belge: 'Katalog', sayfa: '5, 6' },
    }
    const o = olcuBolumleri([girdi({ sku: 'VRT-1', olcuCizimi: surumlu }), girdi({ sku: 'VRT-2', olcuCizimi: surumlu })], 'tr')
    expect(o.bolumler.map((b) => [b.uye, b.cizimler.map((c) => c.src), b.cizimler[0]?.konum.A, b.kaynak?.sayfa])).toEqual([
      [[0], [`${K}genel.png`], [0.9, 0.9], '5'],
      [[1], [`${K}surum-2.png`], [0.2, 0.2], '6'],
    ])
  })

  it('teknikteki ölçü aynı harfte kazanır (ØD = size_d_mm), çizimde olmayan teknik harf sona eklenir; çizimde de değerde de olmayan harf düşer; ondalık dilin yazımıyla', () => {
    const c = { harf: ['A', 'ØD', 'Y'], olcu: { 'VRT-1': { A: 294.6, ØD: 2 } }, cizim: [{ gorsel: `${K}x.png`, modeller: [] }] }
    const teknik = { size_d_mm: 5, size_z_mm: 9, size_bozuk: 1 }
    const b = olcuBolumleri([girdi({ sku: 'VRT-1', olcuCizimi: c, teknik })], 'tr').bolumler[0]!
    expect(b.satirlar).toEqual([{ harf: 'A', degerler: ['294,6'] }, { harf: 'ØD', degerler: ['5'] }, { harf: 'Z', degerler: ['9'] }])
    expect(b.konumYok).toBe(true)
    expect(b.kaynak).toBeUndefined()
    expect(olcuBolumleri([girdi({ sku: 'VRT-1', olcuCizimi: c })], 'en').bolumler[0]?.satirlar[0]?.degerler).toEqual(['294.6'])
  })

  it('çizimi olmayan model bölüme girmez; kayıtlı ölçüleri harfiyle ayrı döner', () => {
    const o = olcuBolumleri([girdi({ sku: 'VRT-1', olcuCizimi: ORTAK }), girdi({ sku: 'CA-1', teknik: { size_b_mm: 200, size_a_mm: 400 } }), girdi({ sku: 'CA-2' })], 'tr')
    expect(o.bolumler.map((b) => b.uye)).toEqual([[0]])
    expect(o.cizimsiz).toEqual([
      { uye: 1, birim: 'mm', olculer: [{ harf: 'A', deger: '400' }, { harf: 'B', deger: '200' }] },
      { uye: 2, birim: 'mm', olculer: [] },
    ])
  })

  it('aynı çizimi paylaşan modeller yalnız yan yana ise tek bölümdür: 1 ve 3 ortak, 2 başka çizimde ise üç bölüm, sütun sırası korunur', () => {
    const baska = { ...ORTAK, cizim: [{ ...ORTAK.cizim[0], gorsel: `${K}baska.png` }] }
    const o = olcuBolumleri([girdi({ sku: 'VRT-1', olcuCizimi: ORTAK }), girdi({ sku: 'VRT-2', olcuCizimi: baska }), girdi({ sku: 'VRT-1', olcuCizimi: ORTAK })], 'tr')
    expect(o.bolumler.map((b) => b.uye)).toEqual([[0], [1], [2]])
    const yanyana = olcuBolumleri([girdi({ sku: 'VRT-1', olcuCizimi: ORTAK }), girdi({ sku: 'VRT-2', olcuCizimi: ORTAK }), girdi({ sku: 'VRT-1', olcuCizimi: baska })], 'tr')
    expect(yanyana.bolumler.map((b) => b.uye)).toEqual([[0, 1], [2]])
  })

  it('değeri çizimin üstünde yazılı seri (olcuYeri cizim): bölüm çizilir, liste boş, işaretli; bozuk kayıt sayfayı düşürmez', () => {
    const yazili = { olcuYeri: 'cizim', harf: ['A'], olcu: { 'VRT-1': { A: 1 } }, cizim: [{ gorsel: `${K}y.png`, modeller: [] }] }
    const o = olcuBolumleri([girdi({ sku: 'VRT-1', olcuCizimi: yazili }), girdi({ sku: 'VRT-2', olcuCizimi: 'bozuk' })], 'tr')
    expect(o.bolumler[0]).toMatchObject({ uye: [0], satirlar: [], degerCizimde: true })
    expect(o.cizimsiz.map((c) => c.uye)).toEqual([1])
  })
})
