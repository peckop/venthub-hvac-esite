import { describe, expect, it } from 'vitest'

import { devamEngeli, paketiYukle, parcala } from '../katalog-m2-canli.mjs'

const paket = [
  { tablo: 'katalog_marka', satirlar: [{ kod: 'a', ad: 'A', logo_yol: null }] },
  { tablo: 'katalog_aile', satirlar: [
    { kod: 's1', marka_id: { $ref: 'katalog_marka', anahtar: ['a'] } },
    { kod: 's2', marka_id: { $ref: 'katalog_marka', anahtar: ['yok'] } },
  ] },
]

function sahte(hataliKod?: string) {
  const yazilan: { tablo: string; satirlar: Record<string, unknown>[] }[] = []
  return {
    yazilan,
    kimlikler: async () => new Map([['a', 'id-a']]),
    yukle: async (tablo: string, satirlar: Record<string, unknown>[], kuru: boolean) => {
      const kotu = satirlar.map((s, i) => (s.kod === hataliKod ? { sira: i + 1, hatalar: ['bozuk'] } : { sira: i + 1 }))
      const hata = kotu.filter((x) => 'hatalar' in x).length
      if (!kuru) yazilan.push({ tablo, satirlar })
      return { satirlar: kotu, ozet: { ekle: satirlar.length - hata, hata } }
    },
  }
}

describe('katalog M2 canlı yükleme (KTL-148)', () => {
  it('bayraksız koşu hiçbir satır yazmaz', async () => {
    const kapi = sahte()
    const s = await paketiYukle(paket, kapi)
    expect(kapi.yazilan).toEqual([])
    expect(s.hatalar).toHaveLength(1)
  })

  it('izinli hata aşılınca o tablo yazılmadan durur', async () => {
    const kapi = sahte()
    const s = await paketiYukle(paket, kapi, { yaz: true })
    expect(kapi.yazilan.map((y) => y.tablo)).toEqual(['katalog_marka'])
    expect(s.durdu).toContain('katalog_aile')
  })

  it('izinli hata içinde temiz satırlar yazılır, atıf çözülür, null alan gönderilmez', async () => {
    const kapi = sahte()
    const s = await paketiYukle(paket, kapi, { yaz: true, izinliHata: 1 })
    expect(s.durdu).toBeNull()
    expect(kapi.yazilan).toEqual([
      { tablo: 'katalog_marka', satirlar: [{ kod: 'a', ad: 'A' }] },
      { tablo: 'katalog_aile', satirlar: [{ kod: 's1', marka_id: 'id-a' }] },
    ])
  })

  it('önizlemede hatalı satır ayıklanır ve yazılmaz', async () => {
    const kapi = sahte('s1')
    const s = await paketiYukle(paket, kapi, { yaz: true, izinliHata: 2 })
    expect(s.durdu).toBeNull()
    expect(kapi.yazilan.map((y) => y.tablo)).toEqual(['katalog_marka'])
  })

  it('kuru koşu üst kaydı yalnız pakette olan satırı hata saymaz, sınanmadı diye bildirir', async () => {
    const kapi = { ...sahte(), kimlikler: async () => new Map<string, string>() }
    const s = await paketiYukle(paket, kapi)
    expect(s.rapor[1]).toMatchObject({ sinanmadi: 1, atif_yok: 1 })
    expect(s.hatalar).toHaveLength(1)
  })

  it('yazımda çağrı hata fırlatırsa durur ve o ana kadarki sonuç kaydedilir', async () => {
    const kapi = sahte()
    const asil = kapi.yukle
    kapi.yukle = async (tablo, satirlar, kuru) => {
      if (!kuru && tablo === 'katalog_aile') throw new Error('23514')
      return asil(tablo, satirlar, kuru)
    }
    const kayit: unknown[] = []
    const s = await paketiYukle(paket, kapi, { yaz: true, izinliHata: 1, kaydet: (x: unknown) => kayit.push(x) })
    expect(s.durdu).toBe('katalog_aile: 23514')
    expect(kayit).toHaveLength(1)
  })

  it('geçersiz izinli hata değeriyle hiçbir şey yazılmaz', async () => {
    for (const izinliHata of [Number.NaN, -1, 1.5]) {
      const kapi = sahte()
      await expect(paketiYukle(paket, kapi, { yaz: true, izinliHata })).rejects.toThrow('izinli-hata')
      expect(kapi.yazilan).toEqual([])
    }
  })

  it('soru-cevap parçalanırken bir kategori bölünmez', () => {
    const satirlar = ['x', 'x', 'y', 'y', 'y'].map((kategori_id, sira) => ({ kategori_id, sira }))
    const p = parcala('katalog_kategori_sss', satirlar, { tavan: 3 })
    expect(p.map((x) => x.map((s) => s.kategori_id))).toEqual([['x', 'x'], ['y', 'y', 'y']])
  })

  it('dolu katalogda yazım yalnız --devam ile ve paketin taslak modelleri varken sürer', () => {
    const modeller = [{ tablo: 'katalog_model', satirlar: [{ sku: 'S1' }] }]
    expect(devamEngeli([], modeller, false)).toBeNull()
    expect(devamEngeli([{ sku: 'S1', durum: 'taslak' }], modeller, false)).toContain('--devam')
    expect(devamEngeli([{ sku: 'S1', durum: 'taslak' }], modeller, true)).toBeNull()
    expect(devamEngeli([{ sku: 'S1', durum: 'yayinda' }], modeller, true)).toContain('reddedildi')
    expect(devamEngeli([{ sku: 'S2', durum: 'taslak' }], modeller, true)).toContain('reddedildi')
  })

  it('kuru koşu grubu yalnız pakette olan özelliği hata saymaz', async () => {
    const ozellikli = [
      { tablo: 'katalog_ozellik_grup', satirlar: [{ kod: 'g' }] },
      { tablo: 'katalog_ozellik', satirlar: [{ anahtar: 'o', grup: 'g' }] },
      { tablo: 'katalog_ozellik_deger', satirlar: [{ kod: 'd', ozellik_id: { $ref: 'katalog_ozellik', anahtar: ['o'] } }] },
    ]
    const kapi = { ...sahte(), kimlikler: async () => new Map<string, string>() }
    const s = await paketiYukle(ozellikli, kapi)
    expect(s.hatalar).toEqual([])
    expect(s.rapor.map((r) => r.sinanmadi)).toEqual([0, 1, 1])
  })
})
