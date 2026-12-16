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

  // URN-213: kategori başına model sayımı, gömülü okumayla (`katalog_aile` + `katalog_model(id)`) tek istekte yapılır; sayıyı dizi uzunluğu verir.
  // GÖMÜLÜ `(count)` KULLANILAMAZ: canlı PostgREST'te (16 Aralık, anon anahtar) `katalog_aile?select=id,kategori_id,katalog_model(count)` 401 ve
  // 42501 "permission denied for table katalog_model" verdi. Anon'un katalog_model üzerinde yalnız KOLON düzeyinde SELECT izni var (M2 §11); hata
  // yalnız PostgREST'in gömülü `ilişki(count)` biçiminde çıkar, anon rol düz SQL'de `count(*)` yapabilir. `katalog_model(id)` aynı sorguda 200
  // verdi (102 seri, 1297 model, 25 kategori). Sahte motor PostgREST'in bu davranışını taklit eder.
  describe('gömülü sayım ve aralık (URN-213)', () => {
    const AILELER = [
      { id: 'a1', kategori_id: 'k1', durum: 'yayinda' },
      { id: 'a2', kategori_id: 'k1', durum: 'yayinda' },
      { id: 'a3', kategori_id: 'k2', durum: 'yayinda' },
    ]
    const MODELLER = [
      { id: 'm1', aile_id: 'a1', durum: 'yayinda' },
      { id: 'm2', aile_id: 'a1', durum: 'yayinda' },
      { id: 'm3', aile_id: 'a1', durum: 'taslak' },
      { id: 'm4', aile_id: 'a2', durum: 'arsiv' },
    ]

    it('ilişki(id): ebeveyn satırına çocuk kimliklerini ekler; çocuğu olmayan satır korunur ve boş dizi alır', async () => {
      const { istemci } = sahteVeritabani({ tablolar: { katalog_aile: AILELER, katalog_model: MODELLER } })
      const yanit = await istemci.from('katalog_aile').select('id,katalog_model(id)').order('id')
      expect(yanit.error).toBeNull()
      expect(yanit.data).toEqual([
        { id: 'a1', katalog_model: [{ id: 'm1' }, { id: 'm2' }, { id: 'm3' }] },
        { id: 'a2', katalog_model: [{ id: 'm4' }] },
        { id: 'a3', katalog_model: [] },
      ])
    })

    it('REGRESYON (canlı ölçüm 16 Aralık): PostgREST gömülü ilişki(count) biçimi anon için 42501 verir (düz SQL count(*) vermez); sahte de reddeder', async () => {
      const { istemci } = sahteVeritabani({ tablolar: { katalog_aile: AILELER, katalog_model: MODELLER } })
      const yanit = await istemci.from('katalog_aile').select('id,katalog_model(count)').order('id')
      expect(yanit.data).toBeNull()
      expect(yanit.error).toEqual({ message: 'permission denied for table katalog_model', code: '42501' })
    })

    it("gömülü süzgeç ('ilişki.kolon') yalnız çocuk satırlara uygulanır, ebeveyn satırı elenmez", async () => {
      const { istemci, cagrilar } = sahteVeritabani({ tablolar: { katalog_aile: AILELER, katalog_model: MODELLER } })
      const yanit = await istemci.from('katalog_aile').select('id,katalog_model(id)').eq('durum', 'yayinda').eq('katalog_model.durum', 'yayinda').order('id')
      expect(yanit.data).toEqual([
        { id: 'a1', katalog_model: [{ id: 'm1' }, { id: 'm2' }] },
        { id: 'a2', katalog_model: [] },
        { id: 'a3', katalog_model: [] },
      ])
      // Çağrı kaydı: gömülü süzgeç adıyla yazılır; gömülü tablo aynı istekte okunmuş sayılır.
      expect(cagrilar[0]?.suzgecler).toContainEqual({ tur: 'eq', kolon: 'katalog_model.durum', deger: 'yayinda' })
      expect(cagrilar[0]?.gomulu).toEqual(['katalog_model'])
    })

    it('sahtenin bilmediği gömülü ilişki PGRST200 verir (sessizce boş dizi dönmez)', async () => {
      const { istemci } = sahteVeritabani({ tablolar: { katalog_aile: AILELER } })
      expect((await istemci.from('katalog_aile').select('id,katalog_marka(id)')).error?.code).toBe('PGRST200')
    })

    it('range(bas, son): sıralı sonuçtan kapalı aralığı verir ve çağrı kaydı aralığı tutar', async () => {
      const { istemci, cagrilar } = sahteVeritabani({ tablolar: { katalog_aile: AILELER } })
      const yanit = await istemci.from('katalog_aile').select('id').order('id').range(1, 2)
      expect(yanit.data).toEqual([{ id: 'a2' }, { id: 'a3' }])
      expect(cagrilar[0]?.aralik).toEqual({ bas: 1, son: 2 })
    })

    it('PostgREST azami satır: tek istek 1000 satırı aşmaz (aralık verilse de verilmese de); sonraki aralık kalanı verir', async () => {
      const cok = Array.from({ length: 1306 }, (_, i) => ({ id: `a${String(i).padStart(4, '0')}`, durum: 'yayinda' }))
      const { istemci } = sahteVeritabani({ tablolar: { katalog_aile: cok } })
      expect((await istemci.from('katalog_aile').select('id').order('id')).data).toHaveLength(1000)
      expect((await istemci.from('katalog_aile').select('id').order('id').range(0, 1999)).data).toHaveLength(1000)
      expect((await istemci.from('katalog_aile').select('id').order('id').range(1000, 1999)).data).toHaveLength(306)
    })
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
