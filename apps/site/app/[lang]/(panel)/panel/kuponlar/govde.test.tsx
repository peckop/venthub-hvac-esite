import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { sozluk } from '@/i18n'
import { PANEL_OLCUM_VERISI } from '@/lib/panel-olcum/ornek-veri'
import { sahtePanelIstemcisi } from '@/lib/panel-olcum/sahte-istemci'
import type { KuponSonucu } from '@/lib/panel/kuponlar/yazma'
import type { IslemSonucu } from '@/lib/panel/yazma-ortak/yazma-tipleri'
import { KuponlarGovdesi } from './govde'

/** Kupon ekranı GÖVDESİ (STS-115): ölçüm yolunun kullandığı sahte istemciyle çizilir; eylem verilmezse yazma düğmeleri devre dışıdır ve hiçbir yazma çağrısı yapılmaz. */
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
afterEach(() => cleanup())

async function coz(dugum: ReactNode): Promise<ReactNode> {
  if (!isValidElement(dugum)) return dugum
  const el = dugum as ReactElement<{ children?: ReactNode }>
  if (typeof el.type === 'function' && el.type.constructor.name === 'AsyncFunction') return coz(await (el.type as (p: unknown) => Promise<ReactNode>)(el.props))
  const cocuklar = await Promise.all(Children.toArray(el.props.children).map(coz))
  return cloneElement(el, undefined, ...cocuklar)
}

/** Yeniden eskiye sıralı listede ilk etkin kupon (ORNEKSABIT). */
const ILK_ETKIN_KUPON = '00000000-0000-4000-8000-000000000702'
const DAMGA = '2026-12-20T09:00:00.123456+00:00'
const T = sozluk('tr')

describe('KuponlarGovdesi', () => {
  it('eylem yoksa (ölçüm yolu): örnek kupon görünür; "+ Yeni kupon", Kaydet ve Durdur devre dışı; hiçbir RPC çağrılmaz', async () => {
    const istemci = sahtePanelIstemcisi(PANEL_OLCUM_VERISI)
    const rpc = vi.spyOn(istemci, 'rpc')
    render(await coz(KuponlarGovdesi({ supabase: istemci, lang: 'tr', suzgec: 'hepsi', secili: null })))
    expect((await screen.findAllByText(/ORNEK10/)).length).toBeGreaterThan(0)
    for (const ad of [T['sy.yeni-kupon'], T['es.kaydet'], T['t.durdur']]) {
      const dugmeler = screen.getAllByRole('button', { name: ad }) as HTMLButtonElement[]
      expect(dugmeler.length, ad).toBeGreaterThan(0)
      for (const d of dugmeler) expect(d.disabled, ad).toBe(true)
    }
    fireEvent.click(screen.getByRole('button', { name: T['sy.yeni-kupon'] }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(rpc).not.toHaveBeenCalled()
  })

  it('eylemler verilince Durdur çalışır: kupon kimliği, etkin=false, kırpılmış neden ve okunan damga aynen gider', async () => {
    const durdur = vi.fn(async (): Promise<IslemSonucu> => ({ ok: true, guncelleme: DAMGA }))
    const olustur = vi.fn(async (): Promise<KuponSonucu> => ({ ok: true, guncelleme: DAMGA }))
    render(await coz(KuponlarGovdesi({ supabase: sahtePanelIstemcisi(PANEL_OLCUM_VERISI), lang: 'tr', suzgec: 'hepsi', secili: null, eylemler: { olustur, durdur } })))
    await screen.findAllByText(/ORNEK10/)
    expect((screen.getByRole('button', { name: T['sy.yeni-kupon'] }) as HTMLButtonElement).disabled).toBe(false)
    const dugme = screen.getAllByRole('button', { name: T['t.durdur'] })[0] as HTMLButtonElement
    expect(dugme.disabled).toBe(false)
    fireEvent.click(dugme)
    await screen.findByRole('dialog')
    fireEvent.change(screen.getByLabelText(new RegExp('^' + (T['sy.neden'] ?? ''))), { target: { value: ' Kampanya bitti ' } })
    fireEvent.click(screen.getByRole('button', { name: T['sy.onayla'] }))
    await waitFor(() => expect(durdur).toHaveBeenCalledTimes(1))
    expect(durdur).toHaveBeenCalledWith(ILK_ETKIN_KUPON, false, 'Kampanya bitti', DAMGA)
    expect(olustur).not.toHaveBeenCalled()
  })
})
