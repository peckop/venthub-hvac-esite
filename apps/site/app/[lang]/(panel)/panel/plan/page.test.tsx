import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { KURULU_SAYFALAR } from '@/lib/panel/adres'
import { AYAR_SEKMELERI, AYARLAR_GENEL, PANEL_MENUSU } from '@/lib/panel/modul-plan'
import PlanDiziniSayfasi from './page'

/** TSR-285: planlanan sayfaların dizini (prototip PanelIskelet, sayfa kimliği verilmeyen hâl). Kapı sahte; veri yok. */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  redirect: (adres: string) => {
    throw new Error(`NEXT_REDIRECT:${adres}`)
  },
}))

const ac = async (lang = 'tr') => render(await PlanDiziniSayfasi({ params: Promise.resolve({ lang }) }))

beforeEach(() => {
  kapi.mockReset()
  kapi.mockResolvedValue(undefined)
})
afterEach(() => cleanup())

describe('planlanan sayfaların dizini', () => {
  it('kapı geçmezse sayfa çizilmez ve params okunmaz', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    const params = Promise.resolve({ lang: 'tr' })
    const izle = vi.spyOn(params, 'then')
    await expect(PlanDiziniSayfasi({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(izle).not.toHaveBeenCalled()
  })

  it('geçersiz dil 404', async () => {
    await expect(ac('de')).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('TR: başlık, alt yazı ve not sözlükten; modül başına grup, her bağlantı o sayfanın iskeletine gider', async () => {
    const { container } = await ac()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Planlanan sayfalar')
    expect(screen.getByText('Henüz kurulmamış menü sayfaları, modüle göre')).toBeTruthy()
    expect(screen.getByText(/^Bu sayfalar planda; kurulunca menüde gerçek ekranları açılır\./)).toBeTruthy()
    const satis = screen.getByRole('region', { name: 'Satış' })
    expect(within(satis).getByRole('link', { name: 'Fırsatlar' }).getAttribute('href')).toBe('/tr/panel/plan/firsatlar')
    expect(within(satis).getByRole('link', { name: 'Takip' }).getAttribute('href')).toBe('/tr/panel/plan/takip')
    expect(container.querySelector('main')?.id).toBe('icerik')
  })

  it('yalnız iskelete düşen madde listelenir: kurulu sayfa (talepler, urunler) dizinde yoktur; bütün bağlantılar /panel/plan/<kimlik>', async () => {
    const { container } = await ac()
    const hrefler = [...container.querySelectorAll('a')].map((a) => a.getAttribute('href'))
    // Menü sayfaları + menüde satırı olmayan planlanan ayar sayfaları (Satış ayarları sekmeleri, Ayarlar şeridinin ilk grubu).
    const beklenen = [...PANEL_MENUSU.flatMap((m) => m.gruplar.flatMap((g) => g.sayfalar)), ...AYARLAR_GENEL, ...Object.values(AYAR_SEKMELERI).flat()]
      .filter((kimlik) => !Object.hasOwn(KURULU_SAYFALAR, kimlik))
      .map((kimlik) => `/tr/panel/plan/${kimlik}`)
    expect(hrefler.length).toBeGreaterThan(0)
    expect([...hrefler].sort()).toEqual([...beklenen].sort())
    expect(hrefler).not.toContain('/tr/panel/plan/talepler')
    // TSR-285: yeni menü maddeleri dizinde (menü sırasıyla modülünün altında). `ay-ortak` URN-413 B ile KURULDU: gerçek sayfası var, dizinde ve iskelette yoktur.
    for (const kimlik of ['firsatlar', 'c-takip', 'mu-odeme-kosul', 'mu-esles-kural', 'st-ek-maliyet', 'sa-cerceve', 'ay-eposta', 'ay-onay-kural']) {
      expect(hrefler, kimlik).toContain(`/tr/panel/plan/${kimlik}`)
    }
    expect(hrefler).not.toContain('/tr/panel/plan/ay-ortak')
    expect(hrefler).not.toContain('/tr/panel/plan/k-birim')
  })

  it('bütün maddesi kurulu olan ya da boş modül çizilmez; Mağaza yalnız kurulmamış maddeleriyle görünür', async () => {
    const { container } = await ac()
    const bolumler = [...container.querySelectorAll('section[aria-label]')].map((s) => s.getAttribute('aria-label'))
    expect(new Set(bolumler).size).toBe(bolumler.length)
    const magaza = screen.getByRole('region', { name: 'Mağaza' })
    expect(within(magaza).queryByRole('link', { name: 'Yazılar' })).toBeNull()
    expect(within(magaza).getByRole('link', { name: 'Görünüm' }).getAttribute('href')).toBe('/tr/panel/plan/gorunum')
  })

  it('kart sırası prototip MODULLER dizi sırasıdır; kart başlığı kalın, bağlantı satırında sabit satır yüksekliği yok; Ayarlar kartı en sonda', async () => {
    const { container } = await ac()
    const bolumler = [...container.querySelectorAll('section[aria-label]')].map((s) => s.getAttribute('aria-label'))
    const sira = ['Satış', 'Cari', 'Stok', 'Satınalma', 'Servis', 'Üretim', 'Ön muhasebe', 'Mağaza', 'Ürün', 'Ayarlar']
    expect(bolumler).toEqual(sira.filter((a) => bolumler.includes(a)))
    expect(bolumler.at(-1)).toBe('Ayarlar')
    expect(container.querySelector('section[aria-label="Satış"] > b')).not.toBeNull()
    expect(container.querySelector('section[aria-label="Satış"] h2')).toBeNull()
  })

  it('EN: dil öneki en, başlık İngilizce', async () => {
    const { container } = await ac('en')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Planned pages')
    for (const a of container.querySelectorAll('a')) expect(a.getAttribute('href')?.startsWith('/en/panel/plan/')).toBe(true)
    expect(within(screen.getByRole('region', { name: 'Sales' })).getByRole('link', { name: 'Opportunities' }).getAttribute('href')).toBe('/en/panel/plan/firsatlar')
  })

  it('erişilebilirlik: axe 0', async () => {
    const { container } = await ac()
    expect((await axe(container)).violations).toEqual([])
  })
})
