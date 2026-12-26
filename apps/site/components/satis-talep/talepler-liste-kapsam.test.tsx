import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DepoKapsamiBaglam } from '@/components/ds/listing/DepoKapsami'
import type { TalepKaydi } from '@/lib/satis-talep/liste'

import { talepMetniDilden } from '@/app/[lang]/(panel)/panel/talepler/metin-dilden'
import { TaleplerListe } from './talepler-liste'

/** ALT-476 B2 (TSR-299): durum tercihi, listenin yazdığı kapsamlı anahtardan okunur; kapsamsız eski anahtar kapsam varken görmezden gelinir. */
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn() }), usePathname: () => '/tr/panel/talepler' }))

const kayit = (ek: Partial<TalepKaydi>): TalepKaydi => ({
  id: 'a', no: 'AAAA', tur: 'teklif', kaynak: 'site', durum: 'alindi', ad: 'Birinci Kişi', eposta: null, telefon: null, firma: null, rol: null, kanallar: [], il: null,
  projeDurumu: null, zaman: null, projeAdi: null, not: null, ihtiyac: null, teknik: null, redNedeni: null, olusturma: '2026-12-20T10:00:00Z', urunler: [], ...ek,
})
const kayitlar = [kayit({}), kayit({ id: 'b', no: 'BBBB', ad: 'İkinci Kişi', durum: 'reddedildi' })]

const ciz = (kapsam: string | null) =>
  render(
    <DepoKapsamiBaglam.Provider value={kapsam}>
      <TaleplerListe kayitlar={kayitlar} dil="tr" metin={talepMetniDilden('tr')} />
    </DepoKapsamiBaglam.Provider>,
  )

beforeEach(() => {
  localStorage.clear()
  window.history.replaceState(null, '', '/tr/panel/talepler')
})
afterEach(cleanup)

describe('TaleplerListe durum tercihi kapsamı', () => {
  it('kapsam varken kapsamlı anahtardaki tercih açılır', async () => {
    localStorage.setItem('vh-talep-durum@k.u', 'reddedildi')
    ciz('k.u')
    await waitFor(() => expect(screen.queryByText('Birinci Kişi')).toBeNull())
    expect(screen.getByText('İkinci Kişi')).toBeTruthy()
  })

  it('kapsam varken kapsamsız eski anahtardaki tercih okunmaz ("Hepsi" açılır, OPS #3933)', async () => {
    localStorage.setItem('vh-talep-durum', 'reddedildi')
    ciz('k.u')
    expect(await screen.findByText('Birinci Kişi')).toBeTruthy()
    expect(screen.getByText('İkinci Kişi')).toBeTruthy()
  })

  it('kapsam yokken eski anahtar okunur (ekran henüz kapsam bağlamadıysa tercih kaybolmaz)', async () => {
    localStorage.setItem('vh-talep-durum', 'reddedildi')
    ciz(null)
    await waitFor(() => expect(screen.queryByText('Birinci Kişi')).toBeNull())
    expect(screen.getByText('İkinci Kişi')).toBeTruthy()
  })
})
