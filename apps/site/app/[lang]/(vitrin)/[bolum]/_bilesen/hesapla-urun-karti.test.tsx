import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sozluk } from '@/i18n'
import { FAN_FIKSTUR } from '@/lib/hesaplayici/fan-secim.fikstur'
import { satirlariZenginlestir, type FanUrunOkuyucu } from '@/lib/hesaplayici/fan-urun-bilgi'
import { secHesapla, type SecYaniti } from '@/lib/hesaplayici/hesapla-sec'
import { HESAP_VERISI } from '@/lib/hesaplayici/veri'
import { BAS, fanSorgusu } from './hesapla-durum'
import { HesaplaGovdesi, type GovdeProps } from './hesapla-govdesi.fikstur'
import type { OneriYaniti } from './hesapla-oneri'
import { haMetinSuz } from './hesapla-ortak'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))

/**
 * OPS incelemesi (TSR-311 #4103): fan kartlarında fotoğraf, marka ve seri, "Modeli aç" bağlantısı ve bağlantıdaki ihtiyaç (`ihtD`, `ihtP`, HS2-114);
 * kaydı olmayan seri varken "yalnız ... gösterdiği seriler" cümlesi çıkmaz; sınır aşan debide anlamlı uyarı. Sunucu gerekmez: ucun yaptığı zenginleştirme
 * (`satirlariZenginlestir`) örnek okuyucuyla koşar, gövde o yanıtla çizilir.
 */
const SERIT = { 'tx.e_konumN': 'Konum', 'ds.konum-gizli-seviyeler': 'Gizli seviyeler', 'ds.bolumler': 'Bölümler', 'ds.diger-n': 'Diğer ({n})' }
const fotoAdresi = (sku: string): string => 'https://medya.test/' + sku + '.webp'
const okuyucu: FanUrunOkuyucu = async (_dil, skular) =>
  Object.fromEntries(skular.map((sku) => [sku, { marka: 'Vortice', seri: 'Kanal fanları', gorsel: fotoAdresi(sku), href: '/tr/urunler/' + sku }]))

async function ilkOneriKur(zengin: boolean, kayitsiz = 0): Promise<OneriYaniti> {
  const sorgu = fanSorgusu(BAS, 'tr')
  const ham = sorgu ? secHesapla(FAN_FIKSTUR, sorgu) : null
  if (!sorgu || !ham) throw new Error('varsayılan öneri hesaplanamadı')
  const z = zengin ? (await satirlariZenginlestir(ham, 'tr', okuyucu)).yanit : ham
  const yanit: SecYaniti = { ...z, say: { ...z.say, kayitsiz } }
  return { sorgu, yanit }
}

const govde = (ilkOneri: OneriYaniti | null): GovdeProps => ({
  dil: 'TR', mobil: false, anasayfaHref: '/tr', metin: haMetinSuz(sozluk('tr'), 'tr'), serit: SERIT, urunler: {}, veri: HESAP_VERISI, teklifHref: '/tr/teklif-iste', ilkOneri,
})

const cagrilar: string[] = []
beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async (adres: string) => { cagrilar.push(adres); return { ok: false, status: 503, json: async () => ({}) } }))
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q, addEventListener: () => undefined, removeEventListener: () => undefined }))
})
afterEach(() => {
  cleanup()
  cagrilar.length = 0
  vi.unstubAllGlobals()
  window.history.replaceState({}, '', '/')
})

const kartlar = (): HTMLElement[] => Array.from(document.querySelectorAll<HTMLElement>('article.ha-model'))

describe('fan kartı: fotoğraf, marka ve seri, model bağlantısı (HS2-113, HS2-114)', () => {
  it('zenginleşmiş satırda her kartta fotoğraf, "Marka · Seri" ve ihtiyacı taşıyan "Modeli aç" bağlantısı var', async () => {
    const ilk = await ilkOneriKur(true)
    render(<HesaplaGovdesi {...govde(ilk)} />)
    const liste = kartlar()
    expect(liste.length).toBeGreaterThan(0)
    for (const k of liste) {
      expect(k.querySelector('img')?.getAttribute('src')).toMatch(/^https:\/\/medya\.test\/.+\.webp$/)
      expect(k.textContent).toContain('Vortice · Kanal fanları')
      const bag = within(k).getByRole('link', { name: 'Modeli aç' })
      expect(bag.getAttribute('href')).toMatch(/^\/tr\/urunler\/[A-Za-z0-9-]+\?ihtD=325&ihtP=130$/)
    }
    expect(cagrilar).toHaveLength(0)
  })

  it('ilk kart ilk satırın fotoğrafı ve adresidir; sonuç kartındaki seçili model de aynı adresi taşır', async () => {
    const ilk = await ilkOneriKur(true)
    const sku = ilk.yanit.satirlar[0]?.sku ?? ''
    render(<HesaplaGovdesi {...govde(ilk)} />)
    expect(kartlar()[0]?.querySelector('img')?.getAttribute('src')).toBe(fotoAdresi(sku))
    const yan = document.querySelector<HTMLElement>('aside.ha-sonuc')
    expect(yan?.querySelector('img')?.getAttribute('src')).toBe(fotoAdresi(sku))
    expect(within(yan as HTMLElement).getByRole('link', { name: 'Modeli aç' }).getAttribute('href')).toBe('/tr/urunler/' + sku + '?ihtD=325&ihtP=130')
  })

  it('zenginleşmemiş satırda (okuma düşmüş) kart yine çizilir: fotoğraf yerine yer tutucu, bağlantı yok, kırık adres yok', async () => {
    const ilk = await ilkOneriKur(false)
    render(<HesaplaGovdesi {...govde(ilk)} />)
    expect(kartlar().length).toBeGreaterThan(0)
    for (const k of kartlar()) {
      expect(k.querySelector('img')).toBeNull()
      expect(within(k).queryByRole('link', { name: 'Modeli aç' })).toBeNull()
    }
    expect(document.body.textContent).not.toContain('undefined')
  })
})

describe('"Listede yalnız ... gösterdiği seriler" cümlesi', () => {
  const CUMLE = /üretici kataloğunun .* için gösterdiği seriler/

  it('kaydı olmayan model yokken cümle çıkar', async () => {
    render(<HesaplaGovdesi {...govde(await ilkOneriKur(true, 0))} />)
    expect(document.body.textContent).toMatch(CUMLE)
  })

  it('say.kayitsiz > 0 iken cümle çıkmaz, "üretici kaydı yok" notu çıkar', async () => {
    render(<HesaplaGovdesi {...govde(await ilkOneriKur(true, 3))} />)
    expect(document.body.textContent).not.toMatch(CUMLE)
    expect(document.body.textContent).toContain('3 modelin bu mekân için üretici kaydı yok')
  })
})

describe('sınır aşan debi', () => {
  it('uç sınırını (1.000.000 m³/h) aşan debide uç çağrılmaz, "yüklenemedi" yerine anlamlı uyarı çıkar', () => {
    window.history.replaceState({}, '', '/tr/hesapla?alan=100000&yuk=3&deg=6')
    render(<HesaplaGovdesi {...govde(null)} />)
    const uyari = screen.getByRole('alert')
    expect((uyari.textContent ?? '').replace(/\u00A0/g, ' ')).toBe('Bu değerler öneri için çok büyük (debi en çok 1.000.000 m³/h, basınç en çok 1.000.000 Pa). Ölçüleri ve hat debisini kontrol edin.')
    expect(uyari.textContent).toContain('1.000.000')
    expect(uyari.textContent).not.toContain('⟦')
    expect(document.body.textContent).not.toContain('Öneri yüklenemedi')
    expect(cagrilar).toHaveLength(0)
  })

  it('sınır içindeki debide uyarı çıkmaz', async () => {
    render(<HesaplaGovdesi {...govde(await ilkOneriKur(true))} />)
    expect(document.body.textContent).not.toContain('çok büyük')
  })
})

describe('perde ve jet kartı: "marka · seri" satırı (HS2-78, TSR-320 d)', () => {
  const perdeSku = HESAP_VERISI.perde?.model?.[0]?.sku ?? ''
  const urunler = Object.fromEntries([...(HESAP_VERISI.perde?.model ?? []), ...(HESAP_VERISI.jet?.model ?? [])].map((m) => [m.sku, { ad: 'Ad ' + m.sku, href: '/tr/urunler/' + m.sku, marka: 'Vortice', seri: 'Hava perdeleri' }]))

  it('perde kartında marka ve seri yazılır; bilgi yoksa satır boş çizilmez', async () => {
    window.history.replaceState({}, '', '/tr/hesapla/hava-perdesi')
    render(<HesaplaGovdesi {...govde(null)} arac="perde" urunler={urunler} />)
    const kart = kartlar()
    expect(perdeSku).not.toBe('')
    expect(kart.length).toBeGreaterThan(0)
    for (const k of kart) expect(k.textContent).toContain('Vortice · Hava perdeleri')
    cleanup()
    const yalin = Object.fromEntries(Object.entries(urunler).map(([sku, u]) => [sku, { ad: u.ad, href: u.href }]))
    render(<HesaplaGovdesi {...govde(null)} arac="perde" urunler={yalin} />)
    for (const k of kartlar()) expect(k.querySelector('small')?.textContent ?? '').toBe('')
  })

  it('jet fan kartında da marka ve seri yazılır', () => {
    window.history.replaceState({}, '', '/tr/hesapla/jet-fan')
    render(<HesaplaGovdesi {...govde(null)} arac="jet" urunler={urunler} />)
    expect(kartlar().length).toBeGreaterThan(0)
    for (const k of kartlar()) expect(k.textContent).toContain('Vortice · Hava perdeleri')
  })
})
