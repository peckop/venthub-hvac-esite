import { describe, expect, it } from 'vitest'

import { BOS_DURUM, type ListeDurumu } from '@/lib/panel/liste/tipler'

import { aramaIcinSadelestir, BIRIM_BOYUT, birimSayfasi, birimSorgusuUret, gorunenBirimAdi, SIRA_AD, SIRA_KOD, SIRA_PASIF, SIRA_TAM } from './sorgu'
import type { BirimSatiri } from './tipler'

/** URN-389: ölçü birimi listesinin SAF mantığı (arama, sıralama, sayfalama 50). Adres durumu `lk-` kalıbıdır. */
function birim(kod: string, ek: Partial<BirimSatiri> = {}): BirimSatiri {
  return { id: `id-${kod}`, kod, adTr: `Birim ${kod}`, adEn: `Unit ${kod}`, tamSayi: false, pasif: false, kullanim: 0, ...ek }
}
const durum = (ek: Partial<ListeDurumu> = {}): ListeDurumu => ({ ...BOS_DURUM, ...ek })
const kodlar = (s: readonly BirimSatiri[]): string[] => s.map((x) => x.kod)

const VERI: readonly BirimSatiri[] = [
  birim('rulo', { adTr: 'Rulo', adEn: null, tamSayi: true }),
  birim('adet', { adTr: 'Adet', adEn: 'Piece', tamSayi: true, kullanim: 4 }),
  birim('m2', { adTr: 'Metrekare', adEn: 'Square metre', pasif: true }),
  birim('metre', { adTr: 'İnce metre', adEn: 'Metre' }),
]

describe('birimSorgusuUret', () => {
  it('yalnız lk- parametrelerini (ilk değer) taşır', () => {
    expect(birimSorgusuUret({ 'lk-q': ['fan', 'x'], 'lk-p': '2', baska: 'y', bos: undefined })).toBe('lk-q=fan&lk-p=2')
    expect(birimSorgusuUret(undefined)).toBe('')
  })
})

describe('gorunenBirimAdi ve aramaIcinSadelestir', () => {
  it('EN yoksa TR; TR dilinde her zaman TR', () => {
    expect(gorunenBirimAdi(VERI[0] as BirimSatiri, 'en')).toBe('Rulo')
    expect(gorunenBirimAdi(VERI[1] as BirimSatiri, 'en')).toBe('Piece')
    expect(gorunenBirimAdi(VERI[1] as BirimSatiri, 'tr')).toBe('Adet')
  })

  it('Türkçe İ ve ı, büyük-küçük harf ve NBSP aramayı bozmaz', () => {
    expect(aramaIcinSadelestir('İNCE Irmak')).toBe(aramaIcinSadelestir('ince ırmak'))
    expect(aramaIcinSadelestir('a\u00a0b')).toBe('a b')
  })
})

describe('birimSayfasi', () => {
  it('varsayılan sıra kod artan; durum yokken bütün satırlar ve toplam', () => {
    const s = birimSayfasi(VERI, durum(), 'tr')
    expect(kodlar(s.satirlar)).toEqual(['adet', 'm2', 'metre', 'rulo'])
    expect([s.toplam, s.sayfa, s.boyut]).toEqual([4, 1, BIRIM_BOYUT])
  })

  it('arama: kod, TR ad ve EN ad; İ/ı duyarsız; her sözcük geçmeli', () => {
    expect(kodlar(birimSayfasi(VERI, durum({ arama: 'm2' }), 'tr').satirlar)).toEqual(['m2'])
    expect(kodlar(birimSayfasi(VERI, durum({ arama: 'INCE' }), 'tr').satirlar)).toEqual(['metre'])
    expect(kodlar(birimSayfasi(VERI, durum({ arama: 'piece' }), 'tr').satirlar)).toEqual(['adet'])
    expect(kodlar(birimSayfasi(VERI, durum({ arama: 'metre square' }), 'tr').satirlar)).toEqual(['m2'])
    expect(birimSayfasi(VERI, durum({ arama: 'yokböyle' }), 'tr').toplam).toBe(0)
  })

  it('sıralama: ad (dile göre), tam sayı, pasif, kod azalan; bilinmeyen sütun varsayılana düşer', () => {
    expect(kodlar(birimSayfasi(VERI, durum({ sira: { id: SIRA_AD, yon: 'artan' } }), 'tr').satirlar)).toEqual(['adet', 'metre', 'm2', 'rulo'])
    expect(kodlar(birimSayfasi(VERI, durum({ sira: { id: SIRA_KOD, yon: 'azalan' } }), 'tr').satirlar)).toEqual(['rulo', 'metre', 'm2', 'adet'])
    expect(kodlar(birimSayfasi(VERI, durum({ sira: { id: SIRA_TAM, yon: 'azalan' } }), 'tr').satirlar).slice(0, 2)).toEqual(['adet', 'rulo'])
    expect(kodlar(birimSayfasi(VERI, durum({ sira: { id: SIRA_PASIF, yon: 'azalan' } }), 'tr').satirlar)[0]).toBe('m2')
    expect(kodlar(birimSayfasi(VERI, durum({ sira: { id: 'olmayan', yon: 'azalan' } }), 'tr').satirlar)).toEqual(['adet', 'm2', 'metre', 'rulo'])
  })

  it('sayfalama: 50 satırlık sayfa, taşan sayfa son sayfaya kıstırılır, girdi değişmez', () => {
    const cok = Array.from({ length: 120 }, (_, i) => birim(`k${String(i).padStart(3, '0')}`))
    const once = JSON.stringify(cok)
    const s2 = birimSayfasi(cok, durum({ sayfa: 2 }), 'tr')
    expect([s2.satirlar.length, s2.sayfa, s2.toplam]).toEqual([50, 2, 120])
    expect(kodlar(s2.satirlar)[0]).toBe('k050')
    const son = birimSayfasi(cok, durum({ sayfa: 99 }), 'tr')
    expect([son.satirlar.length, son.sayfa]).toEqual([20, 3])
    expect(birimSayfasi(cok, durum({ sayfa: -4 }), 'tr').sayfa).toBe(1)
    expect(JSON.stringify(cok)).toBe(once)
  })

  it('bos liste: sayfa 1, toplam 0', () => {
    expect(birimSayfasi([], durum(), 'tr')).toEqual({ satirlar: [], toplam: 0, sayfa: 1, boyut: BIRIM_BOYUT })
  })
})
