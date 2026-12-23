// @vitest-environment node
import { NextRequest } from 'next/server'
import { describe, expect, it, vi } from 'vitest'
import { dilOnekiKarari } from '@/lib/dil-oneki'
import { adresCoz } from '@/lib/rota'
import type { YenilemeSonucu } from '@/lib/yetki/oturum-yenile'
import { ESKI_ADRES_HARITASI, GONE_ADRESLERI, YONLENDIRME_HARITASI } from './index'
import { MODEL_KODU_SATIRLARI } from './model-kodu'

const yenile = vi.hoisted(() => ({ sonuc: { tur: 'gerekmedi', yazilacaklar: [] } as YenilemeSonucu }))
vi.mock('@/lib/yetki/oturum-yenile', () => ({ oturumuYenile: vi.fn(async () => yenile.sonuc) }))
import { proxy } from '../../proxy'

/**
 * INV-MODEL-KODU-308-1 (KTL-241): ürün kodu değişen 15 modelin eski kodlu adresi (TR ve EN) yeni adrese TEK kalıcı 308 alır.
 * Hedef yeni sitede yaşıyor (rota tablosu), eski kodlu adres artık yaşamıyor, zincir ve çakışma yok.
 * Sıra: bu PR veri yazımından SONRA birleşir; öncesinde hedef henüz canlıda olmayacağı için birleşme bekletilir (PR gövdesi).
 */
describe('INV-MODEL-KODU-308-1', () => {
  it('15 model × 2 dil = 30 satır; anahtarlar tekil; hedef anahtar değil (zincir yok)', () => {
    expect(MODEL_KODU_SATIRLARI).toHaveLength(30)
    const anahtarlar = MODEL_KODU_SATIRLARI.map(([eski]) => eski)
    expect(new Set(anahtarlar).size).toBe(30)
    for (const [eski, yeni] of MODEL_KODU_SATIRLARI) {
      expect(eski, eski).not.toBe(yeni)
      expect(anahtarlar, `${yeni} anahtar olamaz (zincir)`).not.toContain(yeni)
      expect(eski.split('/')[1]).toBe(yeni.split('/')[1]) // aynı dil
      expect(`${eski}${yeni}`, eski).not.toMatch(/[?#]/)
    }
    expect(MODEL_KODU_SATIRLARI.filter(([eski]) => eski.startsWith('/tr/'))).toHaveLength(15)
    expect(MODEL_KODU_SATIRLARI.filter(([eski]) => eski.startsWith('/en/'))).toHaveLength(15)
  })

  it('hedef yeni sitede yaşıyor (rota tablosu), eski kodlu adres artık yaşamıyor', () => {
    for (const [eski, yeni] of MODEL_KODU_SATIRLARI) {
      expect(adresCoz(yeni), yeni).not.toBeNull()
      expect(adresCoz(eski), `${eski} tohumda olmamalı`).toBeNull()
    }
  })

  it('üretilmiş harita ve kalkmış adres kümesiyle çakışmaz; birleşik harita ikisinin toplamıdır', () => {
    for (const [eski, yeni] of MODEL_KODU_SATIRLARI) {
      expect(ESKI_ADRES_HARITASI.has(eski), eski).toBe(false)
      expect(GONE_ADRESLERI.has(eski), eski).toBe(false)
      expect(ESKI_ADRES_HARITASI.has(yeni), yeni).toBe(false)
    }
    expect(YONLENDIRME_HARITASI.size).toBe(ESKI_ADRES_HARITASI.size + 30)
  })

  it('karar: eski kodlu adres tek 308, hedef yeni adres; sondaki eğik çizgi de tek sıçrama; yeni adres geçer', () => {
    for (const [eski, yeni] of MODEL_KODU_SATIRLARI) {
      expect(dilOnekiKarari({ yol: eski }), eski).toEqual({ tur: 'eski-adres', durum: 308, hedefYol: yeni })
      expect(dilOnekiKarari({ yol: `${eski}/` }), `${eski}/`).toEqual({ tur: 'eski-adres', durum: 308, hedefYol: yeni })
      expect(dilOnekiKarari({ yol: yeni }).tur, yeni).not.toBe('eski-adres')
    }
  })

  it('proxy: 308 + Location yeni adres; sorgu parametresi adres şeması A7 gereği HEDEFE TAŞINMAZ (tüm eski adreslerle aynı); ikinci istek sıçramaz', async () => {
    const [eski, yeni] = MODEL_KODU_SATIRLARI[0] ?? ['', '']
    const y = await proxy(new NextRequest(`https://ornek.test${eski}?utm_source=x`))
    expect(y.status).toBe(308)
    expect(new URL(y.headers.get('location') ?? '').pathname).toBe(yeni)
    expect(new URL(y.headers.get('location') ?? '').search).toBe('')
    const ikinci = await proxy(new NextRequest(`https://ornek.test${yeni}`))
    expect(ikinci.status).not.toBe(308)
  })
})
