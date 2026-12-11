// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { sahteVeritabani } from './test-destek'

/** Sahte motorun kendi sınaması: servis testleri bu motorun doğruluğuna yaslanır. */
const SATIRLAR = [
  { id: 'a', kod: 'k1', sira: 2, durum: 'yayinda', kaynak: 'ic-not' },
  { id: 'b', kod: 'k2', sira: 1, durum: 'taslak', kaynak: 'ic-not' },
  { id: 'c', kod: 'k3', sira: 1, durum: 'yayinda', kaynak: null },
]

function sorgu(tablolar: Record<string, readonly Record<string, unknown>[]> = { katalog_kategori: SATIRLAR }) {
  return sahteVeritabani({ tablolar })
}

describe('sahteVeritabani', () => {
  it('eq ve order uygular, yalnız seçilen kolonları döndürür', async () => {
    const { istemci } = sorgu()
    const yanit = await istemci.from('katalog_kategori').select('id,sira').eq('durum', 'yayinda').order('sira')
    expect(yanit.error).toBeNull()
    expect(yanit.data).toEqual([
      { id: 'c', sira: 1 },
      { id: 'a', sira: 2 },
    ])
  })

  it('in süzer; ikinci order birincinin eşitliğini bozar; azalan sıra çalışır', async () => {
    const { istemci } = sorgu()
    const yanit = await istemci.from('katalog_kategori').select('id').in('id', ['a', 'b', 'c']).order('sira').order('id', { ascending: false })
    expect(yanit.data).toEqual([{ id: 'c' }, { id: 'b' }, { id: 'a' }])
  })

  it('maybeSingle: bir satırı ya da null verir; birden çok satırda PGRST116', async () => {
    const { istemci } = sorgu()
    const bir = await istemci.from('katalog_kategori').select('id').eq('kod', 'k1').maybeSingle()
    expect(bir.data).toEqual({ id: 'a' })
    const hic = await istemci.from('katalog_kategori').select('id').eq('kod', 'yok').maybeSingle()
    expect(hic.data).toBeNull()
    const cok = await istemci.from('katalog_kategori').select('id').eq('durum', 'yayinda').maybeSingle()
    expect(cok.error?.code).toBe('PGRST116')
  })

  it("kolon grant'i: select('*'), kaynak ve *_kaynak kolonu 42501 verir", async () => {
    const { istemci } = sorgu()
    expect((await istemci.from('katalog_kategori').select('*')).error?.code).toBe('42501')
    expect((await istemci.from('katalog_kategori').select('id,kaynak')).error?.code).toBe('42501')
    expect((await istemci.from('katalog_kategori').select('id,hiz_profili_kaynak')).error?.code).toBe('42501')
  })

  it('RLS taklit edilmez: taslak satır, servis süzmedikçe sonuçtadır', async () => {
    const { istemci } = sorgu()
    const yanit = await istemci.from('katalog_kategori').select('id')
    expect(yanit.data).toHaveLength(3)
  })

  it('fiyat, stok ve vitrin dışı tablolar from anında fırlatır; hata enjeksiyonu çalışır', async () => {
    const { istemci } = sorgu()
    expect(() => istemci.from('katalog_model_fiyat')).toThrow(/fiyat\/stok/)
    expect(() => istemci.from('katalog_model_stok')).toThrow(/fiyat\/stok/)
    expect(() => istemci.from('katalog_fiyat_listesi')).toThrow(/fiyat\/stok/)
    expect(() => istemci.from('venthub_orders')).toThrow(/vitrin dışı/)
    const hatali = sahteVeritabani({ tablolar: {}, hatalar: { katalog_marka: { message: 'bağlantı koptu', code: '08006' } } })
    const yanit = await hatali.istemci.from('katalog_marka').select('id')
    expect(yanit).toEqual({ data: null, error: { message: 'bağlantı koptu', code: '08006' } })
  })

  it('çağrı kaydı tabloyu, seçimi, süzgeçleri ve sırayı tutar', async () => {
    const { istemci, cagrilar } = sorgu()
    await istemci.from('katalog_kategori').select('id').eq('durum', 'yayinda').order('sira')
    expect(cagrilar).toEqual([
      {
        tablo: 'katalog_kategori',
        secim: 'id',
        suzgecler: [{ tur: 'eq', kolon: 'durum', deger: 'yayinda' }],
        siralar: [{ kolon: 'sira', artan: true }],
        tekil: false,
      },
    ])
  })
})
