// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * URN-435: ölçüm yolu "hepsini seç" kimlik eylemleri. Kapı (üç ölçüm kilidi) kapalıyken hiçbir şey okunmaz (404 fırlatır); açıkken örnek veriyle SALT OKUNUR çalışır, yazma yoktur.
 * Üretim sayfaları bu eylemleri bağlamaz (aşağıda kaynak taramasıyla ölçülür).
 */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
vi.mock('./ortam', () => ({ panelOlcumKapisi: kapi }))

import { readFileSync } from 'node:fs'
import path from 'node:path'

import { olcumGorselKimlikleri, olcumIliskiKimlikleri, olcumSeriKimlikleri, olcumUrunKimlikleri } from './kimlik-eylem'

beforeEach(() => {
  kapi.mockReset()
  kapi.mockResolvedValue(undefined)
})

describe('ölçüm kimlik eylemleri: kapı', () => {
  it.each([
    ['urun', () => olcumUrunKimlikleri('')],
    ['seri', () => olcumSeriKimlikleri('', 'tr')],
    ['gorsel', () => olcumGorselKimlikleri('')],
    ['iliski', () => olcumIliskiKimlikleri('', 'tr')],
  ])('kapı kapalıyken (%s) 404 fırlatır, okuma sonucu dönmez', async (_ad, cagir) => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    await expect(cagir()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(kapi).toHaveBeenCalledTimes(1)
  })
})

describe('ölçüm kimlik eylemleri: kapı açık, örnek veri', () => {
  it('Ürünler: örnek modellerin kimlikleri döner (ok, yinelenen yok, en az bir)', async () => {
    const s = await olcumUrunKimlikleri('')
    if (!s.ok) throw new Error('ok beklendi')
    expect(s.kimlikler.length).toBeGreaterThan(0)
    expect(new Set(s.kimlikler).size).toBe(s.kimlikler.length)
  })

  it('Seri, Görseller ve İlişkiler: sonuç sabit şekil (ok + kimlikler ya da ok:false), fırlatma yok', async () => {
    for (const s of [await olcumSeriKimlikleri('', 'tr'), await olcumGorselKimlikleri(''), await olcumIliskiKimlikleri('', 'en')]) {
      if (s.ok) expect(Array.isArray(s.kimlikler)).toBe(true)
      else expect(['yetkisiz', 'okunamadi']).toContain(s.hata)
    }
  })
})

describe('üretim yolu ölçüm eylemlerini bağlamaz', () => {
  it('(panel) sayfaları ve gövdeleri lib/panel-olcum/kimlik-eylem içe almaz; ölçüm sayfaları dinamik içe alır', () => {
    const kok = path.resolve(process.cwd(), 'app/[lang]')
    const oku = (g: string): string => readFileSync(path.join(kok, g), 'utf8')
    for (const g of ['(panel)/panel/urunler/page.tsx', '(panel)/panel/urunler/govde.tsx', '(panel)/panel/gorseller/page.tsx', '(panel)/panel/gorseller/govde.tsx', '(panel)/panel/urun-iliskileri/page.tsx', '(panel)/panel/urun-iliskileri/govde.tsx']) {
      expect(oku(g), g).not.toContain('panel-olcum/kimlik-eylem')
    }
    for (const g of ['(panel-olcum)/panel-olcum/urunler/page.tsx', '(panel-olcum)/panel-olcum/gorseller/page.tsx', '(panel-olcum)/panel-olcum/urun-iliskileri/page.tsx']) {
      const k = oku(g)
      expect(k, g).toContain("await import('@/lib/panel-olcum/kimlik-eylem')")
      // Dinamik içe alma, üretimde ölü dalı atılan 404 kapısından SONRA gelir.
      expect(k.indexOf("process.env.NODE_ENV === 'production'"), g).toBeLessThan(k.indexOf("await import('@/lib/panel-olcum/kimlik-eylem')"))
    }
  })
})
