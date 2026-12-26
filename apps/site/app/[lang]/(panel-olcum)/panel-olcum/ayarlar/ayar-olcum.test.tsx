import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import PanelOlcumFirma from './firma/page'
import PanelOlcumOdemeKargo from './odeme-kargo/page'
import PanelOlcumSiteBilgileri from './site-bilgileri/page'
import PanelOlcumYasal from './yasal/page'

/**
 * Panel ölçüm yolu ayar ekranları (TSR-288): prototip başlık satırı (ana sayfa kırıntısı, ölçüm yolunun ana sayfasına) ve Firma bilgileri'nde ölçüm yolunun KENDİ sahte
 * kaydet eylemi (alanlar düzenlenebilir, alt yapışık kayıt çubuğu ölçülebilir, hiçbir şey yazılmaz). Kapı kilitleri `rota.test.tsx`'te; burada yalnız kilitler açıkken gövde.
 */
vi.mock('next/headers', () => ({ headers: async () => ({ get: (ad: string) => (ad === 'host' ? 'localhost:3000' : null) }) }))
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  usePathname: () => '/tr/panel-olcum/ayarlar/firma',
  useRouter: () => ({ refresh: () => {}, push: () => {}, replace: () => {} }),
}))

const params = Promise.resolve({ lang: 'tr' })

beforeEach(() => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 })
  vi.stubEnv('NODE_ENV', 'development')
  vi.stubEnv('VENTHUB_OLCUM_PANEL', '1')
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

/** Sunucu (async) bileşenleri ağaçta çözer (veri bileşeni Suspense içindedir). */
async function coz(dugum: ReactNode): Promise<ReactNode> {
  if (!isValidElement(dugum)) return dugum
  const el = dugum as ReactElement<{ children?: ReactNode }>
  if (typeof el.type === 'function' && el.type.constructor.name === 'AsyncFunction') return coz(await (el.type as (p: unknown) => Promise<ReactNode>)(el.props))
  const cocuklar = await Promise.all(Children.toArray(el.props.children).map(coz))
  return cloneElement(el, undefined, ...cocuklar)
}

describe('ölçüm yolu ayar ekranları (TSR-288)', () => {
  it('Firma bilgileri: alanlar devre dışı DEĞİL, değişince alt kayıt çubuğu çıkar, "Değişiklikleri geri al" değeri geri alır ve çubuğu kaldırır', async () => {
    render(await coz(await PanelOlcumFirma({ params })))
    const telefon = (await screen.findByLabelText(/^Telefon/)) as HTMLInputElement
    expect(telefon.matches(':disabled'), 'devre dışı alan odak tutmaz ve çubuğu hiç çıkarmaz (önceki ölçümde görülen hata)').toBe(false)
    const once = telefon.value
    expect(document.querySelector('[data-panel-kayit]')).toBeNull()
    fireEvent.change(telefon, { target: { value: '0212 000 00 00' } })
    const cubuk = document.querySelector('[data-panel-kayit]') as HTMLElement
    expect(within(cubuk).getByRole('status').textContent).toBe('Kaydedilmemiş değişiklik')
    expect(within(cubuk).getByRole('button', { name: 'Kaydet' })).toBeTruthy()
    fireEvent.click(within(cubuk).getByRole('button', { name: 'Değişiklikleri geri al' }))
    expect(document.querySelector('[data-panel-kayit]')).toBeNull()
    expect((screen.getByLabelText(/^Telefon/) as HTMLInputElement).value).toBe(once)
  })

  it('Firma bilgileri: Telefon alanı odak alabilir', async () => {
    render(await coz(await PanelOlcumFirma({ params })))
    const telefon = (await screen.findByLabelText(/^Telefon/)) as HTMLInputElement
    telefon.focus()
    expect(document.activeElement).toBe(telefon)
  })

  it('ayarlar/firma: başlıkla aynı satırda "Ana sayfa /" ölçüm yolunun ana sayfasına gider', async () => {
    render(await coz(await PanelOlcumFirma({ params })))
    const satir = (await screen.findByRole('heading', { level: 1 })).closest('[data-ayar-baslik]') as HTMLElement
    const baglanti = within(satir).getByRole('link')
    expect(baglanti.textContent).toBe('Ana sayfa /')
    expect(baglanti.getAttribute('aria-label')).toBe('Geri: Ana sayfa')
    expect(baglanti.getAttribute('href')).toBe('/tr/panel-olcum')
  })

  it.each([
    ['ayarlar/odeme-kargo', () => PanelOlcumOdemeKargo({ params })],
    ['ayarlar/yasal', () => PanelOlcumYasal({ params })],
    ['ayarlar/site-bilgileri', () => PanelOlcumSiteBilgileri({ params })],
  ])('%s: Mağaza sekmesinde kırıntı ve geri oku yok (prototip: başlık tek başına)', async (_ad, sayfa) => {
    render(await coz(await sayfa()))
    const satir = (await screen.findByRole('heading', { level: 1 })).closest('[data-ayar-baslik]') as HTMLElement
    expect(within(satir).queryByRole('link')).toBeNull()
  })
})
