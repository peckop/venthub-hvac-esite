import { beforeEach, describe, expect, it, vi } from 'vitest'
import { etiket } from '@/lib/tazeleme/etiket'
import { hesapEtkilendiMi, SESSIZLIK_MS, TUR_ARASI_MS, tetikSifirla, webhookSonrasiIsit, yenidenIsit, type Zamanlama } from './isitma-tetik'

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

/**
 * Sahte saat: `bekle(ms)` sanal saati ilerletir ve aradaki zamanlanmış olayları (webhook çağrıları) sırayla ateşler.
 * Gerçek zamanlayıcı yok; sınav milisaniyede biter.
 */
function sahteZaman(olayZamanlari: readonly number[], olay: () => void): { z: Zamanlama; saat: () => number } {
  let saat = 0
  let sira = 0
  const z: Zamanlama = {
    simdi: () => saat,
    bekle: async (ms) => {
      const hedef = saat + ms
      while (sira < olayZamanlari.length && olayZamanlari[sira]! <= hedef) {
        saat = Math.max(saat, olayZamanlari[sira]!)
        sira++
        olay()
      }
      saat = hedef
      await Promise.resolve()
    },
  }
  return { z, saat: () => saat }
}

describe('yenidenIsit (durulunca ısıt, tur arası en az TUR_ARASI_MS, tek uçuş)', () => {
  beforeEach(() => tetikSifirla())

  it('tek olay: SESSIZLIK_MS sessizlik beklenir, sonra bir kez ısıtılır', async () => {
    const f = vi.fn(async () => undefined)
    const { z, saat } = sahteZaman([], () => undefined)
    await yenidenIsit(f, z)
    expect(f).toHaveBeenCalledTimes(1)
    expect(saat()).toBe(SESSIZLIK_MS)
  })

  it('olay yağmuru (aynı anda 50 çağrı) tek tura iner', async () => {
    const f = vi.fn(async () => undefined)
    const { z } = sahteZaman([], () => undefined)
    await Promise.all(Array.from({ length: 50 }, () => yenidenIsit(f, z)))
    expect(f).toHaveBeenCalledTimes(1)
  })

  it('5 dakikaya yayılmış 100 olay en çok 5 tur ısıtır (sıra dışı sınır: dakikada 1)', async () => {
    const zamanlar = Array.from({ length: 100 }, (_, i) => Math.round((i / 99) * 300_000))
    const s = sahteZaman(zamanlar.slice(1), () => void yenidenIsit(f, s.z))
    const z = s.z
    const f = vi.fn(async () => { await z.bekle(5_000) }) // ısıtma 5 sn (sanal) sürer
    await yenidenIsit(f, z) // t=0'daki ilk olay; kalan 99 olay bekleme sırasında ateşlenir
    expect(f.mock.calls.length).toBeGreaterThanOrEqual(1)
    expect(f.mock.calls.length).toBeLessThanOrEqual(5)
  })

  it('iki tur başlangıcı arasında en az TUR_ARASI_MS vardır, olaylar hiç durulmasa da ısıtma tavanla koşar', async () => {
    const baslangiclar: number[] = []
    // Her 3 sn'de bir olay, 10 dk boyunca: sessizlik hiç oluşmaz, tavan devreye girer.
    const zamanlar = Array.from({ length: 200 }, (_, i) => (i + 1) * 3_000)
    const s = sahteZaman(zamanlar, () => void yenidenIsit(f, s.z))
    const z = s.z
    // Isıtma 5 sn sürer (sanal): sürerken gelen olaylar bir sonraki tura kalır.
    const f = vi.fn(async () => { baslangiclar.push(s.saat()); await z.bekle(5_000) })
    await yenidenIsit(f, z)
    expect(baslangiclar.length).toBeGreaterThanOrEqual(2)
    for (let i = 1; i < baslangiclar.length; i++) expect(baslangiclar[i]! - baslangiclar[i - 1]!).toBeGreaterThanOrEqual(TUR_ARASI_MS)
    // 10 dakikada en çok 600000 / 60000 + 1 tur (veri tabanı dakikada 1 tur).
    expect(baslangiclar.length).toBeLessThanOrEqual(11)
  })

  it('ısıtma sürerken gelen olay sonraki tura bırakılır, kaybolmaz', async () => {
    let birak: () => void = () => undefined
    const f = vi.fn(() => new Promise<void>((coz) => { birak = coz }))
    const { z } = sahteZaman([], () => undefined)
    const ilk = yenidenIsit(f, z)
    await new Promise((coz) => setTimeout(coz, 0))
    expect(f).toHaveBeenCalledTimes(1)
    void yenidenIsit(f, z) // tur sürerken gelen olay
    birak()
    await new Promise((coz) => setTimeout(coz, 0))
    expect(f).toHaveBeenCalledTimes(2)
    birak()
    await ilk
  })

  it('tur bitince kilit açılır; ısıtma hatası fırlatmaz ve kilidi bırakmaz', async () => {
    const { z } = sahteZaman([], () => undefined)
    const hatali = vi.fn(async () => { throw new Error('düştü') })
    await expect(yenidenIsit(hatali, z)).resolves.toBeUndefined()
    const f = vi.fn(async () => undefined)
    await yenidenIsit(f, z)
    expect(f).toHaveBeenCalledTimes(1)
  })

  it('webhookSonrasiIsit ilk bekleme olmadan yerel uca iki dil için gider', async () => {
    const bekle = vi.fn(async () => undefined)
    const adresler: string[] = []
    const { z } = sahteZaman([], () => undefined)
    await webhookSonrasiIsit('4000', { getir: async (a) => { adresler.push(a); return { status: 200 } }, bekle }, z)
    expect(adresler).toHaveLength(2)
    expect(adresler.every((a) => a.startsWith('http://127.0.0.1:4000/api/hesapla-sec?'))).toBe(true)
    expect(bekle).not.toHaveBeenCalled()
  })
})
