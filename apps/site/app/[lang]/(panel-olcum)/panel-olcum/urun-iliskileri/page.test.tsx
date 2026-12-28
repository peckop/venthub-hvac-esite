import { cleanup, render, screen, within } from '@testing-library/react'
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import PanelOlcumUrunIliskileri from './page'

/**
 * URN-413 ÜI-15: ölçüm yolu › Ürün ilişkileri. Sahte istemci, üretim gövdesi; ağ yok. Üç hâl: örnek verili (beş ilişki, her türden bir tane), boş (`?bos=1`) ve yetkisiz değil.
 */
vi.mock('next/headers', () => ({ headers: async () => ({ get: (ad: string) => (ad === 'host' ? 'localhost:3000' : null) }) }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ push: () => undefined, replace: () => undefined, refresh: () => undefined }),
  usePathname: () => '/tr/panel-olcum/urun-iliskileri',
}))

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development')
  vi.stubEnv('VENTHUB_OLCUM_PANEL', '1')
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

async function coz(dugum: ReactNode): Promise<ReactNode> {
  if (!isValidElement(dugum)) return dugum
  const el = dugum as ReactElement<{ children?: ReactNode }>
  if (typeof el.type === 'function' && el.type.constructor.name === 'AsyncFunction') return coz(await (el.type as (p: unknown) => Promise<ReactNode>)(el.props))
  const cocuklar = await Promise.all(Children.toArray(el.props.children).map(coz))
  return cloneElement(el, undefined, ...cocuklar)
}

const ac = async (s: Record<string, string> = {}, lang = 'tr'): Promise<void> => {
  render((await coz(await PanelOlcumUrunIliskileri({ params: Promise.resolve({ lang }), searchParams: Promise.resolve(s) }))) as ReactElement)
}

describe('Ölçüm yolu › Ürün ilişkileri', () => {
  it('örnek verili hâl: yedi ilişki (beş tür, ikisi iki kayıtlı; biri uzun adlı ürün); durum satırı "7 ilişki · 5 ürün"', async () => {
    await ac()
    const sayilar = Array.from(document.querySelectorAll('[data-iliski-tur] [data-iliski-sayi]')).map((e) => e.textContent)
    expect(sayilar).toEqual(['2 ilişki', '1 ilişki', '2 ilişki', '1 ilişki', '1 ilişki'])
    expect(document.querySelector('[data-liste-durum]')?.textContent).toBe('7 ilişki · 5 ürün')
    const govde = screen.getAllByRole('row').slice(1)
    expect(govde).toHaveLength(7)
    const metin = govde.map((r) => r.textContent ?? '').join('\n')
    for (const tur of ['Aksesuar', 'Zorunlu aksesuar', 'Alternatif', 'Yedek parça', 'Uyumsuz']) expect(metin).toContain(tur)
    expect(metin).toContain('ORNEK-A1-100')
    expect(metin).toContain('ORNEK-A1-UZUN-315')
    expect(screen.queryByText('Henüz ürün ilişkisi yok. Ürün kartı › İlişkiler sekmesinden eklenir.')).toBeNull()
  })

  it('?bos=1: canlıdaki boş hâl (liste yok, süzgeç yok, beş kart 0); hata ya da yetkisiz değil', async () => {
    await ac({ bos: '1' })
    expect(screen.getByText('Henüz ürün ilişkisi yok. Ürün kartı › İlişkiler sekmesinden eklenir.')).toBeTruthy()
    // Boş hâlde de ray çizilir (prototip: yalnız İndir bloğu) ama süzgeç bloğu (İlişki, Ürün) yoktur.
    const ray = screen.getByRole('complementary', { name: 'Süzgeç' })
    expect(within(ray).queryByRole('heading', { name: 'İlişki' })).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    const sayilar = Array.from(document.querySelectorAll('[data-iliski-sayi]')).map((e) => e.textContent)
    expect(sayilar).toEqual(Array<string>(5).fill('0 ilişki'))
  })

  it('EN ve bilinmeyen dil: EN başlık; bilinmeyen dil 404', async () => {
    await ac({}, 'en')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Product relations')
    cleanup()
    await expect(PanelOlcumUrunIliskileri({ params: Promise.resolve({ lang: 'xx' }) })).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('kapı: üretimde 404; ölçüm kilidi kapalıyken 404 (?bos=1 kapıyı açmaz)', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    await expect(PanelOlcumUrunIliskileri({ params: Promise.resolve({ lang: 'tr' }), searchParams: Promise.resolve({ bos: '1' }) })).rejects.toThrow('NEXT_NOT_FOUND')
    vi.stubEnv('NODE_ENV', 'development')
    vi.stubEnv('VENTHUB_OLCUM_PANEL', '0')
    await expect(PanelOlcumUrunIliskileri({ params: Promise.resolve({ lang: 'tr' }) })).rejects.toThrow('NEXT_NOT_FOUND')
  })
})
