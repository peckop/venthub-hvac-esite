import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { sozluk } from '@/i18n'
import { ONIZLEME_ANAHTARI } from '@/components/panel/teklifler/onizleme-tercihi'
import { OLCUM_SIMDI, olcumOkumasi } from '@/lib/panel/teklifler/olcum-ornek'
import type { TeklifOkuma } from '@/lib/panel/teklifler/okuma'
import { teklifSorgusu } from '@/lib/panel/teklifler/sorgu'

import { TekliflerGovdesi } from './govde'

/**
 * Teklifler listesinin kalıp YUVALARI (STS-141, TSR-304c): başlık özeti, araç satırı sağı (Grupla · Önizleme), sağ önizleme paneli, ek görünüm sol paneli.
 * Gerçek kalıp ve gerçek örnek veriyle (12 kayıt) çizilir; ağ yok, yazan işlem yok. Liste genişliği `clientWidth` taklidiyle verilir (jsdom ölçüm yapmaz).
 */
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }))

const T = sozluk('tr')
/** Hızlı bakış ÇEKMECESİNİN gövde notu (`tkl.acik-degil-not`); önizleme panelinde bulunmaz, bu yüzden çekmecenin açık olup olmadığının işaretidir. */
const ACIK_DEGIL_NOT = /Yazan işlemler bu ekranda/

function listeGenisligi(px: number): void {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => px })
}
function pencereGenisligi(px: number): void {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: px })
}
const yenidenOlc = (): void => {
  act(() => {
    window.dispatchEvent(new Event('resize'))
  })
}

beforeEach(() => {
  pencereGenisligi(1366)
  document.documentElement.dataset.gorsel = '2'
})
afterEach(() => {
  cleanup()
  Reflect.deleteProperty(HTMLElement.prototype, 'clientWidth')
  pencereGenisligi(1024)
  delete document.documentElement.dataset.gorsel
  localStorage.clear()
  window.history.replaceState(null, '', window.location.pathname)
})

async function coz(dugum: ReactNode): Promise<ReactNode> {
  if (!isValidElement(dugum)) return dugum
  const el = dugum as ReactElement<{ children?: ReactNode }>
  if (typeof el.type === 'function' && el.type.constructor.name === 'AsyncFunction') return coz(await (el.type as (p: unknown) => Promise<ReactNode>)(el.props))
  const cocuklar = await Promise.all(Children.toArray(el.props.children).map(coz))
  return cloneElement(el, undefined, ...cocuklar)
}

const ac = async (okuma: TeklifOkuma, adres: Record<string, string> | undefined = undefined) =>
  render(await coz(TekliflerGovdesi({ okuma: Promise.resolve(okuma), lang: 'tr', sorgu: teklifSorgusu(adres), simdi: OLCUM_SIMDI })))

const ustSatir = (): HTMLElement => {
  const e = document.querySelector<HTMLElement>('[data-liste-ust-satir]')
  if (e === null) throw new Error('araç satırı yok')
  return e
}
const aracDugmesi = (ad: 'grup' | 'onizleme'): HTMLButtonElement => {
  const d = ustSatir().querySelector<HTMLButtonElement>(`[data-arac="${ad}"]`)
  if (d === null) throw new Error(`araç satırında ${ad} düğmesi yok`)
  return d
}
const sekme = (ad: string): HTMLElement => within(ustSatir()).getByRole('tab', { name: ad })
const paneller = (): NodeListOf<Element> => document.querySelectorAll('aside.vh-onz')
const ozetSatiri = (ad: string): HTMLElement => {
  const o = [...document.querySelectorAll<HTMLElement>('[data-baslik-ozet] .vh-pano-o')].find((x) => (x.textContent ?? '').startsWith(`${ad}:`))
  if (o === undefined) throw new Error(`başlık özetinde "${ad}" yok`)
  return o
}
const satirTikla = (no: string): void => {
  const tr = [...document.querySelectorAll('tbody tr')].find((s) => (s.textContent ?? '').includes(no))
  if (tr === undefined) throw new Error(`${no} satırı yok`)
  fireEvent.click(tr)
}
const grupSatiri = (): number => document.querySelectorAll('tbody tr.vh-tablo-grup').length

describe('yuva 1 ozetBaslik: sayfa başlığındaki özet', () => {
  it('başlık satırında açık · kazanma · süresi dolacak · cevapsız, elle hesaplanmış değerlerle (8 açık, kazanma %50, dolacak 1, cevapsız 0)', async () => {
    await ac(olcumOkumasi(false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    const satir = document.querySelector<HTMLElement>('[data-liste-baslik]')
    const ozet = satir?.querySelector<HTMLElement>('[data-baslik-ozet]')
    expect(ozet).toBeTruthy()
    const oge = [...(ozet?.querySelectorAll('.vh-pano-o') ?? [])].map((x) => (x.textContent ?? '').replace(/\u00a0/g, ' '))
    expect(oge.map((x) => x.split(':')[0])).toEqual([T['tk.hz-acik'], T['so.s-kazanma'], T['tk.hz-dolacak'], T['tk.hz-cevapsiz']])
    // Elle (12 örnek teklif, govde.test.tsx ile aynı hesap): açık 8, KDV dahil ₺588.000,00 (gönderilmiş ama geçerliliği geçmiş i = 3 türetilmiş "Süresi doldu", STS-156); kazanma 2 / (2 + 2) = %50; süresi dolacak 1.
    expect(oge[0]).toContain('8 · ₺588.000,00')
    expect(oge[1]).toContain('%50')
    expect(oge[2]).toContain('1')
    expect(oge[3]).toContain('0')
    // Özet eylem düğmesinden ÖNCE gelir (prototip: baslik-ek, eylemlerin solunda).
    const eylem = satir?.querySelector('[data-baslik-eylem]')
    expect(eylem).toBeTruthy()
    expect((ozet?.compareDocumentPosition(eylem as Element) ?? 0) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('özet öğesi hızlı görünümü açar ve kapatır: Süresi dolacak → süzgece uyan 1 ve basılı; yeniden basınca 12', async () => {
    await ac(olcumOkumasi(false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    fireEvent.click(ozetSatiri(T['tk.hz-dolacak'] ?? ''))
    expect(screen.getByText('12 teklif · 8 açık · süzgece uyan 1')).toBeTruthy()
    expect(ozetSatiri(T['tk.hz-dolacak'] ?? '').getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(ozetSatiri(T['tk.hz-dolacak'] ?? ''))
    expect(screen.getByText('12 teklif · 8 açık · süzgece uyan 12')).toBeTruthy()
    expect(ozetSatiri(T['tk.hz-dolacak'] ?? '').getAttribute('aria-pressed')).toBe('false')
  })

  it('özet Pano içinde ikinci kez çizilmez (tek özet, başlıkta); Pano görünümünde de başlıkta kalır', async () => {
    await ac(olcumOkumasi(false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    fireEvent.click(sekme(T['tk.gor-pano'] ?? ''))
    expect(await screen.findByText('%50')).toBeTruthy()
    expect(document.querySelectorAll('[data-pano-ozet]').length).toBe(1)
    expect(document.querySelector('[data-baslik-ozet] [data-pano-ozet]')).toBeTruthy()
  })

  it('hata yolları: okunamadı ve yetkisiz iken başlıkta özet yok; boş listede kazanma "—", açık 0', async () => {
    await ac({ durum: 'olculemedi' })
    await screen.findByRole('alert')
    expect(document.querySelector('[data-teklif-baslik-ozeti]')).toBeNull()
    cleanup()
    await ac({ durum: 'yetkisiz' })
    await screen.findByRole('alert')
    expect(document.querySelector('[data-teklif-baslik-ozeti]')).toBeNull()
    cleanup()
    await ac(olcumOkumasi(true))
    await screen.findByRole('heading', { name: 'Teklifler' })
    expect(ozetSatiri(T['so.s-kazanma'] ?? '').textContent).toContain('—')
    expect(ozetSatiri(T['tk.hz-acik'] ?? '').textContent).toContain('0')
  })

  it('telefonda başlık özeti çizilmez (kalıp: masaüstü yuvası)', async () => {
    pencereGenisligi(375)
    await ac(olcumOkumasi(false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    expect(document.querySelector('[data-baslik-ozet]')).toBeNull()
  })
})

describe('yuva 2 aracSag: Grupla · Önizleme', () => {
  it('tablo görünümünde araç satırında görünüm anahtarından hemen sonra, Sütunlar düğmesinden önce (TSR-307 K2); Grupla basılı (varsayılan açık), Önizleme dar listede basılı değil', async () => {
    await ac(olcumOkumasi(false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    const grup = aracDugmesi('grup')
    const sutun = ustSatir().querySelector('[data-lt-sutun]') as HTMLElement
    const gorunum = ustSatir().querySelector('[role="tablist"]') as HTMLElement
    expect(gorunum.compareDocumentPosition(grup) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(grup.compareDocumentPosition(sutun) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(grup.textContent).toBe(T['tk.tt-grup'])
    expect(grup.getAttribute('aria-pressed')).toBe('true')
    expect(aracDugmesi('onizleme').textContent).toBe(T['tk.tt-onizleme'])
    expect(aracDugmesi('onizleme').getAttribute('aria-pressed')).toBe('false')
  })

  it('araç satırı sağ grubu (TSR-304d düzeltmesi): Görünümü kaydet açıkken yalnız o sağa yaslanır, Sütunlar ona bitişik kalır (ikisi birden auto değil)', async () => {
    await ac(olcumOkumasi(false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    const kaydet = within(ustSatir()).getByRole('button', { name: T['lt.gorunum-kaydet'] ?? '' })
    const sutun = ustSatir().querySelector('[data-lt-sutun]') as HTMLElement
    expect(kaydet.style.marginLeft).toBe('auto')
    expect(sutun.style.marginLeft).toBe('')
    expect(kaydet.compareDocumentPosition(sutun) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(aracDugmesi('grup').compareDocumentPosition(kaydet) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('Grupla: kapatınca gruplama kalkar ve adresten lk-g silinir; açınca duruma göre gruplanır (lk-g=durum)', async () => {
    await ac(olcumOkumasi(false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    expect(grupSatiri()).toBeGreaterThan(1)
    fireEvent.click(aracDugmesi('grup'))
    expect(aracDugmesi('grup').getAttribute('aria-pressed')).toBe('false')
    expect(grupSatiri()).toBe(0)
    expect(window.location.search).not.toContain('lk-g')
    fireEvent.click(aracDugmesi('grup'))
    expect(aracDugmesi('grup').getAttribute('aria-pressed')).toBe('true')
    expect(grupSatiri()).toBeGreaterThan(1)
    expect(window.location.search).toContain('lk-g=durum')
  })

  it('Grupla başka süzgeçleri bozmaz: tarih hapı seçiliyken gruplamayı kapatıp açmak ?tarih= değerini korur', async () => {
    await ac(olcumOkumasi(false))
    const ray = await screen.findByRole('complementary')
    fireEvent.click(within(ray).getByRole('button', { name: T['tk.tt-t7'] ?? '' }))
    fireEvent.click(aracDugmesi('grup'))
    fireEvent.click(aracDugmesi('grup'))
    expect(window.location.search).toContain('tarih=7')
    expect(screen.getByText(/^12 teklif · 8 açık · süzgece uyan \d+$/)).toBeTruthy()
  })

  it('Önizleme düğmesi tercihi yerel depoya yazar ("1" / "0"; kişisel veri yok) ve basılı hâli buna uyar', async () => {
    await ac(olcumOkumasi(false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    fireEvent.click(aracDugmesi('onizleme'))
    expect(localStorage.getItem(ONIZLEME_ANAHTARI)).toBe('1')
    expect(aracDugmesi('onizleme').getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(aracDugmesi('onizleme'))
    expect(localStorage.getItem(ONIZLEME_ANAHTARI)).toBe('0')
    expect(aracDugmesi('onizleme').getAttribute('aria-pressed')).toBe('false')
  })

  it('Tablo\'da Grupla + Önizleme, Kart\'ta yalnız Önizleme, Pano\'da hiçbiri (prototip); Tablo\'ya dönünce Grupla geri gelir', async () => {
    await ac(olcumOkumasi(false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    const kok = (): HTMLElement => ustSatir().querySelector('[data-teklif-arac-sag]') as HTMLElement
    const grup = (): Element | null => ustSatir().querySelector('[data-arac="grup"]')
    expect(kok().hidden).toBe(false)
    expect(grup()).not.toBeNull()
    fireEvent.click(sekme(T['tk.gor-pano'] ?? ''))
    await waitFor(() => expect(kok().hidden).toBe(true))
    fireEvent.click(sekme(T['ds.tablo'] ?? ''))
    await waitFor(() => expect(kok().hidden).toBe(false))
    fireEvent.click(sekme(T['t.kart'] ?? ''))
    await waitFor(() => expect(grup()).toBeNull())
    expect(kok().hidden).toBe(false)
    expect(ustSatir().querySelector('[data-arac="onizleme"]')).not.toBeNull()
    fireEvent.click(sekme(T['ds.tablo'] ?? ''))
    await waitFor(() => expect(grup()).not.toBeNull())
    expect(kok().hidden).toBe(false)
  })

  it('telefonda araç satırı sağı çizilmez', async () => {
    pencereGenisligi(375)
    await ac(olcumOkumasi(false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    expect(document.querySelector('[data-teklif-arac-sag]')).toBeNull()
  })
})

describe('yuva 3 sagPanel: sağ önizleme paneli', () => {
  it('liste iç genişliği 1008 altında panel çizilmez (tercih açık olsa da); satıra basınca çekmece açılır', async () => {
    listeGenisligi(1007)
    localStorage.setItem(ONIZLEME_ANAHTARI, '1')
    await ac(olcumOkumasi(false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    expect(paneller().length).toBe(0)
    expect(aracDugmesi('onizleme').getAttribute('aria-pressed')).toBe('true')
    satirTikla('TK20260007')
    expect(await screen.findByText(ACIK_DEGIL_NOT)).toBeTruthy()
  })

  it('1008 ve tercih açık: panel tablonun sağında, boş hâlde "Önizlemek için bir satıra basın."; kapatınca kalkar', async () => {
    listeGenisligi(1008)
    localStorage.setItem(ONIZLEME_ANAHTARI, '1')
    await ac(olcumOkumasi(false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    yenidenOlc()
    expect(paneller().length).toBe(1)
    expect(paneller()[0]?.textContent).toContain(T['tk.tt-onz-bos'])
    const alan = document.querySelector('.vh-tablo-alan') as HTMLElement
    expect(alan.hasAttribute('data-sag')).toBe(true)
    expect((alan.querySelector('table') as HTMLElement).compareDocumentPosition(paneller()[0] as Element) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    fireEvent.click(aracDugmesi('onizleme'))
    expect(paneller().length).toBe(0)
    expect(localStorage.getItem(ONIZLEME_ANAHTARI)).toBe('0')
  })

  it('kayıtlı tercih yokken varsayılan genişliğe bağlıdır: 1296 ve üstünde açık, altında kapalı', async () => {
    listeGenisligi(1296)
    await ac(olcumOkumasi(false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    yenidenOlc()
    expect(paneller().length).toBe(1)
    expect(aracDugmesi('onizleme').getAttribute('aria-pressed')).toBe('true')
    cleanup()
    listeGenisligi(1295)
    await ac(olcumOkumasi(false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    yenidenOlc()
    expect(paneller().length).toBe(0)
    expect(aracDugmesi('onizleme').getAttribute('aria-pressed')).toBe('false')
  })

  it('satıra basınca panel o teklifi gösterir (numara, durum, net tutar elle: 56.000 ₺), hızlı bakış çekmecesi AÇILMAZ; başka satır paneli değiştirir', async () => {
    listeGenisligi(1400)
    await ac(olcumOkumasi(false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    yenidenOlc()
    satirTikla('TK20260007')
    // Satır tıkı çift tıktan ayrılmak için kısa gecikmeyle gelir (DataTable).
    await waitFor(() => expect(paneller()[0]?.getAttribute('aria-label')).toBe('TK20260007'))
    const panel = paneller()[0] as HTMLElement
    const metin = (panel.textContent ?? '').replace(/\u00a0/g, ' ')
    // Veride TK20260007 "Siparişe döndü" durumundadır (rozet adı panelin başlık satırında); net = (2+6)*1000*7 = 56.000.
    expect(metin).toContain(T['bl.d-siparise_dondu'])
    expect(metin).toContain(T['tk.tt-net'])
    expect(metin).toContain('₺56.000,00')
    expect(metin).toContain(T['pu.henuz-acik-degil'])
    // Çekmece kapalı: çekmecenin gövde notu hiçbir yerde yok ve diyalog açılmadı.
    expect(document.body.textContent).not.toMatch(ACIK_DEGIL_NOT)
    expect(screen.queryByRole('dialog')).toBeNull()
    satirTikla('TK20260004')
    await waitFor(() => expect(paneller()[0]?.getAttribute('aria-label')).toBe('TK20260004'))
    expect(paneller().length).toBe(1)
  })

  it('numara menüsü şablon sırasıyla açılır ("Aç" maddesi yok, yazan maddeler "Henüz açık değil" ile kapalı) ve paneli ya da çekmeceyi açmaz', async () => {
    listeGenisligi(1400)
    await ac(olcumOkumasi(false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    yenidenOlc()
    const no = [...document.querySelectorAll('tbody button')].find((b) => (b.textContent ?? '').includes('TK20260005'))
    if (no === undefined) throw new Error('numara düğmesi yok')
    fireEvent.click(no)
    const maddeler = within(await screen.findByRole('menu')).getAllByRole('menuitem')
    expect(maddeler.length).toBeGreaterThan(0)
    expect(maddeler.some((m) => (m.textContent ?? '').trim() === 'Aç')).toBe(false)
    // Yazan maddeler kapalı; yalnız panoya kopyalama maddeleri (Numarayı / Bağlantıyı kopyala) açıktır ve paneli ya da çekmeceyi açmaz.
    const acik = maddeler.filter((m) => !((m as HTMLButtonElement).disabled || m.getAttribute('aria-disabled') === 'true')).map((m) => (m.textContent ?? '').trim())
    expect(acik).toEqual([T['nm.no-kopyala'], T['nm.bag-kopyala']])
    expect(paneller()[0]?.getAttribute('aria-label')).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('seçili teklif süzgeçle listeden düşerse panel boş hâle döner (eski kaydı göstermez)', async () => {
    listeGenisligi(1400)
    await ac(olcumOkumasi(false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    yenidenOlc()
    satirTikla('TK20260007')
    await waitFor(() => expect(paneller()[0]?.getAttribute('aria-label')).toBe('TK20260007'))
    fireEvent.click(ozetSatiri(T['tk.hz-dolacak'] ?? ''))
    expect(paneller()[0]?.textContent).toContain(T['tk.tt-onz-bos'])
    expect((paneller()[0] as HTMLElement).getAttribute('aria-label')).toBeNull()
  })

  it('boş listede panel çökmeden boş hâlde durur; yetkisiz ve okunamadıda liste ve panel hiç yok', async () => {
    listeGenisligi(1400)
    await ac(olcumOkumasi(true))
    await screen.findByRole('heading', { name: 'Teklifler' })
    yenidenOlc()
    expect(paneller().length).toBeLessThanOrEqual(1)
    cleanup()
    await ac({ durum: 'yetkisiz' })
    await screen.findByRole('alert')
    expect(paneller().length).toBe(0)
    cleanup()
    await ac({ durum: 'olculemedi' })
    await screen.findByRole('alert')
    expect(paneller().length).toBe(0)
  })

  it('Kart görünümünde de panel çizilir (prototip: Kart\'ta Önizleme paneli açık), Grupla yok; karta basınca panel o teklifi gösterir, çekmece açılmaz; Pano\'da panel yok', async () => {
    listeGenisligi(1400)
    await ac(olcumOkumasi(false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    yenidenOlc()
    expect(paneller().length).toBe(1)
    fireEvent.click(sekme(T['t.kart'] ?? ''))
    // Görünüm değişimi araç satırındaki seçiciden okunur (MutationObserver, eşzamansız): Kart kipine geçişi Grupla'nın kalkmasından anla.
    await waitFor(() => expect(ustSatir().querySelector('[data-arac="grup"]')).toBeNull())
    expect(paneller().length).toBe(1)
    const kart = document.querySelectorAll('[role="listitem"]')[0] as HTMLElement
    fireEvent.click(kart)
    await waitFor(() => expect(paneller()[0]?.getAttribute('aria-label')).not.toBeNull())
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(sekme(T['tk.gor-pano'] ?? ''))
    await waitFor(() => expect(paneller().length).toBe(0))
    // Tablo'ya dönünce panel geri gelir (tercih korunur).
    fireEvent.click(sekme(T['ds.tablo'] ?? ''))
    await waitFor(() => expect(paneller().length).toBe(1))
  })

  it('telefonda panel çizilmez', async () => {
    pencereGenisligi(375)
    listeGenisligi(1400)
    await ac(olcumOkumasi(false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    yenidenOlc()
    expect(paneller().length).toBe(0)
  })
})

describe('yuva 7 ekGorunumSolPanel: Pano sol süzgeç sütunu', () => {
  const panoRayi = (): HTMLElement => {
    const yan = document.querySelector('.vh-liste-yan')
    const ray = yan?.querySelector(':scope > [data-yan-ray]')
    if (!(ray instanceof HTMLElement)) throw new Error('Pano sol rayı yok')
    return ray
  }
  const raydaDugme = (ray: HTMLElement, ad: string): HTMLButtonElement => {
    const d = [...ray.querySelectorAll<HTMLButtonElement>('button.vh-rail-oge')].find((b) => b.querySelector('.vh-rail-ad')?.textContent === ad)
    if (d === undefined) throw new Error(`rayda "${ad}" yok`)
    return d
  }

  it('Pano seçilince sol sütunda Görünümler · Durumlar · Tarih blokları çizilir (tablodakiyle aynı başlıklar), pano gövdesi sağ sütundadır', async () => {
    await ac(olcumOkumasi(false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    fireEvent.click(sekme(T['tk.gor-pano'] ?? ''))
    const ray = panoRayi()
    expect([...ray.querySelectorAll('h3.vh-rail-baslik')].map((h) => h.textContent)).toEqual([T['tk.tt-gorunumler'], T['tk.tt-durumlar'], T['tk.tt-kar-aralik'], T['pj.t-sorumlu'], T['tk.tt-tarih']])
    expect(raydaDugme(ray, T['tk.hz-tumu'] ?? '').querySelector('.vh-rail-n')?.textContent).toBe('12')
    expect(raydaDugme(ray, T['pj.tum-durumlar'] ?? '').querySelector('.vh-rail-n')?.textContent).toBe('12')
    expect(raydaDugme(ray, T['bl.d-gonderildi'] ?? '').querySelector('.vh-rail-n')?.textContent).toBe('3')
    expect(document.querySelector('.vh-liste-yan > .vh-liste-yan-ic')).toBeTruthy()
  })

  it('Pano rayında durum seçmek tablodaki durum süzgecini de değiştirir (tek süzgeç): Gönderildi → başlıkta açık 3, tabloda tek grup; gruplama korunur', async () => {
    await ac(olcumOkumasi(false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    fireEvent.click(sekme(T['tk.gor-pano'] ?? ''))
    fireEvent.click(raydaDugme(panoRayi(), T['bl.d-gonderildi'] ?? ''))
    expect(raydaDugme(panoRayi(), T['bl.d-gonderildi'] ?? '').getAttribute('aria-pressed')).toBe('true')
    expect(window.location.search).toContain('lk-s-durum=gonderildi')
    // Elle: gönderildi 3 teklif (i = 4, 10, 11), KDV dahil 381.600 ₺ (govde.test.tsx grup toplamı: "Gönderildi ₺381.600").
    expect(ozetSatiri(T['tk.hz-acik'] ?? '').textContent?.replace(/\u00a0/g, ' ')).toContain('3 · ₺381.600,00')
    fireEvent.click(sekme(T['ds.tablo'] ?? ''))
    expect(grupSatiri()).toBe(1)
    // Aynı öğeye yeniden basmak süzgeci kaldırır.
    fireEvent.click(sekme(T['tk.gor-pano'] ?? ''))
    fireEvent.click(raydaDugme(panoRayi(), T['bl.d-gonderildi'] ?? ''))
    expect(window.location.search).not.toContain('lk-s-durum')
    fireEvent.click(sekme(T['ds.tablo'] ?? ''))
    expect(grupSatiri()).toBeGreaterThan(1)
  })

  it('Pano rayındaki hızlı görünüm ve tarih hapı da çalışır (Süresi dolacak → 4; 7 gün → adrese ?tarih=7)', async () => {
    await ac(olcumOkumasi(false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    fireEvent.click(sekme(T['tk.gor-pano'] ?? ''))
    fireEvent.click(raydaDugme(panoRayi(), T['tk.hz-dolacak'] ?? ''))
    expect(ozetSatiri(T['tk.hz-dolacak'] ?? '').getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(within(panoRayi()).getByRole('button', { name: T['tk.tt-t7'] ?? '' }))
    expect(window.location.search).toContain('tarih=7')
  })

  it('tabloda durum süzgeci seçiliyken Pano o süzgeci gösterir ve uygular (Pano rayında seçili)', async () => {
    await ac(olcumOkumasi(false), { 'lk-s-durum': 'gonderildi' })
    await screen.findByRole('heading', { name: 'Teklifler' })
    fireEvent.click(sekme(T['tk.gor-pano'] ?? ''))
    expect(raydaDugme(panoRayi(), T['bl.d-gonderildi'] ?? '').getAttribute('aria-pressed')).toBe('true')
    expect(ozetSatiri(T['tk.hz-acik'] ?? '').textContent?.replace(/\u00a0/g, ' ')).toContain('3 · ₺381.600,00')
  })

  it('boş listede Pano sol sütunu çökmez', async () => {
    await ac(olcumOkumasi(true))
    await screen.findByRole('heading', { name: 'Teklifler' })
    expect(() => fireEvent.click(sekme(T['tk.gor-pano'] ?? ''))).not.toThrow()
  })
})
