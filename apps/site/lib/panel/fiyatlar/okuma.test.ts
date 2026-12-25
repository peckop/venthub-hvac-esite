import { describe, expect, it } from 'vitest'
import { FIYAT_SAYFA_SINIRI, fiyatlariCoz, kurlariOku, listeleriCoz, listeleriOku, modelFiyatlariniOku } from './okuma'
import { ANON_ANAHTAR, fiyatSatiri, type KayitliIstek, kurSatiri, listeSatiri, sahteIstemci } from './test-destek'

/** URN-376: Fiyatlar okuma katmanı. Ağ yok: gerçek Supabase istemcisi + sahte PostgREST (test-destek.ts). */
const BUGUN = '2026-12-25'
const KIRACI = '0c7f3a52-8d1e-4b6a-9e47-2f5b1c9d8a30'

describe('kurlariOku', () => {
  it('tamam: iki para için ayrı sorgu, anon anahtarla, base_ccy=TRY süzgeciyle; en yeni gün seçilir', async () => {
    const istekler: KayitliIstek[] = []
    const sonuc = await kurlariOku(
      sahteIstemci({ 'kur-USD': { veri: [kurSatiri('USD', 48.2, '2026-12-24'), kurSatiri('USD', 48.1, '2026-12-23')] }, 'kur-EUR': { veri: [kurSatiri('EUR', 56.2, '2026-12-24')] } }, istekler),
      KIRACI,
      BUGUN,
    )
    expect(sonuc).toMatchObject({ durum: 'tamam' })
    expect(sonuc.durum === 'tamam' && sonuc.kurlar.map((k) => [k.para, k.kur, k.bayat])).toEqual([['USD', 48.2, false], ['EUR', 56.2, false]])
    expect(istekler.map((i) => i.kaynak).sort()).toEqual(['kur-EUR', 'kur-USD'])
    for (const i of istekler) {
      expect(i.apikey).toBe(ANON_ANAHTAR)
      expect(i.yontem).toBe('GET')
      expect(i.adres.searchParams.get('base_ccy')).toBe('eq.TRY')
      expect(i.adres.searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`)
      expect(i.adres.searchParams.get('limit')).toBe('5')
    }
  })

  it('kiracı yoksa (null) hiçbir sorgu atılmaz ve yetkisiz döner (URN-382)', async () => {
    const istekler: KayitliIstek[] = []
    expect(await kurlariOku(sahteIstemci({ 'kur-USD': { veri: [] }, 'kur-EUR': { veri: [] } }, istekler), null, BUGUN)).toEqual({ durum: 'yetkisiz' })
    expect(istekler).toEqual([])
  })

  it('kayıt yok: tamam ve boş liste (okunamadıdan ayrı)', async () => {
    expect(await kurlariOku(sahteIstemci({ 'kur-USD': { veri: [] }, 'kur-EUR': { veri: [] } }), KIRACI, BUGUN)).toEqual({ durum: 'tamam', kurlar: [] })
  })

  it('42501: yetkisiz; başka hata ve bozuk satır: olculemedi', async () => {
    expect(await kurlariOku(sahteIstemci({ 'kur-USD': { kod: '42501' }, 'kur-EUR': { veri: [] } }), KIRACI, BUGUN)).toEqual({ durum: 'yetkisiz' })
    expect(await kurlariOku(sahteIstemci({ 'kur-USD': { veri: [] }, 'kur-EUR': { kod: 'XX000' } }), KIRACI, BUGUN)).toEqual({ durum: 'olculemedi' })
    expect(await kurlariOku(sahteIstemci({ 'kur-USD': { veri: [{ rate: 'x' }] }, 'kur-EUR': { veri: [] } }), KIRACI, BUGUN)).toEqual({ durum: 'olculemedi' })
  })

  it('istemci fırlatırsa: olculemedi', async () => {
    const atan = Object.assign(sahteIstemci({}), {
      from: () => {
        throw new Error('ağ yok')
      },
    })
    expect(await kurlariOku(atan, KIRACI, BUGUN)).toEqual({ durum: 'olculemedi' })
  })
})

describe('listeleriOku / listeleriCoz', () => {
  it('tamam: liste başlıkları; yazma ya da başka tablo isteği yok', async () => {
    const istekler: KayitliIstek[] = []
    const sonuc = await listeleriOku(sahteIstemci({ liste: { veri: [listeSatiri('l1', 'PERAKENDE', { segment: 'son-kullanici' }), listeSatiri('l2', 'BAYI', { para_birimi: 'EUR', aktif: false, gecerli_bit: '2026-12-31' })] } }, istekler), KIRACI)
    expect(sonuc).toEqual({
      durum: 'tamam',
      listeler: [
        { id: 'l1', kod: 'PERAKENDE', segment: 'son-kullanici', paraBirimi: 'TRY', gecerliBas: '2026-01-01', gecerliBit: null, aktif: true, durum: 'yayinda' },
        { id: 'l2', kod: 'BAYI', segment: null, paraBirimi: 'EUR', gecerliBas: '2026-01-01', gecerliBit: '2026-12-31', aktif: false, durum: 'yayinda' },
      ],
    })
    expect(istekler.map((i) => [i.kaynak, i.yontem])).toEqual([['liste', 'GET']])
    // Kolon yetkisi (20261224220000_panel_okuma_yetkisi.sql): `kaynak` kolonu HARİÇ; seçim ona dokunursa PostgREST 42501 verir.
    expect(istekler[0]?.adres.searchParams.get('select')?.split(',').map((k) => k.trim())).not.toContain('kaynak')
    // URN-382: kiracı süzgeci sorguda açıktır.
    expect(istekler[0]?.adres.searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`)
  })

  it('kiracı yoksa (null) hiçbir sorgu atılmaz ve yetkisiz döner; varsayılan kiracıya düşülmez (URN-382)', async () => {
    const istekler: KayitliIstek[] = []
    expect(await listeleriOku(sahteIstemci({ liste: { veri: [listeSatiri('l1', 'PERAKENDE')] } }, istekler), null)).toEqual({ durum: 'yetkisiz' })
    expect(istekler).toEqual([])
  })

  it('liste yok: tamam ve boş; 42501 yetkisiz; hata ve bozuk satır olculemedi; sınıra dayanan okuma kesilmiş sayılır', async () => {
    expect(await listeleriOku(sahteIstemci({ liste: { veri: [] } }), KIRACI)).toEqual({ durum: 'tamam', listeler: [] })
    expect(await listeleriOku(sahteIstemci({ liste: { kod: '42501' } }), KIRACI)).toEqual({ durum: 'yetkisiz' })
    expect(await listeleriOku(sahteIstemci({ liste: { kod: 'XX000' } }), KIRACI)).toEqual({ durum: 'olculemedi' })
    expect(await listeleriOku(sahteIstemci({ liste: { veri: [listeSatiri('', 'X')] } }), KIRACI)).toEqual({ durum: 'olculemedi' })
    const dolu = Array.from({ length: FIYAT_SAYFA_SINIRI }, (_, i) => listeSatiri(`l${i}`, `K${i}`))
    expect(await listeleriOku(sahteIstemci({ liste: { veri: dolu } }), KIRACI)).toEqual({ durum: 'olculemedi' })
  })

  it('listeleriCoz: aktif mantıksal olmalı', () => {
    expect(listeleriCoz([listeSatiri('l1', 'K', { aktif: 'true' })])).toBeNull()
    expect(listeleriCoz('x')).toBeNull()
  })
})

describe('modelFiyatlariniOku / fiyatlariCoz', () => {
  it('fiyat sorgusu kolon yetkisinin dışına (kaynak) çıkmaz', async () => {
    const istekler: KayitliIstek[] = []
    await modelFiyatlariniOku(sahteIstemci({ fiyat: { veri: [] } }, istekler), KIRACI, ['m1'])
    expect(istekler[0]?.adres.searchParams.get('select')?.split(',').map((k) => k.trim())).not.toContain('kaynak')
    expect(istekler[0]?.adres.searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`) // URN-382: kiracı süzgeci açık
  })

  it('kiracı yoksa (null) hiçbir sorgu atılmaz ve yetkisiz döner (URN-382)', async () => {
    const istekler: KayitliIstek[] = []
    expect(await modelFiyatlariniOku(sahteIstemci({ fiyat: { veri: [] } }, istekler), null, ['m1'])).toEqual({ durum: 'yetkisiz' })
    expect(istekler).toEqual([])
  })

  it('tamam: yalnız verilen modeller istenir (in süzgeci); çoklu liste ve çoklu para birimi hepsi gelir; numeric metin sayıya çevrilir', async () => {
    const istekler: KayitliIstek[] = []
    const sonuc = await modelFiyatlariniOku(
      sahteIstemci({ fiyat: { veri: [fiyatSatiri('f1', 'm1', 'l1', 'TRY', 1000, 20, 1200), fiyatSatiri('f2', 'm1', 'l2', 'EUR', '25.5000', '20.00', '30.6000'), fiyatSatiri('f3', 'm2', 'l1', 'USD', 10, 0, null)] } }, istekler),
      KIRACI,
      ['m1', 'm2'],
    )
    expect(sonuc.durum === 'tamam' && sonuc.fiyatlar.map((f) => [f.modelId, f.listeId, f.paraBirimi, f.net, f.kdvOrani, f.brut])).toEqual([
      ['m1', 'l1', 'TRY', 1000, 20, 1200],
      ['m1', 'l2', 'EUR', 25.5, 20, 30.6],
      ['m2', 'l1', 'USD', 10, 0, null],
    ])
    expect(istekler).toHaveLength(1)
    expect(istekler[0]?.adres.searchParams.get('model_id')).toBe('in.(m1,m2)')
    expect(istekler[0]?.yontem).toBe('GET')
  })

  it('model yoksa sorgu atılmaz', async () => {
    const istekler: KayitliIstek[] = []
    expect(await modelFiyatlariniOku(sahteIstemci({}, istekler), KIRACI, [])).toEqual({ durum: 'tamam', fiyatlar: [] })
    expect(istekler).toHaveLength(0)
  })

  it('fiyatı olmayan model: tamam ve boş (okunamadıdan ayrı); 42501 yetkisiz; hata, bozuk satır ve kesilmiş okuma olculemedi', async () => {
    expect(await modelFiyatlariniOku(sahteIstemci({ fiyat: { veri: [] } }), KIRACI, ['m1'])).toEqual({ durum: 'tamam', fiyatlar: [] })
    expect(await modelFiyatlariniOku(sahteIstemci({ fiyat: { kod: '42501' } }), KIRACI, ['m1'])).toEqual({ durum: 'yetkisiz' })
    expect(await modelFiyatlariniOku(sahteIstemci({ fiyat: { kod: 'XX000' } }), KIRACI, ['m1'])).toEqual({ durum: 'olculemedi' })
    expect(await modelFiyatlariniOku(sahteIstemci({ fiyat: { veri: [fiyatSatiri('f1', 'm1', 'l1', 'TRY', 'abc', 20, null)] } }), KIRACI, ['m1'])).toEqual({ durum: 'olculemedi' })
    const dolu = Array.from({ length: FIYAT_SAYFA_SINIRI }, (_, i) => fiyatSatiri(`f${i}`, 'm1', 'l1', 'TRY', 1, 20, 1.2))
    expect(await modelFiyatlariniOku(sahteIstemci({ fiyat: { veri: dolu } }), KIRACI, ['m1'])).toEqual({ durum: 'olculemedi' })
  })

  it('fiyatlariCoz: brut boş (null) kabul; brut metin değilse ve sayı değilse bütün okuma bozuk', () => {
    expect(fiyatlariCoz([fiyatSatiri('f1', 'm1', 'l1', 'TRY', 1, 20, null)])?.[0]?.brut).toBeNull()
    expect(fiyatlariCoz([fiyatSatiri('f1', 'm1', 'l1', 'TRY', 1, 20, null, { brut: 'x' })])).toBeNull()
    expect(fiyatlariCoz([fiyatSatiri('f1', 'm1', 'l1', '', 1, 20, null)])).toBeNull()
    expect(fiyatlariCoz([fiyatSatiri('f1', 'm1', 'l1', 'TRY', 1, 20, null, { turetilmis: 'evet' })])).toBeNull()
    expect(fiyatlariCoz(null)).toBeNull()
  })
})
