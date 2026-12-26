import { cleanup, render, screen } from '@testing-library/react'
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import PanelOlcumUrunler from './page'

/**
 * URN-407 ölçüm yolu › Ürünler `?bos=1`: sorgusuz adres dolu örnek listeyi, `?bos=1` boş katalog başlangıç kartlarını çizer. Sahte istemci, üretim gövdesi; ağ yok.
 */
vi.mock('next/headers', () => ({ headers: async () => ({ get: (ad: string) => (ad === 'host' ? 'localhost:3000' : null) }) }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  redirect: () => {
    throw new Error('NEXT_REDIRECT')
  },
  useRouter: () => ({ push: () => undefined, replace: () => undefined, refresh: () => undefined }),
  usePathname: () => '/tr/panel-olcum/urunler',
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

const ac = async (s: Record<string, string> = {}): Promise<void> => {
  render((await coz(await PanelOlcumUrunler({ params: Promise.resolve({ lang: 'tr' }), searchParams: Promise.resolve(s) }))) as ReactElement)
}

describe('Ölçüm yolu › Ürünler ?bos=1', () => {
  it('sorgusuz adres: dolu örnek liste, başlangıç kartları yok', async () => {
    await ac()
    expect((await screen.findAllByText(/12 kW Elektrikli Isıtıcı/)).length).toBeGreaterThan(0)
    expect(document.querySelector('[data-baslangic]')).toBeNull()
  })

  it('?bos=1: örnek satır yok, boş katalog başlangıç kartları çizilir, hata satırı yok', async () => {
    await ac({ bos: '1' })
    expect(document.querySelector('[data-baslangic]')).not.toBeNull()
    expect(screen.queryByText(/12 kW Elektrikli Isıtıcı/)).toBeNull()
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('?bos=0 örnek veridir', async () => {
    await ac({ bos: '0' })
    expect((await screen.findAllByText(/12 kW Elektrikli Isıtıcı/)).length).toBeGreaterThan(0)
  })
})
