import { cleanup, render, screen, within } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode, Suspense } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { birimSatiriHam, diziyiKes, GIZLI_AYRINTI, type KayitliIstek, kullanimSatiriHam, sahteIstemci, type YanitSaglayici } from '@/lib/panel/olcu-birimleri/test-destek'

import OlcuBirimleriSayfasi from './page'

/**
 * URN-389: panel › Ölçü birimleri (salt okunur). Ağ yok: kapı, kiracı ve yönlendirme sahte; Supabase istemcisi GERÇEK istemcidir, `fetch` sahte PostgREST'e yönlenir
 * (`lib/panel/olcu-birimleri/test-destek.ts`). Okuma gerçek `olcuBirimleriniOku`dur: kayıt yok / tamam / okunamadı / yetkisiz ayrı durumlar çizilir.
 */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const istemciFabrikasi = vi.hoisted(() => vi.fn())
const kiraciOku = vi.hoisted(() => vi.fn<() => Promise<string | null>>())
const yonlendir = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }))
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: istemciFabrikasi }))
vi.mock('@/lib/panel/urunler/kiraci', () => ({ kiraciKimligiOku: kiraciOku }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => yonlendir,
  usePathname: () => '/tr/panel/olcu-birimleri',
}))

const KIRACI = '11111111-1111-4111-8111-111111111111'
let istekler: KayitliIstek[] = []

const BIRIMLER = [
  birimSatiriHam('adet', { ad_tr: 'Adet', ad_en: 'Piece', tam_sayi: true }),
  birimSatiriHam('metre', { ad_tr: 'Metre', ad_en: null }),
  birimSatiriHam('kutu', { ad_tr: 'Kutu', ad_en: 'Box', tam_sayi: true, pasif: true }),
]
const KULLANIMLAR = [kullanimSatiriHam('adet', 12), kullanimSatiriHam('metre', 1)]
const veriVar: YanitSaglayici = (istek) => (istek.kaynak === 'birim' ? diziyiKes(BIRIMLER, istek) : istek.kaynak === 'kullanim' ? diziyiKes(KULLANIMLAR, istek) : undefined)
const veriYok: YanitSaglayici = (istek) => (istek.kaynak === 'birim' ? diziyiKes([], istek) : undefined)

/** Sunucu (async) bileşenleri ağaçta çözer: Suspense içindeki veri bileşeni de bekletilir, sonra tek ağaç çizilir. */
async function coz(dugum: ReactNode): Promise<ReactNode> {
  if (!isValidElement(dugum)) return dugum
  const el = dugum as ReactElement<{ children?: ReactNode }>
  if (typeof el.type === 'function' && el.type.constructor.name === 'AsyncFunction') return coz(await (el.type as (p: unknown) => Promise<ReactNode>)(el.props))
  const cocuklar = await Promise.all(Children.toArray(el.props.children).map(coz))
  return cloneElement(el, undefined, ...cocuklar)
}

function suspenseleriBul(dugum: ReactNode, bulunan: Array<ReactElement<{ fallback?: ReactNode }>> = []): Array<ReactElement<{ fallback?: ReactNode }>> {
  if (!isValidElement(dugum)) return bulunan
  const el = dugum as ReactElement<{ children?: ReactNode; fallback?: ReactNode }>
  if (el.type === Suspense) bulunan.push(el)
  for (const c of Children.toArray(el.props.children)) suspenseleriBul(c, bulunan)
  return bulunan
}

async function ac(sorgu: Record<string, string> = {}, lang = 'tr', kiraci: string | null = KIRACI, saglayici: YanitSaglayici = veriYok) {
  istemciFabrikasi.mockResolvedValue(sahteIstemci(saglayici, istekler))
  kiraciOku.mockResolvedValue(kiraci)
  const el = await OlcuBirimleriSayfasi({ params: Promise.resolve({ lang }), searchParams: Promise.resolve(sorgu) })
  render(await coz(el))
}

beforeEach(() => {
  kapi.mockReset()
  kapi.mockResolvedValue(undefined)
  istemciFabrikasi.mockReset()
  kiraciOku.mockReset()
  istekler = []
})
afterEach(() => cleanup())

describe('Ölçü birimleri sayfası: kapı ve dil', () => {
  it('kapı ilk ifadedir: fırlatırsa hiçbir şey çizilmez, dil okunmaz, istemci kurulmaz', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    const params = Promise.resolve({ lang: 'tr' })
    const izle = vi.spyOn(params, 'then')
    await expect(OlcuBirimleriSayfasi({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(izle).not.toHaveBeenCalled()
    expect(istemciFabrikasi).not.toHaveBeenCalled()
  })

  it('kaynak: `await panelKapisi()` fonksiyonun ilk ifadesidir (params ve istemciden önce)', () => {
    const kaynak = readFileSync(path.resolve(process.cwd(), 'app/[lang]/(panel)/panel/olcu-birimleri/page.tsx'), 'utf8')
    const govde = kaynak.slice(kaynak.indexOf('export default async function'))
    expect(govde.indexOf('await panelKapisi()')).toBeGreaterThan(-1)
    expect(govde.indexOf('await panelKapisi()')).toBeLessThan(govde.indexOf('await params'))
    expect(govde.indexOf('await panelKapisi()')).toBeLessThan(govde.indexOf('supabaseSunucuIstemcisi()'))
  })

  it('bilinmeyen dil 404 verir', async () => {
    await expect(OlcuBirimleriSayfasi({ params: Promise.resolve({ lang: 'xx' }) })).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('yükleniyor: tek Suspense sınırı yalnız veri bölümünü sarar; yedek etiketli iskelettir', async () => {
    istemciFabrikasi.mockResolvedValue(sahteIstemci(veriYok, istekler))
    const el = await OlcuBirimleriSayfasi({ params: Promise.resolve({ lang: 'tr' }), searchParams: Promise.resolve({}) })
    const sinirlar = suspenseleriBul(el)
    expect(sinirlar).toHaveLength(1)
    render(<div>{sinirlar[0]?.props.fallback}</div>)
    expect(screen.getByLabelText('Liste yükleniyor…')).toBeTruthy()
  })
})

describe('Ölçü birimleri sayfası: durumlar', () => {
  it('kiracı yoksa "yetkisiz" gösterilir; hiçbir sorgu atılmaz', async () => {
    await ac({}, 'tr', null)
    expect(screen.getByText('Bu listeyi görme yetkiniz yok.')).toBeTruthy()
    expect(istekler).toHaveLength(0)
    expect(screen.queryByText('Liste boş.')).toBeNull()
  })

  it('kayıt yokken: başlık, alt metin ve prototipteki boş durum "Liste boş."; yalnız birim sözlüğü sorgulanır', async () => {
    await ac()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Ölçü birimleri')
    expect(screen.getByText('Kod, görünen ad ve tam sayı işareti. Küsuratsız birimlerde miktar tam sayı olmalıdır.')).toBeTruthy()
    expect(screen.getByText('Liste boş.')).toBeTruthy()
    expect(istekler.length).toBeGreaterThan(0)
    expect(istekler.every((i) => i.kaynak === 'birim' && i.yontem === 'GET')).toBe(true)
  })

  it('kayıt varken: kod, ad, kullanım, "Tam sayı" ve "Pasif" gerçek veriden gelir; her sorgu kiracı süzgeçli', async () => {
    await ac({}, 'tr', KIRACI, veriVar)
    expect(screen.getByText('adet')).toBeTruthy()
    expect(screen.getByText('Adet')).toBeTruthy()
    expect(screen.getByText('12 kayıtta kullanılıyor')).toBeTruthy()
    expect(screen.getByText('1 kayıtta kullanılıyor')).toBeTruthy()
    expect(screen.getByText('Kullanılmıyor')).toBeTruthy()
    expect(screen.getAllByText('Tam sayı').length).toBeGreaterThanOrEqual(2)
    expect(screen.getAllByText('Pasif').length).toBeGreaterThanOrEqual(1)
    expect(screen.queryByText('Liste boş.')).toBeNull()
    for (const i of istekler) expect(i.adres.searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`)
  })

  it('okunamadı: "Liste okunamadı."; ayrıntı yazılmaz ve "Liste boş." yazılmaz', async () => {
    await ac({}, 'tr', KIRACI, () => ({ kod: '57014' }))
    expect(screen.getByRole('alert').textContent).toContain('Liste okunamadı.')
    expect(document.body.textContent ?? '').not.toContain(GIZLI_AYRINTI)
    expect(screen.queryByText('Liste boş.')).toBeNull()
  })

  it('yetkisiz (42501): "Bu listeyi görme yetkiniz yok."; ayrıntı yazılmaz', async () => {
    await ac({}, 'tr', KIRACI, () => ({ kod: '42501' }))
    expect(screen.getByText('Bu listeyi görme yetkiniz yok.')).toBeTruthy()
    expect(document.body.textContent ?? '').not.toContain(GIZLI_AYRINTI)
  })

  it('EN: başlık, alt metin, boş durum, kullanım ve EN ad (EN adı olmayan birim TR ad ile)', async () => {
    await ac({}, 'en')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Units of measure')
    expect(screen.getByText('Code, display name and whole-number flag. Whole-number units take integer quantities only.')).toBeTruthy()
    expect(screen.getByText('The list is empty.')).toBeTruthy()
    cleanup()
    await ac({}, 'en', KIRACI, veriVar)
    expect(screen.getByText('Piece')).toBeTruthy()
    expect(screen.getByText('Metre')).toBeTruthy()
    expect(screen.getByText('Used in 12 records')).toBeTruthy()
    expect(screen.getByText('Not used')).toBeTruthy()
  })
})

describe('Ölçü birimleri sayfası: yazma yok', () => {
  it('"yeni kod + ad ekle" alanı ve Ekle düğmesi devre dışıdır ("Henüz açık değil"); ekle, sil, pasife al düğmesi çizilmez', async () => {
    await ac({}, 'tr', KIRACI, veriVar)
    const alan = within(document.querySelector('[data-birim-yeni]') as HTMLElement)
    const kodAlani = alan.getByLabelText(/Yeni birim kodu/) as HTMLInputElement
    expect(kodAlani.disabled).toBe(true)
    expect((alan.getByLabelText(/Görünen ad/) as HTMLInputElement).disabled).toBe(true)
    const ekle = alan.getByRole('button', { name: 'Ekle' }) as HTMLButtonElement
    expect(ekle.disabled).toBe(true)
    expect(ekle.getAttribute('title')).toBe('Henüz açık değil')
    for (const ad of [/Sil$/, /Kaydet/i, /Vazgeç/i, /Pasife/i]) expect(screen.queryByRole('button', { name: ad })).toBeNull()
    expect(istekler.every((i) => i.yontem === 'GET')).toBe(true)
  })

  it('adres: arama sorgusu (lk-q) tablo durumuna taşınır ve satırları süzer; başka parametre taşınmaz', async () => {
    await ac({ 'lk-q': 'metre', x: 'y' }, 'tr', KIRACI, veriVar)
    expect((screen.getByPlaceholderText('Ara') as HTMLInputElement).value).toBe('metre')
    expect(screen.getByText('1 kayıtta kullanılıyor')).toBeTruthy()
    expect(screen.queryByText('12 kayıtta kullanılıyor')).toBeNull()
  })
})
