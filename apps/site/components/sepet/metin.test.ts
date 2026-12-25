// @vitest-environment node
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { sozluk } from '@/i18n'
import { enEk, trEk } from '@/i18n/sozluk/site-ek'
import { sepetMetniDilden, vazgecMetniDilden } from './dilden-metin'
import { SEPET_ANAHTARLARI, VAZGEC_ANAHTARLARI, sepetMetni } from './metin'

/**
 * URN-353: sepet ve sepetten vazgeç anahtarları iki dilde dolu, site-ek'teki üç anahtar kullanılır (öksüz yok) ve eksik anahtar sessiz kalmaz.
 */
const BU_KLASOR = path.dirname(fileURLToPath(import.meta.url))
const KAYNAKLAR = ['sepet-govdesi.tsx', 'vazgec-sayfasi.tsx', 'metin.ts'].map((d) => readFileSync(path.join(BU_KLASOR, d), 'utf8')).join('\n')

describe('sepet metin anahtarları', () => {
  it.each(['tr', 'en'] as const)('%s: her anahtar sözlükte dolu ve anahtarın kendisi değil', (dil) => {
    for (const metin of [sepetMetniDilden(dil), vazgecMetniDilden(dil)]) {
      for (const [anahtar, deger] of Object.entries(metin)) {
        expect(deger, `${dil} ${anahtar}`).toBeTypeOf('string')
        expect(deger.trim(), `${dil} ${anahtar}`).not.toBe('')
        expect(deger, `${dil} ${anahtar}`).not.toBe(anahtar)
      }
    }
    expect(Object.keys(sepetMetniDilden(dil)).sort()).toEqual([...SEPET_ANAHTARLARI].sort())
    expect(Object.keys(vazgecMetniDilden(dil)).sort()).toEqual([...VAZGEC_ANAHTARLARI].sort())
  })

  it('fiyatsız kalem üç anahtarı üretilmiş sözlükte (TSR-266), iki dilde doğru; site-ek\'te yinelenmez', () => {
    expect(sozluk('tr')['sp.fiyat-sorulur']).toBe('Fiyat sorulur')
    expect(sozluk('en')['sp.fiyat-sorulur']).toBe('Price on request')
    expect(sozluk('tr')['sp.fiyatsiz-1']).toBe('Fiyatsız {n} kalem toplama dahil değildir.')
    expect(sozluk('tr')['sp.fiyatsiz-n']).toBe('Fiyatsız {n} kalem toplama dahil değildir.')
    expect(sozluk('en')['sp.fiyatsiz-1']).toBe('1 item without a price is not included in the total.')
    expect(sozluk('en')['sp.fiyatsiz-n']).toBe('{n} items without a price are not included in the total.')
    for (const anahtar of ['sp.fiyat-sorulur', 'sp.fiyatsiz-1', 'sp.fiyatsiz-n']) {
      expect(Object.keys(trEk), anahtar).not.toContain(anahtar)
      expect(Object.keys(enEk), anahtar).not.toContain(anahtar)
    }
  })

  it('fiyatsız kalem anahtarları ve site-ek odeme.* anahtarı kaynakta gerçekten kullanılır (öksüz yok)', () => {
    for (const anahtar of ['sp.fiyat-sorulur', 'sp.fiyatsiz-1', 'sp.fiyatsiz-n', 'odeme.henuz-acik-degil']) expect(KAYNAKLAR, anahtar).toContain(`'${anahtar}'`)
  })

  it('eksik ya da boş anahtar ⟦anahtar⟧ yazar (sessiz boş metin yok); yer tutucu doldurulur', () => {
    expect(sepetMetni({}, 'sp.bos')).toBe('⟦sp.bos⟧')
    expect(sepetMetni({ 'sp.bos': '  ' }, 'sp.bos')).toBe('⟦sp.bos⟧')
    expect(sepetMetni({ 'sp.alt': '{n} ürün · {adet} adet' }, 'sp.alt', { n: 2, adet: 3 })).toBe('2 ürün · 3 adet')
  })
})
