// @vitest-environment node
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { describe, expect, it } from 'vitest'
import { sahteVeritabani } from './test-destek'

/** `vitrin_fiyat` üretilmiş tipte yok (ALT-276); testte `rpc` yüzeyine yerel arayüzle bakılır. */
function rpcYuzeyi(istemci: SupabaseClient<Database>) {
  return istemci as unknown as { rpc(ad: string, args: Readonly<Record<string, unknown>>): PromiseLike<unknown> }
}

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

  it('kolon grant\'i tabloya özeldir (M2 §11): vitrin_ayari.sirket, yasal_deger, satis_kipi ve uygulama_alani.onay 42501 verir; aynı ad başka tabloda iç kolon değildir', async () => {
    const { istemci } = sahteVeritabani({
      tablolar: {
        vitrin_ayari: [{ id: 'v', garanti_yil: 2, stok_gosterimi: 'gizle', sirket: { ad: 'x' }, yasal_deger: {}, satis_kipi: 'kapali' }],
        uygulama_alani: [{ id: 'u', kod: 'k', onay: 'x' }],
        katalog_kategori: [{ id: 'k', onay: 'x', sirket: 'y' }],
      },
    })
    for (const kolon of ['sirket', 'yasal_deger', 'satis_kipi']) {
      expect((await istemci.from('vitrin_ayari').select(`id,${kolon}`)).error?.code, kolon).toBe('42501')
    }
    expect((await istemci.from('uygulama_alani').select('id,onay')).error?.code).toBe('42501')
    // Açık kolonlar okunur; aynı kolon adı iç kolon olmayan tabloda sorgu hatası değildir.
    expect((await istemci.from('vitrin_ayari').select('id,garanti_yil,stok_gosterimi')).data).toEqual([{ id: 'v', garanti_yil: 2, stok_gosterimi: 'gizle' }])
    expect((await istemci.from('katalog_kategori').select('id,onay,sirket')).error).toBeNull()
  })

  it('vitrin tabloları arasında kademe, SSS, vitrin ayarı ve yasal metin vardır; fiyat ve stok hâlâ kapalıdır', () => {
    const { istemci } = sorgu({})
    expect(() => istemci.from('katalog_model_kademe')).not.toThrow()
    expect(() => istemci.from('katalog_kategori_sss')).not.toThrow()
    expect(() => istemci.from('vitrin_ayari')).not.toThrow()
    expect(() => istemci.from('icerik_yasal')).not.toThrow()
    expect(() => istemci.from('katalog_model_stok')).toThrow(/fiyat\/stok/)
  })

  it('icerik_yasal: kaynak kolonu 42501 verir (M2 §11 iç kolon), açık kolonlar ve yürürlük tarihi okunur', async () => {
    const { istemci } = sahteVeritabani({
      tablolar: { icerik_yasal: [{ id: 'y', kod: 'kvkk', surum: '1.0', yururluk: '2026-01-01', kaynak: 'ic-not', tenant_id: 't' }] },
    })
    expect((await istemci.from('icerik_yasal').select('id,kaynak')).error?.code).toBe('42501')
    expect((await istemci.from('icerik_yasal').select('id,kod,surum,yururluk')).data).toEqual([{ id: 'y', kod: 'kvkk', surum: '1.0', yururluk: '2026-01-01' }])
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

  // URN-199: yeniden deneme testleri "bir kez hata, sonra başarı" ister. supabase-js her await'te yeni HTTP isteği atar (ölçüldü:
  // postgrest-js 2.120.0 `then`, aynı sorgu kurucusu iki kez await edilince iki istek); sahte de aynısını yapar ve her çalıştırmayı sayar.
  it('geçici hata kuyruğu: i. çalıştırma i. hatayı alır, kuyruk bitince yanıt normaldir; aynı sorgu yeniden await edilince yeni istek sayılır', async () => {
    const { istemci, istekler, cagrilar } = sahteVeritabani({
      tablolar: { katalog_marka: [{ id: 'm', durum: 'yayinda' }] },
      gecicihatalar: { katalog_marka: [{ message: 'zaman aşımı', code: '57014' }, { message: 'bağlantı', code: 'PGRST002' }] },
    })
    const sorgu = istemci.from('katalog_marka').select('id')
    expect((await sorgu).error).toEqual({ message: 'zaman aşımı', code: '57014' })
    expect((await sorgu).error).toEqual({ message: 'bağlantı', code: 'PGRST002' })
    expect(await sorgu).toEqual({ data: [{ id: 'm' }], error: null })
    expect(istekler).toEqual(['katalog_marka', 'katalog_marka', 'katalog_marka'])
    // Çağrı kaydı kurucu başınadır (bir zincir, üç çalıştırma): var olan testlerin beklentisi değişmez.
    expect(cagrilar).toHaveLength(1)
  })

  it('geçici hata kuyruğu tabloya özeldir ve kalıcı hatadan öncedir; kalıcı hata her çalıştırmada döner ve sayılır', async () => {
    const { istemci, istekler } = sahteVeritabani({
      tablolar: { katalog_marka: [{ id: 'm', durum: 'yayinda' }], uygulama_alani: [{ id: 'u', durum: 'yayinda' }] },
      gecicihatalar: { katalog_marka: [{ message: 'geçici', code: '57014' }] },
      hatalar: { katalog_marka: { message: 'kalıcı', code: '42501' } },
    })
    expect((await istemci.from('uygulama_alani').select('id')).error).toBeNull()
    expect((await istemci.from('katalog_marka').select('id')).error).toEqual({ message: 'geçici', code: '57014' })
    expect((await istemci.from('katalog_marka').select('id')).error).toEqual({ message: 'kalıcı', code: '42501' })
    expect((await istemci.from('katalog_marka').select('id')).error).toEqual({ message: 'kalıcı', code: '42501' })
    expect(istekler).toEqual(['uygulama_alani', 'katalog_marka', 'katalog_marka', 'katalog_marka'])
  })

  it('rpc: yalnız kayıtlı vitrin RPC adı çağrılır, argümanlar kaydedilir, yanıtı test üretir; kayıtsız ad ve tanımsız yanıt fırlatır', async () => {
    const { istemci, rpcCagrilari } = sahteVeritabani({
      tablolar: {},
      rpcler: { vitrin_fiyat: (args) => ({ data: [{ model_id: 'a', args }], error: null }) },
    })
    const rpc = rpcYuzeyi(istemci)
    const yanit = await rpc.rpc('vitrin_fiyat', { p_model_idleri: ['a'] })
    expect(yanit).toEqual({ data: [{ model_id: 'a', args: { p_model_idleri: ['a'] } }], error: null })
    expect(rpcCagrilari).toEqual([{ ad: 'vitrin_fiyat', args: { p_model_idleri: ['a'] } }])
    expect(() => rpc.rpc('get_display_prices', {})).toThrow(/vitrin dışı rpc/)
    const tanimsiz = rpcYuzeyi(sahteVeritabani({ tablolar: {} }).istemci)
    expect(() => tanimsiz.rpc('vitrin_fiyat', {})).toThrow(/yanıtı tanımlı değil/)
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
