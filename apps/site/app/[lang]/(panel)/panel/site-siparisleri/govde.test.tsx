import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { sozluk } from '@/i18n'
import { PANEL_OLCUM_VERISI } from '@/lib/panel-olcum/ornek-veri'
import { sahtePanelIstemcisi } from '@/lib/panel-olcum/sahte-istemci'
import type { IslemSonucu } from '@/lib/panel/yazma-ortak/yazma-tipleri'
import { SiparislerGovdesi } from './govde'

/** Sipariş ekranı GÖVDESİ (STS-115): ölçüm yolunun kullandığı sahte istemciyle çizilir; eylem verilmezse yazma düğmeleri devre dışıdır ve hiçbir yazma çağrısı yapılmaz. */
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
afterEach(() => cleanup())

async function coz(dugum: ReactNode): Promise<ReactNode> {
  if (!isValidElement(dugum)) return dugum
  const el = dugum as ReactElement<{ children?: ReactNode }>
  if (typeof el.type === 'function' && el.type.constructor.name === 'AsyncFunction') return coz(await (el.type as (p: unknown) => Promise<ReactNode>)(el.props))
  const cocuklar = await Promise.all(Children.toArray(el.props.children).map(coz))
  return cloneElement(el, undefined, ...cocuklar)
}

const ILK_SIPARIS = '00000000-0000-4000-8000-000000000501'
const DAMGA = '2026-12-20T09:00:00.123456+00:00'
const T = sozluk('tr')
const HAZIRLANIYOR = T['sy.e-processing'] ?? ''

describe('SiparislerGovdesi', () => {
  it('eylem yoksa (ölçüm yolu): örnek sipariş görünür, yazma düğmeleri devre dışı, ağ/RPC yazması sıfır', async () => {
    const istemci = sahtePanelIstemcisi(PANEL_OLCUM_VERISI)
    const rpc = vi.spyOn(istemci, 'rpc')
    render(await coz(SiparislerGovdesi({ supabase: istemci, lang: 'tr', suzgec: 'hepsi' })))
    expect((await screen.findAllByText(/ORNEK-2026-001/)).length).toBeGreaterThan(0)
    const dugme = screen.getAllByRole('button', { name: HAZIRLANIYOR })[0] as HTMLButtonElement
    expect(dugme.disabled).toBe(true)
    fireEvent.click(dugme)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(rpc).not.toHaveBeenCalled()
  })

  it('eylem verilince "hazırlanıyor" çalışır: kayıt kimliği, hedef, kırpılmış neden ve okunan damga aynen gider', async () => {
    const eylem = vi.fn(async (): Promise<IslemSonucu> => ({ ok: true, guncelleme: DAMGA }))
    render(await coz(SiparislerGovdesi({ supabase: sahtePanelIstemcisi(PANEL_OLCUM_VERISI), lang: 'tr', suzgec: 'hepsi', eylem })))
    await screen.findAllByText(/ORNEK-2026-001/)
    const dugme = screen.getAllByRole('button', { name: HAZIRLANIYOR })[0] as HTMLButtonElement
    expect(dugme.disabled).toBe(false)
    fireEvent.click(dugme)
    await screen.findByRole('dialog')
    fireEvent.change(screen.getByLabelText(new RegExp('^' + (T['sy.neden'] ?? ''))), { target: { value: ' Ödeme doğrulandı ' } })
    fireEvent.click(screen.getByRole('button', { name: T['sy.onayla'] }))
    await waitFor(() => expect(eylem).toHaveBeenCalledTimes(1))
    expect(eylem).toHaveBeenCalledWith(ILK_SIPARIS, 'processing', 'Ödeme doğrulandı', DAMGA)
  })
})
