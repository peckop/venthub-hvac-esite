import { describe, expect, it } from 'vitest'

import { csvMetniDilden, SOZLUK_ANAHTARLARI, teklifMetniDilden, YEREL_METINLER } from './metin'
import { teklifZinciri, ZINCIRLI_DURUMLAR } from './zincir'

describe('teklif metni', () => {
  it('her sabit sözlük anahtarı iki dilde de dolu gelir (eksik anahtar hata verir)', () => {
    for (const dil of ['tr', 'en'] as const) {
      const m = teklifMetniDilden(dil)
      for (const a of SOZLUK_ANAHTARLARI) expect(m[a], `${dil} ${a}`).toBeTruthy()
    }
  })

  it('Pano kartının "N gündür" anahtarları istemci listesinde ve iki dilde dolu gelir (liste dışı anahtar boş metin çizerdi)', () => {
    for (const dil of ['tr', 'en'] as const) {
      const m = teklifMetniDilden(dil)
      for (const a of ['tk.pano-bekle', 'tk.pano-bekle-ipucu'] as const) {
        expect(SOZLUK_ANAHTARLARI, a).toContain(a)
        expect(m[a], `${dil} ${a}`).toBeTruthy()
      }
    }
  })

  it('belge zincirinin istediği her anahtar istemci metninde var; halka adı, durum yazısı ve ipucu iki dilde dolu (eksikse düğme adı ": · :" çıkardı)', () => {
    const belge = { id: 'k1', no: 'T-1', tarih: '01.01.2026', tutar: '1 ₺' }
    for (const dil of ['tr', 'en'] as const) {
      const m = teklifMetniDilden(dil)
      const istenen: string[] = []
      const M = (a: string): string => {
        istenen.push(a)
        return m[a] ?? ''
      }
      for (const durum of ZINCIRLI_DURUMLAR) {
        const z = teklifZinciri(durum, belge, M, durum === 'siparise_dondu')
        expect(z, `${dil} ${durum}`).not.toBeNull()
        expect(z?.ipucu, `${dil} ${durum} ipucu`).toBeTruthy()
        expect(z?.ipucu, `${dil} ${durum} ipucu`).not.toContain('{')
        for (const adim of z?.zincir ?? []) {
          expect(adim.ad, `${dil} ${durum} halka`).toBeTruthy()
          expect(adim.durumAd, `${dil} ${durum} durum`).toBeTruthy()
          expect(adim.bekleAd, `${dil} ${durum} bekle`).toBeTruthy()
        }
      }
      expect(istenen.length).toBeGreaterThan(0)
      for (const a of new Set(istenen)) expect([...SOZLUK_ANAHTARLARI, ...Object.keys(YEREL_METINLER[dil])] as readonly string[], `${dil} ${a}`).toContain(a)
    }
  })

  it('yerel anahtarlar TR ve EN kümesinde aynıdır ve hepsi dolu', () => {
    expect(Object.keys(YEREL_METINLER.en).sort()).toEqual(Object.keys(YEREL_METINLER.tr).sort())
    for (const dil of ['tr', 'en'] as const) for (const [a, d] of Object.entries(YEREL_METINLER[dil])) expect(d, `${dil} ${a}`).not.toBe('')
  })

  it('canlı karşılığı olmayan durum adları ve kayıp = "Reddedildi" sözlükten gelir', () => {
    const m = teklifMetniDilden('tr')
    expect(m['bl.d-kayip']).toBe('Reddedildi')
    expect(m['bl.d-onay_bekliyor']).toBe('Onay bekliyor')
  })

  it('CSV metni: başlıklar ve KVKK notu iki dilde dolu', () => {
    for (const dil of ['tr', 'en'] as const) {
      const c = csvMetniDilden(dil)
      for (const a of [c.no, c.revizyon, c.musteri, c.durum, c.genel, c.vergisiz, c.para, c.gecerlilik, c.tarih, c.kvkkNotu]) expect(a).toBeTruthy()
      expect(c.durumAdi('taslak')).toBeTruthy()
    }
  })
})
