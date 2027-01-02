import { describe, expect, it } from 'vitest'

import { sozluk } from '@/i18n'
import { ANA_SAYFA_BOLUMLERI } from '@/lib/panel/katalog-icerigi/bolumler'
import { EKSIK_ANAHTARLAR, KATALOG_ICERIGI_ANAHTARLARI } from './metin'
import { katalogIcerigiMetniDilden } from './metin-dilden'

/** URN-379: Ana sayfa ve Bilgi Merkezi ekranlarının sözlük anahtarları. */
describe('katalog içeriği metinleri', () => {
  it('sözlükte olmayan anahtarlar bilinir: eksik listesi gerçekle örtüşür (anahtar sözlüğe girince bu test kırılır, satır silinir)', () => {
    for (const dil of ['tr', 'en'] as const) {
      const s: Readonly<Record<string, string>> = sozluk(dil)
      const eksik = KATALOG_ICERIGI_ANAHTARLARI.filter((a) => s[a] === undefined)
      expect(eksik, dil).toEqual([...EKSIK_ANAHTARLAR])
    }
  })

  it('metin iki dilde de dolu: eksik olmayan anahtar boş dizge vermez; yalnız istenen anahtarlar taşınır (tam sözlük değil)', () => {
    for (const dil of ['tr', 'en'] as const) {
      const metin = katalogIcerigiMetniDilden(dil)
      const bos = Object.entries(metin).filter(([a, d]) => d === '' && !EKSIK_ANAHTARLAR.includes(a))
      expect(bos, dil).toEqual([])
      expect(Object.keys(metin).length).toBe(new Set(KATALOG_ICERIGI_ANAHTARLARI).size)
    }
  })

  it('bölüm listesi: her bölümün adı ve alt metni anahtar listesindedir; kimlikler tekildir', () => {
    expect(new Set(ANA_SAYFA_BOLUMLERI.map((b) => b.kimlik)).size).toBe(ANA_SAYFA_BOLUMLERI.length)
    for (const b of ANA_SAYFA_BOLUMLERI) {
      expect(KATALOG_ICERIGI_ANAHTARLARI).toContain(b.ad)
      expect(KATALOG_ICERIGI_ANAHTARLARI).toContain(b.alt)
    }
  })

  it('kaydedilmiş bir ayar izlenimi veren anahtar istenmez (kayıtlı / kaydedilmemiş durum satırı yok)', () => {
    const yasak = ['ma.kayitli', 'ma.degisti', 'ma.kaydedildi']
    for (const a of yasak) expect(KATALOG_ICERIGI_ANAHTARLARI as readonly string[]).not.toContain(a)
  })
})
