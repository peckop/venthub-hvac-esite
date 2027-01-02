import { describe, expect, it } from 'vitest'

import { type KayitliIstek, sahteIstemci, type YanitSaglayici } from './seri-test-destek'
import { turAdlariOku } from './tur-okuma'

/** Gerçek Supabase istemcisi + sahte PostgREST (`seri-test-destek.ts`): iki GET gerçekten kurulur ve kaydedilir. */
const KIRACI = '11111111-1111-4111-8111-111111111111'

const kayitlar = (aile: unknown[], kategori: unknown[]): YanitSaglayici => (istek) =>
  istek.kaynak === 'aile' ? { veri: aile } : istek.kaynak === 'kategori' ? { veri: kategori } : undefined

describe('turAdlariOku (model listesi Tür sütunu)', () => {
  it('sayfadaki serilerin kategorisini iki kiracı süzgeçli GET ile çözer; tekrarlı ve boş seri kimlikleri bir kez sorulur', async () => {
    const istekler: KayitliIstek[] = []
    const istemci = sahteIstemci(
      kayitlar([{ id: 's1', kategori_id: 'k1', kod: 'seat-serisi' }, { id: 's2', kategori_id: 'k1', kod: 'lineo' }, { id: 's3', kategori_id: null }], [{ id: 'k1', ad_tr: 'Aksiyel Fan', ad_en: 'Axial Fan' }]),
      istekler,
    )
    const sonuc = await turAdlariOku(istemci, KIRACI, ['s1', 's2', 's2', null, 's3'])
    // `kodlar` (URN-416): seri kimliği → aile kodu; satır adındaki marka ön eki kuralı bu koda bağlıdır.
    expect(sonuc).toEqual({ durum: 'tamam', adlar: { s1: { tr: 'Aksiyel Fan', en: 'Axial Fan' }, s2: { tr: 'Aksiyel Fan', en: 'Axial Fan' } }, kodlar: { s1: 'seat-serisi', s2: 'lineo' } })
    expect(istekler.map((i) => [i.kaynak, i.yontem])).toEqual([['aile', 'GET'], ['kategori', 'GET']])
    for (const i of istekler) expect(i.adres.searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`)
    expect(istekler[0]?.adres.searchParams.get('id')).toBe('in.(s1,s2,s3)')
    expect(istekler[1]?.adres.searchParams.get('id')).toBe('in.(k1)')
  })

  it('görünmeyen kategori (yönetici politikası yok) hata değil: o seride tür yok', async () => {
    expect(await turAdlariOku(sahteIstemci(kayitlar([{ id: 's1', kategori_id: 'k9' }], [])), KIRACI, ['s1'])).toEqual({ durum: 'tamam', adlar: {}, kodlar: {} })
  })

  it('seri kimliği yoksa ya da kategorisi yoksa gereksiz sorgu atılmaz', async () => {
    const bos: KayitliIstek[] = []
    expect(await turAdlariOku(sahteIstemci(kayitlar([], []), bos), KIRACI, [null])).toEqual({ durum: 'tamam', adlar: {}, kodlar: {} })
    expect(bos).toHaveLength(0)
    const kategorisiz: KayitliIstek[] = []
    expect(await turAdlariOku(sahteIstemci(kayitlar([{ id: 's1', kategori_id: null }], []), kategorisiz), KIRACI, ['s1'])).toEqual({ durum: 'tamam', adlar: {}, kodlar: {} })
    expect(kategorisiz).toHaveLength(1)
  })

  it('kiracı yok, yetki ya da ağ hatası, bozuk şekil: olculemedi (uydurma ad yok)', async () => {
    const olculemedi = { durum: 'olculemedi' }
    expect(await turAdlariOku(sahteIstemci(kayitlar([], [])), null, ['s1'])).toEqual(olculemedi)
    expect(await turAdlariOku(sahteIstemci(() => ({ kod: '42501' })), KIRACI, ['s1'])).toEqual(olculemedi)
    expect(await turAdlariOku(sahteIstemci(() => ({ ag: true })), KIRACI, ['s1'])).toEqual(olculemedi)
    expect(await turAdlariOku(sahteIstemci(kayitlar([{ kategori_id: 'k1' }], [])), KIRACI, ['s1'])).toEqual(olculemedi)
    expect(await turAdlariOku(sahteIstemci((i) => (i.kaynak === 'aile' ? { veri: [{ id: 's1', kategori_id: 'k1' }] } : { veri: { bozuk: true } })), KIRACI, ['s1'])).toEqual(olculemedi)
  })
})
