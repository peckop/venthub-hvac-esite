import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { bugunGunu } from '@/lib/panel/teklifler/gorunum'
import { teklifMetniDilden } from '@/lib/panel/teklifler/metin'
import type { TeklifKaydi } from '@/lib/panel/teklifler/okuma'
import { OLCUM_SIMDI, olcumOkumasi } from '@/lib/panel/teklifler/olcum-ornek'
import type { AdayOkumasi, SorumluSonucu } from '@/lib/panel/teklifler/sorumlu-yazma'

import { TeklifListesi } from './teklif-listesi'

/**
 * Teklifler liste: "Sorumlu değiştir" toplu işlemi (STS-154, prototip teklifler-mantik.js 166): yetkili kullanıcıda toplu çubukta açık ve paneli açar; yetkisizde HİÇ çizilmez; yazma eylemi
 * verilmeyen yolda (ölçüm) kapalı çizilir. Ağ yok.
 */
const yenile = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: yenile, push: vi.fn() }) }))

const T = teklifMetniDilden('tr')
const K1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'

beforeEach(() => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1366 })
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 1100 })
})
afterEach(() => {
  cleanup()
  yenile.mockReset()
  Reflect.deleteProperty(HTMLElement.prototype, 'clientWidth')
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 })
  localStorage.clear()
})

const kayitlar = (): readonly TeklifKaydi[] => {
  const o = olcumOkumasi(false, true, false)
  return o.durum === 'tamam' ? o.teklifler : []
}

const adaylar = async (): Promise<AdayOkumasi> => ({ durum: 'tamam', adaylar: [{ id: K1, ad: 'Ali Kaya' }] })

function goster(sorumluEylemi?: { degistirebilir: boolean; ata: (t: readonly string[], k: string) => Promise<SorumluSonucu> }) {
  render(
    <TeklifListesi
      teklifler={kayitlar()}
      bugun={bugunGunu(OLCUM_SIMDI)}
      dil="tr"
      metin={T}
      kesildi={false}
      sinir={200}
      ilk={{ hizli: '', tarih: '', site: false }}
      maliyetYetkisi
      {...(sorumluEylemi === undefined ? {} : { sorumluEylemi: { adaylariGetir: adaylar, ...sorumluEylemi } })}
    />,
  )
  const ilk = screen.getAllByRole('checkbox').find((c) => c.getAttribute('aria-label') !== null && !/tümü|all/i.test(c.getAttribute('aria-label') ?? ''))
  if (ilk === undefined) throw new Error('satır onay kutusu yok')
  fireEvent.click(ilk)
}

const dugme = (): HTMLButtonElement | null => screen.queryByRole('button', { name: T['tk.sorumlu-degistir'] }) as HTMLButtonElement | null

describe('Sorumlu değiştir toplu işlemi', () => {
  it('yetkili: açık; basınca atama paneli seçili sayıyla açılır, Ata başarısında liste yenilenir ve ileti çıkar', async () => {
    const ata = vi.fn(async (): Promise<SorumluSonucu> => ({ ok: true, atanan: 1 }))
    goster({ degistirebilir: true, ata })
    const d = dugme()
    expect(d).not.toBeNull()
    expect(d?.disabled).toBe(false)
    fireEvent.click(d as HTMLButtonElement)
    expect((await screen.findAllByText(/^Seçili \d+ teklife aynı sorumlu atanır\.$/)).length).toBeGreaterThan(0)
    fireEvent.change(within(await screen.findByRole('dialog')).getByRole('combobox'), { target: { value: K1 } })
    fireEvent.click(screen.getByRole('button', { name: T['tkl.sorumlu-ata'] }))
    await waitFor(() => expect(yenile).toHaveBeenCalledTimes(1))
    expect(ata).toHaveBeenCalledTimes(1)
    expect(await screen.findByText(/^\d+ teklifin sorumlusu: Ali Kaya\.$/)).toBeTruthy()
  })

  it('yetkisiz: toplu işlem HİÇ çizilmez (prototip)', () => {
    goster({ degistirebilir: false, ata: async () => ({ ok: true, atanan: 0 }) })
    expect(dugme()).toBeNull()
  })

  it('yazma eylemi verilmeyen yol (ölçüm): kapalı çizilir', () => {
    goster()
    expect(dugme()?.disabled).toBe(true)
  })
})
