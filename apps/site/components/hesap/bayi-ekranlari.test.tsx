import { cleanup, configure, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { Belgelerim, HesapDurumu, HizliSiparis, Kisiler } from './bayi-ekranlari'
import { hesapMetniDilden } from './dilden-metin'

/**
 * Bayi ekranları (TSR-199, HB-14..26): kaynak (cari, ekstre, belge, kişi) yokken UÇSUZ çizilir. Sayılar tire, listeler boş durum metniyle;
 * yazma düğmeleri "Gönderim henüz açık değil" der ve ağ çağrısı yapmaz. Beklenen DAVRANIŞ şartnameden elle yazılmıştır.
 */

vi.setConfig({ testTimeout: 30_000 })
configure({ asyncUtilTimeout: 30_000 })

const metin = hesapMetniDilden('tr')
const T = (anahtar: string): string => metin[anahtar] ?? `⟦${anahtar}⟧`

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function kapaliOldu(dugme: string) {
  const fetchSahte = vi.fn()
  vi.stubGlobal('fetch', fetchSahte)
  expect(screen.queryByRole('status')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: dugme }))
  expect(screen.getByRole('status').textContent).toBe(T('geriarama.kapali'))
  expect(fetchSahte).not.toHaveBeenCalled()
}

describe('HizliSiparis (HB-14..16)', () => {
  it('model kodu ve adet alanı, "Listeye ekle" ve boş "Eski siparişi tekrarla"', () => {
    render(<HizliSiparis metin={metin} />)
    expect(screen.getByRole('textbox', { name: new RegExp(T('hb.hizli-alan')) })).toBeTruthy()
    expect(screen.getByText(T('hb.hizli-ac'))).toBeTruthy()
    const bolum = screen.getByRole('region', { name: T('hb.tekrar') })
    expect(within(bolum).getByRole('heading', { level: 2, name: T('hb.tekrar') })).toBeTruthy()
    expect(within(bolum).getByText(T('hb.tekrar-bos'))).toBeTruthy()
  })

  it('"Listeye ekle": Gönderim henüz açık değil, ağ çağrısı yok', () => {
    render(<HizliSiparis metin={metin} />)
    kapaliOldu(T('hb.hizli-ekle'))
  })

  it('axe', async () => {
    const { container } = render(<main><h1>x</h1><HizliSiparis metin={metin} /></main>)
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('HesapDurumu (HB-17, HB-18)', () => {
  it('bakiye ve vadesi geçen kartları veri yokken tire; kalan limit çizilmez; hareketler boş', () => {
    render(<HesapDurumu metin={metin} />)
    for (const ad of ['hb.bakiye', 'hb.vadesi-gecen']) expect((screen.getByText(T(ad)).parentElement as HTMLElement).textContent).toContain('–')
    expect(screen.queryByText(T('hb.kalan-limit'))).toBeNull()
    expect(screen.getByRole('region', { name: T('hb.hareketler') }).textContent).toContain(T('hb.hareket-bos'))
  })

  it('axe', async () => {
    const { container } = render(<main><h1>x</h1><HesapDurumu metin={metin} /></main>)
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('Belgelerim (HB-19..22)', () => {
  it('fiyat listesi kartı ve üç boş belge grubu, şartnamedeki sırayla', () => {
    render(<Belgelerim metin={metin} />)
    const fiyat = screen.getByRole('region', { name: T('hb.fl') })
    expect(within(fiyat).getByText(T('hb.fl-ac'))).toBeTruthy()
    expect(within(fiyat).getByRole('button', { name: T('hb.fl-pdf') })).toBeTruthy()
    expect(within(fiyat).getByRole('button', { name: T('hb.fl-excel') })).toBeTruthy()
    const gruplar = screen.getAllByRole('region').map((r) => r.getAttribute('aria-label'))
    expect(gruplar).toEqual([T('hb.fl'), T('hb.b-fatura'), T('hb.b-irsaliye'), T('hb.b-proforma')])
    for (const ad of ['hb.b-fatura', 'hb.b-irsaliye', 'hb.b-proforma']) expect(screen.getByRole('region', { name: T(ad) }).textContent).toContain(T('hb.belge-bos'))
  })

  it.each(['hb.fl-pdf', 'hb.fl-excel'])('%s: Gönderim henüz açık değil, indirme ve ağ çağrısı yok', (anahtar) => {
    render(<Belgelerim metin={metin} />)
    kapaliOldu(T(anahtar))
  })

  it('axe', async () => {
    const { container } = render(<main><h1>x</h1><Belgelerim metin={metin} /></main>)
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('Kisiler (HB-24..26)', () => {
  it('prototip: kişi listesi kartı kaynak yokken de çizilir (boş), Kişi ekle bölümünden önce', () => {
    const { container } = render(<Kisiler metin={metin} />)
    const liste = container.querySelector('[data-hesap-kisi-liste]') as HTMLElement
    expect(liste).not.toBeNull()
    expect(liste.textContent).toBe('')
    expect(liste.compareDocumentPosition(screen.getByRole('region', { name: T('hb.kisi-ekle') })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('ad soyad, e-posta, dört rol ve seçili rolün açıklaması (varsayılan Satınalmacı)', () => {
    render(<Kisiler metin={metin} />)
    expect(screen.getByRole('textbox', { name: new RegExp(T('hs.ad')) })).toBeTruthy()
    expect(screen.getByRole('textbox', { name: new RegExp(T('hs.eposta')) })).toBeTruthy()
    const roller = screen.getByRole('radiogroup')
    expect(within(roller).getAllByRole('radio').map((r) => r.textContent)).toEqual([T('hb.rol-yetkili'), T('hb.rol-onaylayici'), T('hb.rol-satinalma'), T('hb.rol-muhasebe')].map((s) => expect.stringContaining(s)))
    expect(screen.getByText(T('hb.rol-ac-satinalma'))).toBeTruthy()
  })

  it('rol değişince açıklama değişir', () => {
    render(<Kisiler metin={metin} />)
    fireEvent.click(within(screen.getByRole('radiogroup')).getAllByRole('radio')[0] as HTMLElement)
    expect(screen.getByText(T('hb.rol-ac-yetkili'))).toBeTruthy()
    expect(screen.queryByText(T('hb.rol-ac-satinalma'))).toBeNull()
  })

  it('"Kişi ekle": Gönderim henüz açık değil, ağ çağrısı yok', () => {
    render(<Kisiler metin={metin} />)
    kapaliOldu(T('hb.kisi-ekle'))
  })

  it('axe', async () => {
    const { container } = render(<main><h1>x</h1><Kisiler metin={metin} /></main>)
    expect((await axe(container)).violations).toEqual([])
  })
})
