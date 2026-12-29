import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { sozluk } from '@/i18n'
import { bugunGunu } from '@/lib/panel/teklifler/gorunum'
import { teklifMetniDilden } from '@/lib/panel/teklifler/metin'
import type { TeklifKaydi } from '@/lib/panel/teklifler/okuma'
import { OLCUM_SIMDI, olcumOkumasi } from '@/lib/panel/teklifler/olcum-ornek'

import { TeklifListesi } from './teklif-listesi'

/**
 * Teklifler liste ekranı: prototip ile kod farkları (STS-141, #3960): görünüm seçici simgeleri, Durumlar bloğu sayıları (hızlı görünümden önce), Pano ve durum payı çubuğunun
 * aramaya uyması, sıralama düğmeleri. Örnek veri 12 tekliftir (durum dağılımı: taslak 4, gönderildi 4, kabul 1, siparişe döndü 1, reddedildi 1, iptal 1; açık = 9).
 */
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }))

const T = sozluk('tr')

beforeEach(() => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1366 })
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 1100 })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  Reflect.deleteProperty(HTMLElement.prototype, 'clientWidth')
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 })
  localStorage.clear()
  window.history.replaceState(null, '', window.location.pathname)
})

const ornek = (): readonly TeklifKaydi[] => {
  const o = olcumOkumasi(false)
  return o.durum === 'tamam' ? o.teklifler : []
}
const goster = (hizli: '' | 'acik', ek: { simgeler?: { tablo: string; kart: string; pano: string; takvim: string } } = {}) =>
  render(
    <TeklifListesi
      teklifler={ornek()}
      bugun={bugunGunu(OLCUM_SIMDI)}
      dil="tr"
      metin={teklifMetniDilden('tr')}
      kesildi={false}
      sinir={200}
      ilk={{ hizli, tarih: '', site: false }}
      maliyetYetkisi
      {...(ek.simgeler === undefined ? {} : { gorunumSimgeleri: ek.simgeler })}
    />,
  )

/** Sol raydaki bloğun öğe sayıları (`ad → sayı`). */
function rayBlogu(ad: string): Record<string, string> {
  const blok = screen.getAllByRole('region', { name: ad })[0] ?? null
  if (blok === null) throw new Error(`ray bloğu yok: ${ad}`)
  const sonuc: Record<string, string> = {}
  for (const oge of within(blok).getAllByRole('button')) sonuc[oge.querySelector('.vh-rail-ad')?.textContent ?? ''] = oge.querySelector('.vh-rail-n')?.textContent ?? ''
  return sonuc
}

describe('Durumlar bloğu sayıları hızlı görünümden önce alınır (prototip `sDur`, M:55)', () => {
  it('"Açık" seçiliyken de bütün durumların sayısı görünür: reddedilen ve iptal 1, bütün durumlar 12 (açık 9 değil)', () => {
    goster('acik')
    const durumlar = rayBlogu(T['tk.tt-durumlar'] ?? '')
    expect(durumlar[T['pj.tum-durumlar'] ?? '']).toBe('12')
    expect(durumlar[T['bl.d-kayip'] ?? '']).toBe('1')
    expect(durumlar[T['bl.d-iptal'] ?? '']).toBe('1')
    expect(durumlar[T['bl.d-taslak'] ?? '']).toBe('4')
    // Görünümler bloğu ise hızlı görünümün kendi sayısını söyler: açık 9.
    expect(rayBlogu(T['tk.tt-gorunumler'] ?? '')[T['tk.hz-acik'] ?? '']).toBe('9')
  })

  it('arama dahil edilir: aranan metne uymayan durumlar ray sayılarında 0 olur (prototip `Lq` arama sonrası)', async () => {
    goster('')
    // TK20260004 örnek verideki tek teklifin numarasıdır (4. kayıt, gönderildi).
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'TK20260004' } })
    await waitFor(() => expect(rayBlogu(T['tk.tt-durumlar'] ?? '')[T['pj.tum-durumlar'] ?? '']).toBe('1'))
    const durumlar = rayBlogu(T['tk.tt-durumlar'] ?? '')
    expect(durumlar[T['bl.d-gonderildi'] ?? '']).toBe('1')
    expect(durumlar[T['bl.d-taslak'] ?? '']).toBe('0')
    expect(durumlar[T['bl.d-kayip'] ?? '']).toBe('0')
  })
})

describe('Pano ve durum payı çubuğu aramayı da uygular (prototip `L` = hızlı + durum + arama)', () => {
  const payDurumlari = (): string[] => [...document.querySelectorAll('[data-pano-pay] span')].map((s) => s.getAttribute('data-durum') ?? '')

  it('durum payı çubuğu: aramasız dört açık durum, bir numara aramasında yalnız o teklifin durumu', async () => {
    goster('')
    expect(payDurumlari()).toEqual(['taslak', 'gonderildi', 'kabul', 'siparise_dondu'])
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'TK20260004' } })
    await waitFor(() => expect(payDurumlari()).toEqual(['gonderildi']))
  })

  it('Pano kartları aramaya uyar: aramasız 10 açık sütun kartı (reddedilen ve iptal sağdaki kapalı şeritte), numara aramasında 1', async () => {
    goster('')
    fireEvent.click(screen.getByRole('tab', { name: T['tk.gor-pano'] ?? '' }))
    expect(document.querySelectorAll('.vh-pano-kart').length).toBe(10)
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'TK20260004' } })
    await waitFor(() => expect(document.querySelectorAll('.vh-pano-kart').length).toBe(1))
  })
})

describe('görünüm seçici simgeleri ve sıralama düğmeleri', () => {
  it('Tablo ve Kart seçenekleri de simge adresi alır (Pano ve Takvim gibi); simge verilmezse hiçbiri simge taşımaz', () => {
    goster('', { simgeler: { tablo: '/t.svg', kart: '/k.svg', pano: '/p.svg', takvim: '/c.svg' } })
    const html = document.body.innerHTML
    for (const a of ['/t.svg', '/k.svg', '/p.svg', '/c.svg']) expect(html, a).toContain(a)
    cleanup()
    goster('')
    for (const a of ['/t.svg', '/k.svg', '/p.svg', '/c.svg']) expect(document.body.innerHTML, a).not.toContain(a)
  })

  it('başlıkta yalnız Müşteri ve Tutar sıralama düğmesidir; Durum, No ve Tarih düz yazı', () => {
    goster('')
    const baslik = [...document.querySelectorAll('thead th')].filter((th) => th.querySelector('button') !== null).map((th) => th.textContent?.replace(/[↑↓\s]+$/, '').trim())
    expect(baslik).toEqual([T['pj.t-cari'], T['pj.t-tutar']])
  })
})
