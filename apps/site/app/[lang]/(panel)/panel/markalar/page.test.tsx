import { cleanup, render, screen } from '@testing-library/react'
import { Children, Suspense, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import MarkalarSayfasi from './page'

/** URN-375: panel › Markalar (okuma). Ağ yok: Supabase ve kapı sahte. Oturumlu ölçüm yapılmadı (#3733). */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const istemciFabrikasi = vi.hoisted(() => vi.fn())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: istemciFabrikasi }))
/** URN-382: kiracı doğrulanmış belirteçten gelir; bu testte oturum sahte (kiracı var). */
vi.mock('@/lib/panel/urunler/kiraci', () => ({ kiraciKimligiOku: async () => '0c7f3a52-8d1e-4b6a-9e47-2f5b1c9d8a30' }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))

interface Yanit {
  data: unknown
  error: { code?: string } | null
}

function sahteIstemci(marka: Yanit, aile: Yanit) {
  return {
    from: (tablo: string) =>
      tablo === 'katalog_marka'
        ? { select: () => ({ eq: () => ({ order: () => ({ order: () => ({ order: () => ({ limit: async () => marka }) }) }) }) }) }
        : { select: () => ({ eq: () => ({ order: () => ({ range: async () => aile }) }) }) },
  }
}

/** Sunucu (async) bileşenleri ağaçta çözer: Suspense içindeki veri bileşeni de bekletilir. */
async function coz(dugum: ReactNode): Promise<ReactNode> {
  if (!isValidElement(dugum)) return dugum
  const el = dugum as ReactElement<{ children?: ReactNode }>
  if (typeof el.type === 'function' && el.type.constructor.name === 'AsyncFunction') return coz(await (el.type as (p: unknown) => Promise<ReactNode>)(el.props))
  const cocuklar = await Promise.all(Children.toArray(el.props.children).map(coz))
  return cloneElement(el, undefined, ...cocuklar)
}

function suspenseBul(dugum: ReactNode): ReactElement<{ fallback?: ReactNode }> | null {
  if (!isValidElement(dugum)) return null
  const el = dugum as ReactElement<{ children?: ReactNode; fallback?: ReactNode }>
  if (el.type === Suspense) return el
  for (const c of Children.toArray(el.props.children)) {
    const r = suspenseBul(c)
    if (r !== null) return r
  }
  return null
}

const M = (id: string, ad: string, durum = 'yayinda') => ({ id, ad, durum })

async function ac(marka: Yanit, aile: Yanit, lang = 'tr') {
  istemciFabrikasi.mockResolvedValue(sahteIstemci(marka, aile))
  render(await coz(await MarkalarSayfasi({ params: Promise.resolve({ lang }) })))
}

beforeEach(() => {
  kapi.mockReset()
  kapi.mockResolvedValue(undefined)
  istemciFabrikasi.mockReset()
})
afterEach(() => cleanup())

describe('markalar sayfası', () => {
  it('kapı geçmezse sayfa çizilmez, istemci kurulmaz, dil okunmaz', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    const params = Promise.resolve({ lang: 'tr' })
    const izle = vi.spyOn(params, 'then')
    await expect(MarkalarSayfasi({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(izle).not.toHaveBeenCalled()
    expect(istemciFabrikasi).not.toHaveBeenCalled()
  })

  it('geçersiz dil 404', async () => {
    await expect(ac({ data: [], error: null }, { data: [], error: null }, 'de')).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('yükleniyor: veri bölümü Suspense içinde; başlık hemen gelir, istemci okumaz', async () => {
    istemciFabrikasi.mockResolvedValue(sahteIstemci({ data: [], error: null }, { data: [], error: null }))
    const el = await MarkalarSayfasi({ params: Promise.resolve({ lang: 'tr' }) })
    const sinir = suspenseBul(el)
    expect(sinir).not.toBeNull()
    render(<>{sinir?.props.fallback}</>)
    expect(screen.getByLabelText('Katalog yükleniyor…')).toBeTruthy()
  })

  it('dolu: başlık, alt metin, görünür marka seçili çip, gizli marka seçili değil; Kaydet ve Vazgeç devre dışı', async () => {
    await ac({ data: [M('m1', 'Vortice'), M('m2', 'Gizli Marka', 'taslak'), M('m3', 'Serisiz')], error: null }, { data: [{ marka_id: 'm1' }, { marka_id: 'm2' }], error: null })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Markalar')
    expect(screen.getByText('Gizlenen markanın bütün serileri sitede çıkmaz.')).toBeTruthy()
    const vortice = screen.getByRole('button', { name: /Vortice/ })
    expect(vortice.getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: /Gizli Marka/ }).getAttribute('aria-pressed')).toBe('false')
    expect(screen.queryByText('Serisiz')).toBeNull()
    expect((vortice as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Kaydet' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText('Kayıtlı')).toBeTruthy()
  })

  it('EN: başlık ve alt metin İngilizce', async () => {
    await ac({ data: [M('m1', 'Vortice')], error: null }, { data: [{ marka_id: 'm1' }], error: null }, 'en')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Brands')
    expect(screen.getByText('All series of a hidden brand leave the site.')).toBeTruthy()
  })

  it('okunamadı ve yetkisiz ayrı uyarıdır; boş liste gibi gösterilmez', async () => {
    await ac({ data: null, error: { code: 'XX000' } }, { data: [], error: null })
    expect(screen.getByRole('alert').textContent).toBe('Liste okunamadı.')
    cleanup()
    await ac({ data: null, error: { code: '42501' } }, { data: [], error: null })
    expect(screen.getByRole('alert').textContent).toBe('Bu listeyi görme yetkiniz yok.')
  })

  it('marka yok: uyarı değil, boş durum metni', async () => {
    await ac({ data: [], error: null }, { data: [], error: null })
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByText('Boş')).toBeTruthy()
  })
})
