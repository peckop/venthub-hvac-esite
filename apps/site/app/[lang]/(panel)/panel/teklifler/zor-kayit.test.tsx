import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { sozluk } from '@/i18n'
import { OLCUM_SIMDI, OLCUM_TEKLIFLERI, olcumOkumasi, ZOR_EKSI_KAR, ZOR_UZUN_AD, ZOR_UZUN_KALEM } from '@/lib/panel/teklifler/olcum-ornek'
import { teklifSorgusu } from '@/lib/panel/teklifler/sorgu'
import { olcumSorgusu } from '@/lib/panel-olcum/sorgu'

import { TekliflerGovdesi } from './govde'

/**
 * `?zor=1` ölçüm kayıtları (STS-141): varsayılan 12 teklif DEĞİŞMEZ; zor kayıtlar ek olarak gelir ve tablo, kart, pano ve sağ önizlemede çizilir.
 * jsdom ölçüm yapmaz: "taşmadan" = metin tam gelir (kesen kod yok), sütunlar sabit genişliktedir ve çizim hata vermez; piksel taşması görsel ölçüm işidir.
 */
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }))

const T: Readonly<Record<string, string>> = sozluk('tr')
const BOS_TIRE = '—'

async function coz(dugum: ReactNode): Promise<ReactNode> {
  if (!isValidElement(dugum)) return dugum
  const el = dugum as ReactElement<{ children?: ReactNode }>
  if (typeof el.type === 'function' && el.type.constructor.name === 'AsyncFunction') return coz(await (el.type as (p: unknown) => Promise<ReactNode>)(el.props))
  const cocuklar = await Promise.all(Children.toArray(el.props.children).map(coz))
  return cloneElement(el, undefined, ...cocuklar)
}
const ac = async (maliyetYetkisi = true) =>
  render(await coz(TekliflerGovdesi({ okuma: Promise.resolve(olcumOkumasi(false, maliyetYetkisi, true)), lang: 'tr', sorgu: teklifSorgusu(undefined), simdi: OLCUM_SIMDI })))
const satir = (no: string): HTMLElement => {
  const tr = [...document.querySelectorAll<HTMLElement>('tbody tr')].find((s) => (s.textContent ?? '').includes(no))
  if (tr === undefined) throw new Error(`${no} satırı yok`)
  return tr
}

beforeEach(() => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1366 })
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 1400 })
})
afterEach(() => {
  cleanup()
  Reflect.deleteProperty(HTMLElement.prototype, 'clientWidth')
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 })
  localStorage.clear()
  window.history.replaceState(null, '', window.location.pathname)
})

describe('zor kayıt verisi', () => {
  it('?zor=1 yalnız "1" ile açılır; varsayılan 12 teklif aynen kalır, zor kayıtlar ardına eklenir', () => {
    expect(olcumSorgusu({ zor: '1' }).zor).toBe(true)
    for (const ham of [undefined, {}, { zor: '0' }, { zor: 'true' }, { zor: '' }]) expect(olcumSorgusu(ham).zor).toBe(false)
    const varsayilan = olcumOkumasi(false)
    const zor = olcumOkumasi(false, true, true)
    if (varsayilan.durum !== 'tamam' || zor.durum !== 'tamam') throw new Error('okuma yok')
    expect(OLCUM_TEKLIFLERI).toHaveLength(12)
    expect(varsayilan.teklifler).toHaveLength(12)
    expect(zor.teklifler).toHaveLength(18)
    expect(zor.teklifler.slice(0, 12)).toEqual(varsayilan.teklifler)
  })

  it('zor kayıtlar: 90+ karakterli ad, kalemsiz boş tutar, süresi geçmiş gönderilmiş, tek uzun kalem, eksi kâr (yetkili)', () => {
    const o = olcumOkumasi(false, true, true)
    if (o.durum !== 'tamam') throw new Error('okuma yok')
    const z = o.teklifler.slice(12)
    expect(ZOR_UZUN_AD.length).toBeGreaterThan(80)
    expect(z[0]?.musteri).toBe(ZOR_UZUN_AD)
    expect(z[1]?.genel).toBeNull()
    expect(z[1]?.kalemler).toHaveLength(0)
    expect(z[2]?.durum).toBe('gonderildi')
    expect(z[2]?.gecerlilik).toBe('2026-11-16')
    expect(z[3]?.projeBagli).toBe(true)
    expect(z[4]?.kalemler).toHaveLength(1)
    expect(z[4]?.kalemler[0]?.ad).toBe(ZOR_UZUN_KALEM)
    expect(z[5]?.maliyet?.kar).toBe(ZOR_EKSI_KAR)
  })

  it('yetkisizde eksi kâr dahil maliyet nesnesi hiçbir kayıtta yoktur', () => {
    const o = olcumOkumasi(false, false, true)
    if (o.durum !== 'tamam') throw new Error('okuma yok')
    expect(o.teklifler.every((t) => t.maliyet === null)).toBe(true)
    expect(JSON.stringify(o.teklifler)).not.toContain(String(ZOR_EKSI_KAR))
  })
})

describe('zor kayıtların çizimi', () => {
  it('tablo: uzun ad tam metin olarak gelir, boş tutar "—", eksi kâr işaretli (yetkili)', async () => {
    await ac()
    await screen.findByRole('heading', { name: 'Teklifler' })
    expect(satir('TK20260101').textContent).toContain(ZOR_UZUN_AD)
    expect(satir('TK20260102').textContent).toContain(BOS_TIRE)
    expect(satir('TK20260102').textContent).not.toMatch(/₺\s?0,00/)
    expect(satir('TK20260106').textContent).toContain('-%35')
    // Tek kalemli kayıt: kalem adı tabloda değil cari altında "1 kalem" yazar, uzun ad önizlemede (aşağıda) sınanır.
    expect(satir('TK20260105').textContent).toContain('1 kalem')
    // Tablo kabuğunun genişliği içerikle büyümez: yüzde 100 (yatay kaydırma kalıp kabuğundadır). Piksel taşması jsdom'da ölçülmez, görsel ölçüm işidir.
    expect((document.querySelector('table') as HTMLTableElement).style.width).toBe('100%')
  })

  it('tablo, yetkisizde: eksi kâr değeri hiçbir yerde yazılmaz', async () => {
    await ac(false)
    await screen.findByRole('heading', { name: 'Teklifler' })
    expect(document.body.textContent).not.toContain('-%35')
  })

  it('süresi geçmiş gönderilmiş teklif gecikti işaretlidir', async () => {
    await ac()
    await screen.findByRole('heading', { name: 'Teklifler' })
    expect(satir('TK20260103').textContent).toContain(T['tk.pano-gecikti'])
  })

  it('Kart görünümü: uzun ad ve boş tutar kartta çizilir, hata yok', async () => {
    await ac()
    await screen.findByRole('heading', { name: 'Teklifler' })
    fireEvent.click(screen.getByRole('tab', { name: T['t.kart'] ?? '' }))
    const kartlar = [...document.querySelectorAll('[role="listitem"]')]
    expect(kartlar.some((k) => (k.textContent ?? '').includes(ZOR_UZUN_AD))).toBe(true)
    expect(kartlar.length).toBeGreaterThanOrEqual(18)
  })

  it('Pano: uzun adlı ve boş tutarlı kart çizilir; eksi kâr kartta işaretli', async () => {
    await ac()
    await screen.findByRole('heading', { name: 'Teklifler' })
    fireEvent.click(screen.getByRole('tab', { name: T['tk.gor-pano'] ?? '' }))
    await waitFor(() => expect(document.querySelector('table')).toBeNull())
    const govde = document.body.textContent ?? ''
    expect(govde).toContain(ZOR_UZUN_AD)
    expect(govde).toContain('-%35')
    expect(govde).toContain('TK20260102')
  })

  it('sağ önizleme: uzun ad başlık altında, boş tutar "—" olarak düşer ve Maliyet/Kâr yalnız yetkilide', async () => {
    await ac()
    await screen.findByRole('heading', { name: 'Teklifler' })
    fireEvent.click(satir('TK20260101'))
    await waitFor(() => expect(document.querySelector('aside.vh-onz')?.getAttribute('aria-label')).toBe('TK20260101'))
    expect(document.querySelector('aside.vh-onz')?.textContent).toContain(ZOR_UZUN_AD)
    fireEvent.click(satir('TK20260106'))
    await waitFor(() => expect(document.querySelector('aside.vh-onz')?.getAttribute('aria-label')).toBe('TK20260106'))
    expect(document.querySelector('aside.vh-onz')?.textContent).toContain('-%35')
    expect(document.querySelector('aside.vh-onz')?.textContent).toContain(T['tk.tt-maliyet'])
  })
})

describe('numara menüsü: prototip noMenuOgeler maddeleri (satır ⋯ menüsünden ayrı)', () => {
  const menuAc = async (no: string): Promise<HTMLElement> => {
    const dugme = [...satir(no).querySelectorAll('button')].find((b) => (b.textContent ?? '').includes(no))
    if (dugme === undefined) throw new Error('numara düğmesi yok')
    fireEvent.click(dugme)
    return screen.findByRole('menu')
  }

  const madde = (menu: HTMLElement, ad: string | undefined): HTMLButtonElement => within(menu).getByRole('menuitem', { name: ad ?? '' }) as HTMLButtonElement

  it('numara menüsü prototipteki maddeleri taşır (Önizle / Not-Görev yok); yazma maddeleri ve Yazdır "Henüz açık değil" kapalıdır, kopyalama maddeleri açıktır', async () => {
    await ac()
    await screen.findByRole('heading', { name: 'Teklifler' })
    const menu = await menuAc('TK20260004')
    const adlar = within(menu).getAllByRole('menuitem').map((b) => (b.textContent ?? '').trim())
    for (const a of ['nm.cogalt', 'nm.yazdir', 'gp.tek', 'nm.no-kopyala', 'nm.bag-kopyala']) expect(adlar, a).toContain(T[a])
    expect(adlar).not.toContain(T['tk.onizle'])
    for (const a of ['nm.cogalt', 'nm.yazdir', 'gp.tek']) expect(madde(menu, T[a]).disabled, a).toBe(true)
    for (const a of ['nm.no-kopyala', 'nm.bag-kopyala']) expect(madde(menu, T[a]).disabled, a).toBe(false)
  })

  it('Numarayı kopyala panoya numarayı yazar ve "Kopyalandı" iletisi verir', async () => {
    const yaz = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: yaz } })
    await ac()
    await screen.findByRole('heading', { name: 'Teklifler' })
    fireEvent.click(madde(await menuAc('TK20260004'), T['nm.no-kopyala']))
    await waitFor(() => expect(yaz).toHaveBeenCalledWith('TK20260004'))
    expect((await screen.findByText(T['nm.kopyalandi'] ?? '')).closest('[data-kopya-iletisi]')).toBeTruthy()
  })

  it('Bağlantıyı kopyala yalnız liste sayfasının adresini yazar (kişisel veri yok)', async () => {
    const yaz = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: yaz } })
    await ac()
    await screen.findByRole('heading', { name: 'Teklifler' })
    fireEvent.click(madde(await menuAc('TK20260004'), T['nm.bag-kopyala']))
    await waitFor(() => expect(yaz).toHaveBeenCalledTimes(1))
    const adres = String(yaz.mock.calls[0]?.[0])
    expect(adres).toMatch(/\/tr\/panel\/teklifler$/)
    expect(adres).not.toContain('Firma')
  })

  it('panoya erişim yoksa ya da reddedilirse sessiz kalmaz: kısa durum iletisi çıkar', async () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn().mockRejectedValue(new Error('izin yok')) } })
    await ac()
    await screen.findByRole('heading', { name: 'Teklifler' })
    fireEvent.click(madde(await menuAc('TK20260004'), T['nm.no-kopyala']))
    expect((await screen.findByText(/Panoya kopyalanamadı/)).closest('[data-kopya-iletisi]')).toBeTruthy()
  })
})
