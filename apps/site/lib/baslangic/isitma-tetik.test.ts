import { describe, expect, it, vi } from 'vitest'
import { etiket } from '@/lib/tazeleme/etiket'
import { hesapEtkilendiMi, webhookSonrasiIsit, yenidenIsit } from './isitma-tetik'

const K = '11111111-1111-4111-8111-111111111111'

describe('hesapEtkilendiMi (hangi etiket veri setini düşürür)', () => {
  it('aile, urun, kategori, marka listeleri ve kademe etiketi veri setini düşürür', () => {
    for (const t of ['aile', 'urun', 'kategori', 'marka'] as const) expect(hesapEtkilendiMi([etiket.liste(K, 'tr', t)])).toBe(true)
    expect(hesapEtkilendiMi([etiket.kademe(K, 'en')])).toBe(true)
    expect(hesapEtkilendiMi([etiket.kademe(K, 'tr', 'model-1')])).toBe(true)
  })

  it('ilgisiz etiketler ve bozuk metin tetiklemez, fırlatmaz', () => {
    expect(hesapEtkilendiMi([etiket.fiyat(K, 'tr'), etiket.yasal(K, 'en'), etiket.liste(K, 'tr', 'menu'), 'bozuk', ''])).toBe(false)
    expect(hesapEtkilendiMi([])).toBe(false)
  })

  it('karışık listede tek ilgili etiket yeter', () => {
    expect(hesapEtkilendiMi([etiket.fiyat(K, 'tr'), etiket.liste(K, 'en', 'urun')])).toBe(true)
  })
})

describe('yenidenIsit (tek uçuşlu, en çok bir ek tur)', () => {
  it('koşan tur yokken bir kez çalışır', async () => {
    const f = vi.fn(async () => undefined)
    await yenidenIsit(f)
    expect(f).toHaveBeenCalledTimes(1)
  })

  it('koşan tur sürerken gelen N çağrı aynı sürece bağlanır ve toplam en çok 2 tur eder', async () => {
    let birak: () => void = () => undefined
    const f = vi.fn(() => new Promise<void>((coz) => { birak = coz }))
    const ilk = yenidenIsit(f)
    const digerleri = [yenidenIsit(f), yenidenIsit(f), yenidenIsit(f)]
    expect(f).toHaveBeenCalledTimes(1)
    birak() // 1. tur biter, bekleyen işaret 2. turu başlatır
    await new Promise((coz) => setTimeout(coz, 0))
    expect(f).toHaveBeenCalledTimes(2)
    birak()
    await Promise.all([ilk, ...digerleri])
    expect(f).toHaveBeenCalledTimes(2)
  })

  it('tur bitince kilit açılır: sonraki çağrı yeni tur başlatır; ısıtma hatası fırlatmaz ve kilidi bırakmaz', async () => {
    const hatali = vi.fn(async () => { throw new Error('düştü') })
    await expect(yenidenIsit(hatali)).resolves.toBeUndefined()
    const f = vi.fn(async () => undefined)
    await yenidenIsit(f)
    expect(f).toHaveBeenCalledTimes(1)
  })

  it('webhookSonrasiIsit ilk bekleme olmadan yerel uca iki dil için gider', async () => {
    const bekle = vi.fn(async () => undefined)
    const adresler: string[] = []
    await webhookSonrasiIsit('4000', { getir: async (a) => { adresler.push(a); return { status: 200 } }, bekle })
    expect(adresler).toHaveLength(2)
    expect(adresler.every((a) => a.startsWith('http://127.0.0.1:4000/api/hesapla-sec?'))).toBe(true)
    expect(bekle).not.toHaveBeenCalled()
  })
})
