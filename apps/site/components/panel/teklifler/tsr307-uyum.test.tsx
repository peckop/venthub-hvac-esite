import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { TekliflerGovdesi } from '@/app/[lang]/(panel)/panel/teklifler/govde'
import { DepoKapsamiSaglayici } from '@/components/ds/listing/DepoKapsamiSaglayici'
import { sozluk } from '@/i18n'
import { bugunGunu } from '@/lib/panel/teklifler/gorunum'
import { teklifMetniDilden } from '@/lib/panel/teklifler/metin'
import { OLCUM_SIMDI, olcumOkumasi } from '@/lib/panel/teklifler/olcum-ornek'
import { teklifSorgusu } from '@/lib/panel/teklifler/sorgu'

import { ONIZLEME_ANAHTARI } from './onizleme-tercihi'
import { teklifSutunlari } from './tablo'
import { TeklifListesi } from './teklif-listesi'

/**
 * Teklifler ⇄ liste kalıbı (TSR-307, Tasarım kabul ölçümü K1-K4): Teklifler yüzünün kalıbın yeni seçeneklerini AÇTIĞI sınanır. Seçeneklerin kendisi
 * `components/panel/liste/tsr307-kalip.test.tsx`'te sınanır; burada çağıran taraf (govde, liste, araç sağı, sütunlar) vardır. Düzen ölçümü tarayıcıdadır (müdür ölçer).
 */
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }))

const T = sozluk('tr')
const SOZ: Readonly<Record<string, string>> = T

const listeGenisligi = (px: number): void => {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => px })
}
const pencere = (px: number): void => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: px })
}
const yenidenOlc = (): void => {
  act(() => {
    window.dispatchEvent(new Event('resize'))
  })
}

beforeEach(() => {
  pencere(1366)
  document.documentElement.dataset.gorsel = '2'
})
afterEach(() => {
  cleanup()
  Reflect.deleteProperty(HTMLElement.prototype, 'clientWidth')
  pencere(1024)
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

const govdeAc = async (sarmal: (c: ReactNode) => ReactNode = (c) => c) =>
  render(sarmal(await coz(TekliflerGovdesi({ okuma: Promise.resolve(olcumOkumasi(false)), lang: 'tr', sorgu: teklifSorgusu(undefined), simdi: OLCUM_SIMDI }))))

const okuma = olcumOkumasi(false)
const teklifler = okuma.durum === 'tamam' ? okuma.teklifler : []
const listeAc = () =>
  render(<TeklifListesi teklifler={teklifler} bugun={bugunGunu(OLCUM_SIMDI)} dil="tr" metin={teklifMetniDilden('tr')} kesildi={false} sinir={200} ilk={{ hizli: '', tarih: '', site: false }} maliyetYetkisi />)

const ustSatir = (): HTMLElement => {
  const e = document.querySelector<HTMLElement>('[data-liste-ust-satir]')
  if (e === null) throw new Error('araç satırı yok')
  return e
}
const sekme = (ad: string): HTMLElement => within(ustSatir()).getByRole('tab', { name: ad })
const sonra = (a: Element, b: Element): boolean => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
const aracSag = (): HTMLElement => ustSatir().querySelector('[data-teklif-arac-sag]') as HTMLElement
const grupDugmesi = (): Element | null => ustSatir().querySelector('[data-arac="grup"]')
const onizlemeDugmesi = (): Element | null => ustSatir().querySelector('[data-arac="onizleme"]')
const sutunDugmesi = (): Element | null => ustSatir().querySelector('[data-lt-sutun]')
const paneller = (): NodeListOf<Element> => document.querySelectorAll('aside.vh-onz')

describe('K1 dikey ritim: govde ve liste kökü', () => {
  it('başlık → içerik 8, araç satırı → tablo 8, liste kökü aralığı 8', async () => {
    await govdeAc()
    await screen.findByRole('heading', { name: 'Teklifler' })
    expect((document.querySelector('main#icerik') as HTMLElement).style.gap).toBe('var(--bosluk-8)')
    expect(ustSatir().style.marginBottom).toBe('calc(-1 * var(--bosluk-12))')
    expect((document.querySelector('[data-teklif-listesi]') as HTMLElement).style.gap).toBe('var(--bosluk-8)')
  })
})

describe('EK 1 depo kapsamı düzenden gelir', () => {
  it('önizleme tercihi düzenin sağladığı kapsamla yazılır (govde kapsamı null ile ezmez)', async () => {
    await govdeAc((c) => <DepoKapsamiSaglayici kapsam="k1.u1">{c}</DepoKapsamiSaglayici>)
    await screen.findByRole('heading', { name: 'Teklifler' })
    fireEvent.click(onizlemeDugmesi() as HTMLElement)
    expect(localStorage.getItem(`${ONIZLEME_ANAHTARI}@k1.u1`)).toBe('1')
    expect(localStorage.getItem(ONIZLEME_ANAHTARI)).toBeNull()
  })
})

describe('K2 araç satırı sağ yuvası', () => {
  it('Tablo: Görünüm anahtarından hemen sonra Grupla · Önizleme, sonra Görünümü kaydet, en sonda Sütunlar', () => {
    listeAc()
    const gorunum = ustSatir().querySelector('[role="tablist"]') as Element
    const kaydet = within(ustSatir()).getByRole('button', { name: T['lt.gorunum-kaydet'] ?? '' })
    expect(sonra(gorunum, aracSag())).toBe(true)
    expect(sonra(aracSag(), kaydet)).toBe(true)
    expect(sonra(kaydet, sutunDugmesi() as Element)).toBe(true)
    expect(grupDugmesi()).not.toBeNull()
    expect(onizlemeDugmesi()).not.toBeNull()
  })

  it('Kart: yalnız Önizleme (Grupla ve Sütunlar yok); Pano: araç sağı gizli ve Sütunlar yok', async () => {
    listeAc()
    fireEvent.click(sekme(T['t.kart'] ?? ''))
    await waitFor(() => expect(grupDugmesi()).toBeNull())
    expect(aracSag().hidden).toBe(false)
    expect(onizlemeDugmesi()).not.toBeNull()
    expect(sutunDugmesi()).toBeNull()
    fireEvent.click(sekme(T['tk.gor-pano'] ?? ''))
    await waitFor(() => expect(aracSag().hidden).toBe(true))
    expect(sutunDugmesi()).toBeNull()
    fireEvent.click(sekme(T['ds.tablo'] ?? ''))
    await waitFor(() => expect(grupDugmesi()).not.toBeNull())
    expect(sutunDugmesi()).not.toBeNull()
  })
})

describe('K3 sütunlarda taban yok (prototip teklifler-mantik.js ttSut)', () => {
  const metin = teklifMetniDilden('tr')
  const sutunlar = teklifSutunlari({ M: (a) => metin[a] ?? a, dil: 'tr', bugun: bugunGunu(OLCUM_SIMDI), maliyetYetkisi: true })
  const bul = (id: string) => {
    const s = sutunlar.find((x) => x.id === id)
    if (s === undefined) throw new Error(`sütun yok: ${id}`)
    return s
  }

  it('hiçbir sütunda taban (en az genişlik) yoktur: prototipte no genişlik taşır, cari esnektir, kalan sütunlar içerik genişliğindedir', () => {
    for (const s of sutunlar) expect(s.taban, s.id).toBeUndefined()
    expect(bul('no').genislik).toBe('var(--kolon-mini)')
    expect(bul('cari').esnek).toBe(true)
  })

  it('genişlik YALNIZ No sütunundadır (prototip ttSut): Cari esnek, Durum · Tutar · Kâr · Tarih · Sorumlu genişliksiz; kalıp gen(s) kuralı sağ hizalıya --sutun-orta verdiği için Tutar ve Kâr sağ hizalı kalır', () => {
    for (const id of ['cari', 'durum', 'tutar', 'kar', 'tarih', 'sorumlu']) expect(bul(id).genislik, id).toBeUndefined()
    expect(sutunlar.filter((s) => s.genislik !== undefined && !s.varsayilanGizli).map((s) => s.id)).toEqual(['no'])
    expect([bul('tutar').hiza, bul('kar').hiza]).toEqual(['sag', 'sag'])
  })

  it('gizlenme önceliği prototip ttSut ile aynı: Durum 0,8 · Tarih 8 · Kâr 9 · Sorumlu 10 (büyük sayı önce gizlenir: Sorumlu → Kâr → Tarih)', () => {
    expect([bul('durum').oncelik, bul('tarih').oncelik, bul('kar').oncelik, bul('sorumlu').oncelik]).toEqual([0.8, 8, 9, 10])
  })

  it('çizilen tabloda genişliksiz Tutar ve Tarih başlıkları jeton genişliği taşımaz (genişliği kalıp gen(s) kuralı ölçerek verir)', () => {
    listeAc()
    const th = (ad: string): HTMLElement => within(document.querySelector('table') as HTMLElement).getAllByRole('columnheader').find((h) => (h.textContent ?? '').startsWith(ad)) as HTMLElement
    for (const ad of [T['pj.t-tutar'] ?? '', T['pj.t-tarih'] ?? '']) expect(th(ad).style.minWidth, ad).not.toMatch(/^var\(--/)
  })
})

describe('K4 Kart görünümünde önizleme paneli', () => {
  it('Kart seçilince geniş listede sağ önizleme paneli çizilir; Önizleme düğmesi onu kapatır', async () => {
    listeGenisligi(1400)
    listeAc()
    yenidenOlc()
    expect(paneller().length).toBe(1)
    fireEvent.click(sekme(T['t.kart'] ?? ''))
    await waitFor(() => expect(grupDugmesi()).toBeNull())
    expect(paneller().length).toBe(1)
    fireEvent.click(onizlemeDugmesi() as HTMLElement)
    expect(paneller().length).toBe(0)
  })

  it('Pano seçilince panel çizilmez', async () => {
    listeGenisligi(1400)
    listeAc()
    yenidenOlc()
    fireEvent.click(sekme(T['tk.gor-pano'] ?? ''))
    await waitFor(() => expect(aracSag().hidden).toBe(true))
    expect(paneller().length).toBe(0)
  })
})

describe('K4 telefon', () => {
  beforeEach(() => pencere(375))

  it('sayaç kartları tek sütundur (en az sütun genişliği %100)', () => {
    listeAc()
    const izgara = document.querySelector('[data-liste-sayac]') as HTMLElement
    expect(izgara.style.gridTemplateColumns).toBe('repeat(auto-fit, minmax(100%, 1fr))')
  })

  it('başlıkta eylem yuvası yok (baslikEylemTelefon=false); arama kabı sarmaz (prototip 375: hap şeridi ve durum bandı ayrı satırda, telefonAraSarar verilmez)', async () => {
    await govdeAc()
    await screen.findByRole('heading', { name: 'Teklifler' })
    expect((document.querySelector('[data-vh-ara]') as HTMLElement).style.flex).not.toContain('100%')
    expect(document.querySelector('[data-baslik-eylem]')).toBeNull()
  })

  it('telefonda hızlı görünüm hap şeridi ve durum bandı çizilir; özet yalnız Açık teklif (ve kâr yetkisi varsa Ort. kâr)', async () => {
    await govdeAc()
    await screen.findByRole('heading', { name: 'Teklifler' })
    const haplar = [...document.querySelectorAll('[data-lt-sayac]')].map((h) => (h.textContent ?? '').trim())
    expect(haplar.length).toBeGreaterThan(3)
    const bant = document.querySelector('.vh-tel-ust')
    expect(bant).not.toBeNull()
    // Durum sekmeleri bantta (Tümü + sayısı sıfırdan büyük durumlar): bant yalnız özetten ibaret kalmaz.
    expect(bant?.querySelectorAll('button, [role=tab]').length).toBeGreaterThan(2)
    expect(bant?.textContent ?? '').toContain('Taslak')
  })
})

describe('K5 telefon: ray paneli ve özet yazısı yok (Tasarım 5. tur ölçümü: prototip 375\'te aside yok, başlık tek satır)', () => {
  const ozetYazisi = (): string => (document.querySelector('[data-liste-durum-baslik]')?.textContent ?? '').trim()

  it('telefonda süzgeç rayı (.vh-rail) çizilmez; masaüstünde çizilir (karşı örnek)', async () => {
    pencere(375)
    await govdeAc()
    await screen.findByRole('heading', { name: 'Teklifler' })
    expect(document.querySelector('.vh-rail')).toBeNull()
    expect(document.querySelector('aside')).toBeNull()
    cleanup()
    pencere(1366)
    await govdeAc()
    await screen.findByRole('heading', { name: 'Teklifler' })
    expect(document.querySelector('.vh-rail')).not.toBeNull()
  })

  it('telefonda Durum süzgeci araç satırındaki açılırdan yine seçilebilir (ray kalkınca süzgeç kaybolmaz)', async () => {
    pencere(375)
    await govdeAc()
    await screen.findByRole('heading', { name: 'Teklifler' })
    expect(within(ustSatir()).queryByRole('button', { name: new RegExp(SOZ['pj.durum'] ?? '__yok__') })).not.toBeNull()
  })

  it('telefonda başlık altında "N teklif · M açık" özet yazısı yoktur', async () => {
    pencere(375)
    await govdeAc()
    await screen.findByRole('heading', { name: 'Teklifler' })
    expect(ozetYazisi()).toBe('')
    expect(document.body.textContent ?? '').not.toMatch(/\d+ teklif · \d+ açık/)
  })
})

describe('sözlük', () => {
  it('Kart sekmesi adı sözlükte vardır', () => {
    expect(SOZ['t.kart']).toBeTruthy()
  })
})
