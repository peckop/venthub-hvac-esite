import { cleanup, render, screen } from '@testing-library/react'
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PANEL_OLCUM_VERISI } from '@/lib/panel-olcum/ornek-veri'
import { sahtePanelIstemcisi } from '@/lib/panel-olcum/sahte-istemci'
import type { RolSonucu } from '@/lib/panel/uyeler/rol-yazma'
import { UyelerGovdesi } from './govde'

/** Üye ekranı GÖVDESİ (STS-115): ölçüm yolunun kullandığı sahte istemciyle çizilir; eylem verilmezse rol formu devre dışıdır ve hiçbir yazma çağrısı yapılmaz. */
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
afterEach(() => cleanup())

async function coz(dugum: ReactNode): Promise<ReactNode> {
  if (!isValidElement(dugum)) return dugum
  const el = dugum as ReactElement<{ children?: ReactNode }>
  if (typeof el.type === 'function' && el.type.constructor.name === 'AsyncFunction') return coz(await (el.type as (p: unknown) => Promise<ReactNode>)(el.props))
  const cocuklar = await Promise.all(Children.toArray(el.props.children).map(coz))
  return cloneElement(el, undefined, ...cocuklar)
}

const YAZMA_DUGMESI = /^(Rolü kaydet|Askıya al)/

describe('UyelerGovdesi', () => {
  it('eylem yoksa (ölçüm yolu): örnek üye görünür, rol kaydet ve askıya al devre dışı, hiçbir RPC çağrılmaz', async () => {
    const istemci = sahtePanelIstemcisi(PANEL_OLCUM_VERISI)
    const rpc = vi.spyOn(istemci, 'rpc')
    render(await coz(UyelerGovdesi({ supabase: istemci, lang: 'tr', suzgec: 'hepsi' })))
    expect((await screen.findAllByText(/Örnek Yönetici/)).length).toBeGreaterThan(0)
    const dugmeler = screen.getAllByRole('button').filter((d) => YAZMA_DUGMESI.test(d.textContent?.trim() ?? '')) as HTMLButtonElement[]
    expect(dugmeler.length).toBeGreaterThan(0)
    for (const d of dugmeler) expect(d.disabled, d.textContent ?? '').toBe(true)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('adres verilmezse (ölçüm yolu) "Personel ve roller" devre dışıdır; verilirse bağlantıdır', async () => {
    const istemci = sahtePanelIstemcisi(PANEL_OLCUM_VERISI)
    const { unmount } = render(await coz(UyelerGovdesi({ supabase: istemci, lang: 'tr', suzgec: 'hepsi' })))
    expect((screen.getByRole('button', { name: /Personel ve roller/ }) as HTMLButtonElement).disabled).toBe(true)
    unmount()
    render(await coz(UyelerGovdesi({ supabase: istemci, lang: 'tr', suzgec: 'hepsi', personelAdresi: '/tr/panel/kullanicilar' })))
    expect(screen.getByRole('link', { name: /Personel ve roller/ }).getAttribute('href')).toBe('/tr/panel/kullanicilar')
  })

  it('eylem verilse de oturumda firma sahibi rolü yoksa (sahte oturum) rol formu yine devre dışıdır ve eylem çağrılmaz', async () => {
    const eylem = vi.fn(async (): Promise<RolSonucu> => ({ ok: true }))
    render(await coz(UyelerGovdesi({ supabase: sahtePanelIstemcisi(PANEL_OLCUM_VERISI), lang: 'tr', suzgec: 'hepsi', rolEylemi: eylem })))
    await screen.findAllByText(/Örnek Yönetici/)
    for (const d of screen.getAllByRole('button').filter((b) => YAZMA_DUGMESI.test(b.textContent?.trim() ?? '')) as HTMLButtonElement[]) expect(d.disabled).toBe(true)
    expect(eylem).not.toHaveBeenCalled()
  })
})
