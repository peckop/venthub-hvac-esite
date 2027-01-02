import { describe, expect, it } from 'vitest'
import { atlandiDurdur, atlandiHatalari, slugCakismaMetni, slugCakismalari } from '../../db/product-data/atlandi-denetimi.mjs'
import { raporDenetle as olcuCizimiRapor } from '../katalog-olcu-cizimi.mjs'
import { raporDenetle as seriKaydiRapor } from '../katalog-seri-kaydi.mjs'
import { baslikSatiri, cikisKodu, kapsam, rpcAtlananSayisi } from '../../db/tohum/yazici.mjs'

// KTL-402 (PR-A): katalog_isle ozet.atlandi artık hiçbir yükleyicide sessiz geçmez; slug çakışması veritabanına gitmeden görünür.

describe('atlandiHatalari (kuru koşu raporu)', () => {
  it('atlandi yok ya da 0 ise hata yok (eski RPC çıktısında alan hiç yoktu)', () => {
    expect(atlandiHatalari(undefined)).toEqual([])
    expect(atlandiHatalari({})).toEqual([])
    expect(atlandiHatalari({ atlandi: 0 })).toEqual([])
    expect(atlandiHatalari({ atlandi: 'x' })).toEqual([])
  })
  it('atlandi > 0 ise tek hata, sayıyı söyler', () => {
    const h = atlandiHatalari({ atlandi: 3 })
    expect(h).toHaveLength(1)
    expect(h[0]).toContain('3 satır ATLANDI')
  })
})

describe('atlandiDurdur (gerçek yazım sonrası)', () => {
  it('atlanan yoksa sessiz', () => {
    expect(() => atlandiDurdur({ atlandi: 0 })).not.toThrow()
    expect(() => atlandiDurdur(undefined)).not.toThrow()
  })
  it('atlanan varsa "YAZILDI n/n" denmez: istisna, yedek yolu mesajda', () => {
    expect(() => atlandiDurdur({ atlandi: 2 }, 'yedek.json')).toThrow(/YAZILDI AMA 2 satır ATLANDI.*yedek\.json/)
  })
})

describe('yükleyicilerin raporDenetle kolu atlandi sayısını hata sayar', () => {
  const temiz = { ok: true, ozet: { toplam: 2, hata: 0, ekle: 0, sil: 0, atlandi: 0 }, satirlar: [] }
  const atlayan = { ok: true, ozet: { toplam: 2, hata: 0, ekle: 0, sil: 0, atlandi: 1 }, satirlar: [] }
  it('katalog-seri-kaydi', () => {
    expect(seriKaydiRapor(temiz, 2)).toEqual([])
    expect(seriKaydiRapor(atlayan, 2).join(' ')).toContain('ATLANDI')
  })
  it('katalog-olcu-cizimi', () => {
    expect(olcuCizimiRapor(temiz, 2)).toEqual([])
    expect(olcuCizimiRapor(atlayan, 2).join(' ')).toContain('ATLANDI')
  })
})

describe('tohum yazıcısı: RPC atlandı sayılır ve başlık "YAZILDI n/n" demez', () => {
  it('atlanan yoksa bugünkü davranış', () => {
    const s = { yazildi: true, tablolar: [{ tablo: 'katalog_aile', toplam: 5, ekle: 5, guncelle: 0, degismez: 0, hata: 0, rpcAtlandi: 0 }] }
    expect(baslikSatiri(s)).toBe('YAZILDI (5/5 satir)')
    expect(cikisKodu(s)).toBe(0)
  })
  it('RPC atladıysa KISMI ve çıkış kodu 2', () => {
    const s = { yazildi: true, tablolar: [{ tablo: 'katalog_aile', toplam: 5, ekle: 3, guncelle: 0, degismez: 0, hata: 0, rpcAtlandi: 2 }] }
    expect(kapsam(s)).toEqual({ toplam: 5, dogrulanan: 3, atlanan: 0, tam: false })
    expect(rpcAtlananSayisi(s)).toBe(2)
    expect(baslikSatiri(s)).toContain('YAZILDI KISMI (3/5')
    expect(cikisKodu(s)).toBe(2)
  })
  it('kuru koşuda da görünür', () => {
    const s = { yazildi: false, tablolar: [{ tablo: 'katalog_aile', toplam: 4, ekle: 3, guncelle: 0, degismez: 0, hata: 0, rpcAtlandi: 1 }] }
    expect(baslikSatiri(s)).toContain('KURU KOSU KISMI')
    expect(baslikSatiri(s)).toContain('1 satir ATLANACAK')
  })
})

describe('slugCakismalari', () => {
  const mevcut = [
    { anahtar: 'panel-seri', slug_tr: 'ozel-seri', slug_en: 'special-series', kaynak: 'panel' },
    { anahtar: 'vortice-x', slug_tr: 'x-serisi', slug_en: 'x-series', kaynak: 'design-katalog' },
  ]
  it('aynı slug farklı kodla gelirse çakışma, panel kaynağı görünür', () => {
    const c = slugCakismalari([{ kod: 'paket-seri', slug_tr: 'ozel-seri', slug_en: 'yeni-en' }], mevcut)
    expect(c).toEqual([{ anahtar: 'paket-seri', alan: 'slug_tr', slug: 'ozel-seri', mevcutAnahtar: 'panel-seri', mevcutKaynak: 'panel' }])
    expect(slugCakismaMetni(c[0]!)).toContain("paket-seri: slug_tr 'ozel-seri' zaten panel-seri satırında (kaynak: panel)")
  })
  it('aynı kodun kendi slug\'ı çakışma değildir (güncelleme)', () => {
    expect(slugCakismalari([{ kod: 'vortice-x', slug_tr: 'x-serisi', slug_en: 'x-series' }], mevcut)).toEqual([])
  })
  it('model için anahtar sku; slug yoksa ya da boşsa sessiz', () => {
    expect(slugCakismalari([{ sku: 'VRT-1' }, { sku: 'VRT-2', slug_tr: '', slug_en: null }], mevcut)).toEqual([])
    const c = slugCakismalari([{ sku: 'VRT-9', slug_en: 'x-series' }], mevcut)
    expect(c).toHaveLength(1)
    expect(c[0]!.alan).toBe('slug_en')
  })
  it('iki dilde de çakışırsa iki kayıt', () => {
    expect(slugCakismalari([{ kod: 'a', slug_tr: 'ozel-seri', slug_en: 'special-series' }], mevcut)).toHaveLength(2)
  })
})
