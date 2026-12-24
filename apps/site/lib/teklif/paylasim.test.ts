import { describe, expect, it, vi } from 'vitest'

import { adresiPaylas, listeAdresi, listeOku } from './paylasim'

describe('listeAdresi', () => {
  it('yalnız model kodu ve adet taşır; boş listede adres yoktur', () => {
    expect(listeAdresi('https://venthub.com.tr/tr/teklif-iste', [{ sku: 'VRT-16153', adet: 2 }, { sku: 'VRT-16108', adet: 1 }])).toBe(
      'https://venthub.com.tr/tr/teklif-iste?liste=VRT-16153:2,VRT-16108:1',
    )
    expect(listeAdresi('https://x/tr/teklif-iste', [])).toBeNull()
  })

  it('geçersiz kodu atar, adedi 1..9999 aralığına kırpar (eski kayıt 999a İNDİRİLMEZ), en çok 50 kalem yazar', () => {
    expect(listeAdresi('/t', [{ sku: 'a b', adet: 1 }, { sku: 'A;B', adet: 1 }])).toBeNull()
    expect(listeAdresi('/t', [{ sku: 'A', adet: 0 }, { sku: 'B', adet: 99999 }, { sku: 'C', adet: 2.9 }, { sku: 'D', adet: 5000 }])).toBe('/t?liste=A:1,B:9999,C:2,D:5000')
    const cok = Array.from({ length: 80 }, (_, i) => ({ sku: `K${i}`, adet: 1 }))
    expect(listeAdresi('/t', cok)?.split(',')).toHaveLength(50)
  })
})

describe('listeOku (adres dışarıdan gelir)', () => {
  it('adresin yazdığı biçimi geri okur', () => {
    expect(listeOku('VRT-16153:2,VRT-16108:1')).toEqual([{ sku: 'VRT-16153', adet: 2 }, { sku: 'VRT-16108', adet: 1 }])
  })

  it('boş, bozuk ve tekrarlı girdiyi ayıklar; adet yoksa 1, sınır dışıysa kırpılır', () => {
    expect(listeOku(null)).toEqual([])
    expect(listeOku('')).toEqual([])
    expect(listeOku('<script>:1,A B:2,:3,X:abc,Y:0,Z:99999,X:5')).toEqual([{ sku: 'X', adet: 1 }, { sku: 'Y', adet: 1 }, { sku: 'Z', adet: 9999 }])
    expect(listeOku('K')).toEqual([{ sku: 'K', adet: 1 }])
    // 999'u aşan (eski sınır 9999) adet SESSİZCE kesilmez: listede kalır, görünür uyarı doğurur.
    expect(listeOku('A:1500')).toEqual([{ sku: 'A', adet: 1500 }])
  })

  it('en çok 50 kalem okur', () => {
    expect(listeOku(Array.from({ length: 90 }, (_, i) => `K${i}:1`).join(','))).toHaveLength(50)
  })
})

describe('adresiPaylas', () => {
  it('paylaşım menüsü varsa onu kullanır', async () => {
    const share = vi.fn(async () => {})
    const yaz = vi.fn(async () => {})
    expect(await adresiPaylas('https://x', { share, yaz })).toBe('paylasildi')
    expect(share).toHaveBeenCalledWith({ title: 'VentHub', url: 'https://x' })
    expect(yaz).not.toHaveBeenCalled()
  })

  it('kullanıcı paylaşımdan vazgeçerse (AbortError) kopyalamaz, null döner', async () => {
    const yaz = vi.fn(async () => {})
    const iptal = Object.assign(new Error('iptal'), { name: 'AbortError' })
    expect(await adresiPaylas('https://x', { share: async () => Promise.reject(iptal), yaz })).toBeNull()
    expect(yaz).not.toHaveBeenCalled()
  })

  it('menü yoksa ya da hata verirse bağlantıyı kopyalar; ikisi de yoksa null', async () => {
    const yaz = vi.fn(async () => {})
    expect(await adresiPaylas('https://x', { yaz })).toBe('kopyalandi')
    expect(await adresiPaylas('https://x', { share: async () => Promise.reject(new Error('NotAllowedError')), yaz })).toBe('kopyalandi')
    expect(await adresiPaylas('https://x', {})).toBeNull()
    expect(await adresiPaylas('https://x', { yaz: async () => Promise.reject(new Error('izin yok')) })).toBeNull()
  })
})
