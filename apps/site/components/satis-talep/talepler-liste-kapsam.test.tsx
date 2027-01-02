import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DepoKapsamiBaglam } from '@/components/ds/listing/DepoKapsami'
import type { TalepKaydi } from '@/lib/satis-talep/liste'

import { ListeSayfasi } from '@/components/panel/liste'
import { talepMetniDilden } from '@/app/[lang]/(panel)/panel/talepler/metin-dilden'
import { TaleplerListe } from './talepler-liste'

/** ALT-476 B2 (TSR-299): durum tercihi, listenin yazdığı kapsamlı anahtardan okunur; kapsamsız eski anahtar kapsam varken görmezden gelinir. */
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn() }), usePathname: () => '/tr/panel/talepler' }))

const kayit = (ek: Partial<TalepKaydi>): TalepKaydi => ({
  id: 'a', no: 'AAAA', tur: 'teklif', kaynak: 'site', durum: 'alindi', ad: 'Birinci Kişi', eposta: null, telefon: null, firma: null, rol: null, kanallar: [], il: null,
  projeDurumu: null, zaman: null, projeAdi: null, not: null, ihtiyac: null, teknik: null, redNedeni: null, izin: false, olusturma: '2026-12-20T10:00:00Z', urunler: [], ...ek,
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

const pencereGenisligi = (w: number): void => {
  Object.defineProperty(window, 'innerWidth', { value: w, configurable: true, writable: true })
}

describe('TaleplerListe kalıp seçenekleri (TSR-304b)', () => {
  it('sütun genişlikleri jetondur (oran değil): ilk sütun esnek --tablo-ilk, Kaynak/Tarih orta, Ürün kısa, Durum rozet', () => {
    pencereGenisligi(1366)
    const { container } = ciz(null)
    const genislikler = Array.from(container.querySelectorAll('th')).map((th) => th.style.width)
    expect(genislikler).toEqual(expect.arrayContaining(['var(--tablo-ilk)', 'var(--sutun-orta)', 'var(--sutun-kisa)', 'var(--sutun-rozet)']))
    expect(genislikler.filter((g) => g === 'var(--sutun-orta)')).toHaveLength(2)
    expect(genislikler.some((g) => g.endsWith('%'))).toBe(false)
  })

  it('alt durum satırı kabuğun durum çubuğuna yazılır (durumKabukta); kabuk yoksa (bu testte) şerit listede çizilir ve prototip Talepler gibi YAZI kipindedir (durumGorunumu="yazi": zemin/çizgi yok, alt şerit akışa yükseklik katmaz)', () => {
    pencereGenisligi(1366)
    const { container } = ciz(null)
    const serit = container.querySelector('[data-liste-durum]') as HTMLElement
    expect(serit).toBeTruthy()
    expect(serit.dataset.gorunum).toBe('yazi')
  })

  it('araç satırı → tablo aralığı dardır (aracAraligi="dar": negatif 4 px, 20 → 16)', () => {
    pencereGenisligi(1366)
    const { container } = ciz(null)
    expect((container.querySelector('[data-liste-ust-satir]') as HTMLElement).style.marginBottom).toBe('calc(-1 * var(--bosluk-4))')
  })

  it('telefonSayi="yok": telefonda "N kayıt" yazısı çizilmez; masaüstünde durum yazısı kalır', () => {
    pencereGenisligi(375)
    ciz(null)
    expect(screen.queryByText('2 kayıt')).toBeNull()
    cleanup()
    pencereGenisligi(1366)
    const masa = ciz(null)
    expect((masa.container.querySelector('[data-liste-durum]') as HTMLElement).textContent).toBe('2 kayıt')
  })

  it('telefonda durum başlıkta da yazılmaz (durumYeri verilmez, kabuk içinde bile)', () => {
    pencereGenisligi(375)
    const { container } = render(
      <ListeSayfasi depoKapsami={null} baslik="Talepler">
        <TaleplerListe kayitlar={kayitlar} dil="tr" metin={talepMetniDilden('tr')} />
      </ListeSayfasi>,
    )
    expect(container.querySelector('[data-liste-durum-baslik]')).toBeNull()
    expect(screen.queryByText('2 kayıt')).toBeNull()
  })
})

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
