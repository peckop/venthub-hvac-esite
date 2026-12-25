import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { sozluk } from '@/i18n'
import { PANEL_OLCUM_VERISI } from '@/lib/panel-olcum/ornek-veri'
import { sahtePanelIstemcisi } from '@/lib/panel-olcum/sahte-istemci'
import type { IslemSonucu } from '@/lib/panel/yazma-ortak/yazma-tipleri'
import { IadelerGovdesi } from './govde'
import { EYLEM_ANAHTARI, iadeMetniDilden, kodMetni } from './metin-dilden'

/** İade ekranı GÖVDESİ (STS-115): ölçüm yolunun kullandığı sahte istemciyle çizilir; eylem verilmezse geçiş düğmeleri devre dışıdır ve hiçbir yazma çağrısı yapılmaz. */
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
afterEach(() => cleanup())

async function coz(dugum: ReactNode): Promise<ReactNode> {
  if (!isValidElement(dugum)) return dugum
  const el = dugum as ReactElement<{ children?: ReactNode }>
  if (typeof el.type === 'function' && el.type.constructor.name === 'AsyncFunction') return coz(await (el.type as (p: unknown) => Promise<ReactNode>)(el.props))
  const cocuklar = await Promise.all(Children.toArray(el.props.children).map(coz))
  return cloneElement(el, undefined, ...cocuklar)
}

const ILK_IADE = '00000000-0000-4000-8000-000000000601'
const DAMGA = '2026-12-20T09:00:00.123456+00:00'
const T = sozluk('tr')
const ONAYLA = kodMetni(iadeMetniDilden('tr'), EYLEM_ANAHTARI, 'approved')

describe('IadelerGovdesi', () => {
  it('eylem yoksa (ölçüm yolu): örnek iade görünür, geçiş düğmeleri devre dışı, yazma RPC sıfır (yalnız okuma işlevi çağrılır)', async () => {
    const istemci = sahtePanelIstemcisi(PANEL_OLCUM_VERISI)
    const rpc = vi.spyOn(istemci, 'rpc')
    render(await coz(IadelerGovdesi({ supabase: istemci, lang: 'tr', suzgec: 'hepsi' })))
    expect((await screen.findAllByText(/ORNEK-2026-001/)).length).toBeGreaterThan(0)
    const dugme = screen.getAllByRole('button', { name: ONAYLA })[0] as HTMLButtonElement
    expect(dugme.disabled).toBe(true)
    fireEvent.click(dugme)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(rpc.mock.calls.map((c) => c[0])).toEqual(['admin_iade_listesi'])
  })

  it('eylem verilince onay çalışır: iade kimliği, hedef, kırpılmış neden ve okunan damga aynen gider', async () => {
    const eylem = vi.fn(async (): Promise<IslemSonucu> => ({ ok: true, guncelleme: DAMGA }))
    render(await coz(IadelerGovdesi({ supabase: sahtePanelIstemcisi(PANEL_OLCUM_VERISI), lang: 'tr', suzgec: 'hepsi', eylem })))
    await screen.findAllByText(/ORNEK-2026-001/)
    const dugme = screen.getAllByRole('button', { name: ONAYLA })[0] as HTMLButtonElement
    expect(dugme.disabled).toBe(false)
    fireEvent.click(dugme)
    await screen.findByRole('dialog')
    fireEvent.change(screen.getByLabelText(new RegExp('^' + (T['sy.neden'] ?? ''))), { target: { value: ' Ürün iadesi uygun ' } })
    fireEvent.click(screen.getByRole('button', { name: T['sy.onayla'] }))
    await waitFor(() => expect(eylem).toHaveBeenCalledTimes(1))
    expect(eylem).toHaveBeenCalledWith(ILK_IADE, 'approved', 'Ürün iadesi uygun', DAMGA)
  })
})
