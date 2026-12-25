import { cleanup, render, screen, within } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode, Suspense } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import UrunIliskileriSayfasi from './page'

/**
 * URN-383: panel › Ürün ilişkileri (salt okunur). Ağ yok: kapı, kiracı, Supabase istemcisi ve yönlendirme sahte. Tablo (`katalog_model_iliski`) bu turda yoktur:
 * sayfa okuma yapmaz, bu yüzden istemcinin `from` çağrısı hiç beklenmez; sayfa "kayıt yok" durumunu çizer ve sayılar yerine "Henüz açık değil" yazar.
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
  usePathname: () => '/tr/panel/urun-iliskileri',
}))

const KIRACI = '11111111-1111-4111-8111-111111111111'
const from = vi.fn()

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

async function ac(sorgu: Record<string, string> = {}, lang = 'tr', kiraci: string | null = KIRACI) {
  istemciFabrikasi.mockResolvedValue({ from })
  kiraciOku.mockResolvedValue(kiraci)
  const el = await UrunIliskileriSayfasi({ params: Promise.resolve({ lang }), searchParams: Promise.resolve(sorgu) })
  render(await coz(el))
}

beforeEach(() => {
  kapi.mockReset()
  kapi.mockResolvedValue(undefined)
  istemciFabrikasi.mockReset()
  kiraciOku.mockReset()
  from.mockReset()
})
afterEach(() => cleanup())

describe('Ürün ilişkileri sayfası: kapı ve dil', () => {
  it('kapı ilk ifadedir: fırlatırsa hiçbir şey çizilmez, dil okunmaz, istemci kurulmaz', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    const params = Promise.resolve({ lang: 'tr' })
    const izle = vi.spyOn(params, 'then')
    await expect(UrunIliskileriSayfasi({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(izle).not.toHaveBeenCalled()
    expect(istemciFabrikasi).not.toHaveBeenCalled()
  })

  it('kaynak: `await panelKapisi()` fonksiyonun ilk ifadesidir (params ve istemciden önce)', () => {
    const kaynak = readFileSync(path.resolve(process.cwd(), 'app/[lang]/(panel)/panel/urun-iliskileri/page.tsx'), 'utf8')
    const govde = kaynak.slice(kaynak.indexOf('export default async function'))
    expect(govde.indexOf('await panelKapisi()')).toBeGreaterThan(-1)
    expect(govde.indexOf('await panelKapisi()')).toBeLessThan(govde.indexOf('await params'))
    expect(govde.indexOf('await panelKapisi()')).toBeLessThan(govde.indexOf('supabaseSunucuIstemcisi()'))
  })

  it('bilinmeyen dil 404 verir', async () => {
    await expect(UrunIliskileriSayfasi({ params: Promise.resolve({ lang: 'xx' }) })).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('yükleniyor: tek Suspense sınırı yalnız veri bölümünü sarar; yedek etiketli iskelettir', async () => {
    istemciFabrikasi.mockResolvedValue({ from })
    const el = await UrunIliskileriSayfasi({ params: Promise.resolve({ lang: 'tr' }), searchParams: Promise.resolve({}) })
    const sinirlar = suspenseleriBul(el)
    expect(sinirlar).toHaveLength(1)
    render(<div>{sinirlar[0]?.props.fallback}</div>)
    expect(screen.getByLabelText('Liste yükleniyor…')).toBeTruthy()
  })
})

describe('Ürün ilişkileri sayfası: durumlar', () => {
  it('kiracı yoksa "yetkisiz" gösterilir; hiçbir sorgu atılmaz', async () => {
    await ac({}, 'tr', null)
    expect(screen.getByText('Bu listeyi görme yetkiniz yok.')).toBeTruthy()
    expect(from).not.toHaveBeenCalled()
    expect(screen.queryByText('Henüz ürün ilişkisi yok. Ürün kartı › İlişkiler sekmesinden eklenir.')).toBeNull()
  })

  it('kiracı varken: başlık, alt metin, boş hâl; okuma bağlı olmadığından sorgu atılmaz ve durum satırı çizilmez', async () => {
    await ac()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Ürün ilişkileri')
    expect(screen.getByText(/Ürünler arasındaki aksesuar, zorunlu aksesuar, alternatif, yedek parça ve uyumsuzluk ilişkileri/)).toBeTruthy()
    expect(screen.getByText('Henüz ürün ilişkisi yok. Ürün kartı › İlişkiler sekmesinden eklenir.')).toBeTruthy()
    expect(from).not.toHaveBeenCalled()
    expect(document.querySelector('[data-iliski-durum]')).toBeNull()
    expect(document.body.textContent ?? '').not.toMatch(/\d+ ilişki/)
  })

  it('UI-2/UI-6: "İlişki türleri" bölümünde beş tür kartı, sırayla; her birinde ad, sayı yerine "Henüz açık değil" ve etki metni', async () => {
    await ac()
    const bolum = within(document.querySelector('[data-iliski-turler]') as HTMLElement)
    expect(bolum.getByRole('heading', { level: 2 }).textContent).toBe('İlişki türleri')
    const kartlar = Array.from(document.querySelectorAll('[data-iliski-tur]'))
    expect(kartlar.map((k) => k.getAttribute('data-iliski-tur'))).toEqual(['aksesuar', 'zorunlu', 'alternatif', 'yedek', 'uyumsuz'])
    const beklenen: Record<string, [string, string]> = {
      aksesuar: ['Aksesuar', 'Ürün kartında birlikte kullanılan ürünler arasında stok ve fiyatıyla görünür.'],
      zorunlu: ['Zorunlu aksesuar', 'Teklifte bu ürün varken aksesuar yoksa uyarı çıkar; uyarıdan tek tıkla eklenir.'],
      alternatif: ['Alternatif', 'Ürün kartında yerine önerilebilecek ürün olarak görünür.'],
      yedek: ['Yedek parça', 'Ürün kartında yedek parça olarak stok ve fiyatıyla görünür.'],
      uyumsuz: ['Uyumsuz', 'Teklifte iki ürün birlikte varsa "birlikte kullanılamaz" uyarısı çıkar.'],
    }
    for (const k of kartlar) {
      const [ad, etki] = beklenen[k.getAttribute('data-iliski-tur') ?? ''] ?? ['', '']
      const kart = within(k as HTMLElement)
      expect(kart.getByText(ad)).toBeTruthy()
      expect(kart.getByText(etki)).toBeTruthy()
      expect(k.querySelector('[data-iliski-sayi]')?.textContent).toBe('Henüz açık değil')
    }
  })

  it('masaüstü sırası: tür kartları tablonun üstünde (telefon sırası istemci ucunda)', async () => {
    await ac()
    const yerlesim = document.querySelector('[data-iliski-yerlesim]') as HTMLElement
    expect(yerlesim.getAttribute('data-iliski-yerlesim')).toBe('masaustu')
    expect(yerlesim.firstElementChild?.hasAttribute('data-iliski-turler')).toBe(true)
  })

  it('EN: başlık, tür adları ve etki metni İngilizce', async () => {
    await ac({}, 'en')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Product relations')
    expect(screen.getByText('Required accessory')).toBeTruthy()
    expect(screen.getByText('Shown on the product card as a spare part, with stock and price.')).toBeTruthy()
    expect(screen.getAllByText('Not available yet').length).toBe(5)
  })

  it('UI-8: yazma yok; ilişki ekleyen, değiştiren ya da silen hiçbir düğme çizilmez', async () => {
    await ac()
    for (const ad of [/ekle/i, /sil/i, /Kaydet/i, /Vazgeç/i, /değiştir/i]) expect(screen.queryByRole('button', { name: ad })).toBeNull()
  })

  it('adres: arama sorgusu (lk-q) tablo durumuna taşınır; başka parametre taşınmaz', async () => {
    await ac({ 'lk-q': 'fan', x: 'y' })
    expect((screen.getByPlaceholderText('Ürün kodu, ad ya da ilişki türü') as HTMLInputElement).value).toBe('fan')
  })
})
