import { describe, expect, it } from 'vitest'
import { turKartiAdresi } from './tur-karti-adresi'

const seri = (modelSayisi: number, href?: string) => ({ modelSayisi, ...(href === undefined ? {} : { href }) })

describe('turKartiAdresi (prototip KT.turAdres)', () => {
  it('tek modelli tek seri: tür sayfası (tür sayfası ürünü kartla gösterir)', () => {
    expect(turKartiAdresi({ href: '/tr/urunler/somine-fanlari', seriler: [seri(1, '/tr/urunler/somine-serisi')] })).toBe('/tr/urunler/somine-fanlari')
  })
  it('tek seri, birden çok model: seri sayfası', () => {
    expect(turKartiAdresi({ href: '/tr/urunler/kanal', seriler: [seri(8, '/tr/urunler/lineo')] })).toBe('/tr/urunler/lineo')
  })
  it('modeli olmayan seriler sayılmaz: bir modelli seri + modelsiz seri = tek seri', () => {
    expect(turKartiAdresi({ href: '/tur', seriler: [seri(0, '/bos'), seri(5, '/dolu')] })).toBe('/dolu')
  })
  it('birden çok modelli seri ya da seri adresi yok: tür sayfası', () => {
    expect(turKartiAdresi({ href: '/tur', seriler: [seri(3, '/a'), seri(4, '/b')] })).toBe('/tur')
    expect(turKartiAdresi({ href: '/tur', seriler: [seri(3)] })).toBe('/tur')
    expect(turKartiAdresi({ href: '/tur', seriler: [] })).toBe('/tur')
    expect(turKartiAdresi({ seriler: [] })).toBeUndefined()
  })
})
