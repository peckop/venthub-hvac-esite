import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sozluk } from '@/i18n'
import { MEKAN_IZI_ANAHTARI } from '@/lib/katalog/sayfa/mekan-izi'
import { TEKLIF_FORMU_ANAHTARLARI } from '@/lib/teklif/form/anahtarlar'
import { TeklifKabugu } from '@/lib/teklif/teklif-kabugu'
import { TeklifFormu } from './teklif-formu'

/**
 * URN-351 (prototip `TeklifFormu.dc.html` 78): Konut alan sayfasından forma geçince "Hangi yapı ya da sektör için?" altında Konut çipi seçili gelir; iz yoksa
 * ya da bozuksa hiçbiri seçili değil; kullanıcı çipi değiştirirse onun seçimi kalır.
 */
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(''),
}))
vi.setConfig({ testTimeout: 30_000 })

const s: Readonly<Record<string, string>> = sozluk('tr')
const metin: Record<string, string> = {}
for (const anahtar of TEKLIF_FORMU_ANAHTARLARI) metin[anahtar] = s[anahtar] ?? ''

async function ciz() {
  render(
    <TeklifKabugu dil="tr" adresler={{ karsilastir: '/tr/karsilastir', teklifIste: '/tr/teklif-iste' }}>
      <TeklifFormu dil="TR" metin={metin} adresler={{ urunler: '/tr/urunler', secici: '/tr/hesapla', kvkk: '/tr/kvkk' }} yolSimgeleri={{ a: null, b: null }} gonderimAcik={false} />
    </TeklifKabugu>,
  )
  await act(async () => {})
  await act(async () => {})
}

/** Sektör çipleri: `ApplicationTile` düğmeleri; seçili olan `aria-pressed` taşır. */
const secili = (): string[] =>
  [...document.querySelectorAll<HTMLElement>('[data-form-alan="sektor"] [role="group"] button')].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent?.trim() ?? '')

beforeEach(() => {
  window.localStorage.clear()
  window.sessionStorage.clear()
  window.scrollTo = vi.fn()
  window.HTMLElement.prototype.scrollIntoView = vi.fn()
})
afterEach(() => cleanup())

describe('Teklif iste formu: mekân izinden başlangıç (URN-351)', () => {
  it('iz Konut: Konut çipi seçili gelir', async () => {
    window.sessionStorage.setItem(MEKAN_IZI_ANAHTARI, JSON.stringify({ id: 'konut', ad: 'Konut', dil: 'tr' }))
    await ciz()
    expect(secili()).toEqual([s['ds.teklif-konut-2'] ?? ''])
  })

  it('iz yok: hiçbiri seçili değil', async () => {
    await ciz()
    expect(secili()).toEqual([])
  })

  it('iz bozuk ya da sektörle örtüşmeyen mekân: hiçbiri seçili değil', async () => {
    window.sessionStorage.setItem(MEKAN_IZI_ANAHTARI, '{bozuk')
    await ciz()
    expect(secili()).toEqual([])
    cleanup()
    window.sessionStorage.setItem(MEKAN_IZI_ANAHTARI, JSON.stringify({ id: 'banyo-tuvalet', ad: 'Banyo ve tuvalet' }))
    await ciz()
    expect(secili()).toEqual([])
  })

  it('kullanıcı çipi değiştirirse onun seçimi kalır (iz yeniden ezmez)', async () => {
    window.sessionStorage.setItem(MEKAN_IZI_ANAHTARI, JSON.stringify({ id: 'konut', ad: 'Konut' }))
    await ciz()
    const grup = document.querySelector('[data-form-alan="sektor"] [role="group"]')
    const konut = [...(grup?.querySelectorAll('button') ?? [])].find((b) => b.textContent?.trim() === s['ds.teklif-konut-2'])
    const otel = [...(grup?.querySelectorAll('button') ?? [])].find((b) => b.textContent?.trim() === s['ds.teklif-otel'])
    expect(konut).toBeTruthy()
    fireEvent.click(konut as HTMLElement) // seçimi kaldır
    fireEvent.click(otel as HTMLElement)
    await act(async () => {})
    expect(secili()).toEqual([s['ds.teklif-otel'] ?? ''])
  })
})
