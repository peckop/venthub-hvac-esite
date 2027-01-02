import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BantArama } from './bant-arama'
import { bantAyariDilden } from './dilden-metin'

vi.mock('next/navigation', () => ({ usePathname: () => '/tr/arama' }))

const METIN = bantAyariDilden('tr').metin
const YANIT = { tur: null, urunler: [], modeller: [] }

beforeEach(() => {
  vi.useFakeTimers()
  window.history.replaceState(null, '', '/tr/arama?q=jet')
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
})

/** Başlıkta BantArama iki kez kurulur (telefon ve masaüstü, site-ust-bant.tsx); burada da ikisi birlikte. */
function ikiOrnek() {
  return (
    <>
      <BantArama adres="/tr/arama" metin={METIN} dil="TR" mobil />
      <BantArama adres="/tr/arama" metin={METIN} dil="TR" />
    </>
  )
}

describe('BantArama: arama sayfasında ?q ile açılış (OPS #3182)', () => {
  it('kutu adres sorgusuyla dolar, ama kutu kapalıyken öneri ucu ÇAĞRILMAZ (iki örnek kurulu olsa da)', async () => {
    const fetchSahte = vi.fn(async (adres: string) => ({ ok: adres.length > 0, json: async () => YANIT }))
    vi.stubGlobal('fetch', fetchSahte)
    render(ikiOrnek())
    expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('jet')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000)
    })
    expect(fetchSahte).not.toHaveBeenCalled()
  })

  it('kutu açılıp yazılınca uç bir kez çağrılır', async () => {
    const fetchSahte = vi.fn(async (adres: string) => ({ ok: adres.length > 0, json: async () => YANIT }))
    vi.stubGlobal('fetch', fetchSahte)
    render(ikiOrnek())
    const kutu = screen.getByRole('searchbox')
    fireEvent.focus(kutu)
    fireEvent.change(kutu, { target: { value: 'jetfan' } })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600)
    })
    expect(fetchSahte).toHaveBeenCalledTimes(1)
    expect(String(fetchSahte.mock.calls[0]?.[0])).toBe('/api/arama/oneri?q=jetfan&lang=tr')
  })
})
