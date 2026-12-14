import { describe, expect, it } from 'vitest'

import { paketiYukle } from '../katalog-m2-canli.mjs'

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
})
