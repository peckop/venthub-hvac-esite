import { describe, expect, it, vi } from 'vitest'
import { sayfaCoz, type SayfaYukleyicileri } from './cozum'
import { kasaBolumAdresi, kasaSerisiMi, kasaUstSerisi } from './kasa-iliskisi'

/**
 * QE-B Kasa (prototip `kart:false` + `ustSeri`, katalog-grup-2026-11-24b.json:166-193): kart çizilmez, adres üst serinin kasalar bölümüne
 * kalıcı yönlenir, model kırıntısı ve "seriye dön" doğrudan o bölüme gider. Rota tablosu gerçektir; yükleyiciler sahtedir.
 */
const yukleyici = (): SayfaYukleyicileri => ({
  kategori: vi.fn(async () => null),
  aile: vi.fn(async () => ({ ad_tr: 'AVenS QE-B Kasa', ad_en: 'AVenS QE-B Housing' })),
  ustAile: vi.fn(async () => null),
  model: vi.fn(async () => null),
  uygulamalar: vi.fn(async () => []),
  marka: vi.fn(async () => null),
})

const SERILER = [
  { kod: 'vortice-vort-quadro-evo', slug_tr: 'vortice-vort-quadro-evo', slug_en: 'vortice-vort-quadro-evo' },
  { kod: 'avens-qe-b-kasa', slug_tr: 'avens-qe-b-kasa', slug_en: 'avens-qe-b-housing' },
]

describe('kasa serisi ilişkisi', () => {
  it('yalnız tanımlı kasa serisi kart:false sayılır; üst serisi ve bölümü bulunur', () => {
    expect(kasaSerisiMi('avens-qe-b-kasa')).toBe(true)
    expect(kasaSerisiMi('vortice-vort-quadro-evo')).toBe(false)
    expect(kasaUstSerisi('avens-qe-b-kasa')).toEqual({ ustKod: 'vortice-vort-quadro-evo', bolumId: 'kasalar' })
    expect(kasaUstSerisi('baska')).toBeNull()
  })

  it.each([
    ['tr', 'urunler', 'avens-qe-b-kasa', '/tr/urunler/vortice-vort-quadro-evo#k-kasalar'],
    ['en', 'products', 'avens-qe-b-housing', '/en/products/vortice-vort-quadro-evo#k-kasalar'],
  ] as const)('%s kasa adresi 308 hedefine (üst seri + #k-kasalar) çözülür, DB yükleyicisine gidilmez', async (dil, bolum, slug, hedef) => {
    const y = yukleyici()
    expect(await sayfaCoz(dil, bolum, slug, y)).toEqual({ durum: 'yonlen', adres: hedef })
    expect(y.aile).not.toHaveBeenCalled()
  })

  it('model kırıntısı / seriye dön adresi doğrudan bölüme gider; kasa olmayan seri ve eksik üst seri için undefined', () => {
    expect(kasaBolumAdresi('tr', 'avens-qe-b-kasa', SERILER)).toBe('/tr/urunler/vortice-vort-quadro-evo#k-kasalar')
    expect(kasaBolumAdresi('en', 'avens-qe-b-kasa', SERILER)).toBe('/en/products/vortice-vort-quadro-evo#k-kasalar')
    expect(kasaBolumAdresi('tr', 'vortice-vort-quadro-evo', SERILER)).toBeUndefined()
    expect(kasaBolumAdresi('tr', 'avens-qe-b-kasa', SERILER.slice(1))).toBeUndefined()
  })
})
