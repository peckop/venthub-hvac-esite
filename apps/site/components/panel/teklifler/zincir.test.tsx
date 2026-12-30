import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import type { DataTableHucre } from '@/components/ds/data/DataTable'
import { ZincirNoktalari } from '@/components/ds/data/ZincirNoktalari'
import type { ListeSutunu } from '@/components/panel/liste'
import { sozluk } from '@/i18n'
import { UI_DURUMLARI, type UiDurum } from '@/lib/panel/teklifler/durum'
import { teklifZinciri } from '@/lib/panel/teklifler/zincir'
import { teklifMetniDilden, YEREL_METINLER } from '@/lib/panel/teklifler/metin'
import { bugunGunu } from '@/lib/panel/teklifler/gorunum'
import type { TeklifKaydi } from '@/lib/panel/teklifler/okuma'
import { OLCUM_SIMDI } from '@/lib/panel/teklifler/olcum-ornek'

import { teklifSutunlari } from './tablo'

/**
 * Belge zinciri düğmesi (prototip Tablo, `span[data-dt-zincir][data-zincir-kip="b"]`): durum çipinin yanında beş nokta, yalnız "Gönderildi" ve "Kabul edildi" satırında.
 * Taslak, Siparişe döndü ve öteki durumlarda prototipte yoktur (Tasarım ölçümü, TSR-307). Saf tanımlar: ağ yok.
 */
afterEach(() => cleanup())

const T = sozluk('tr')
const SOZ: Readonly<Record<string, string>> = T
const YEREL: Readonly<Record<string, string>> = YEREL_METINLER.tr
const M = (a: string): string => YEREL[a] ?? SOZ[a] ?? ''
const bugun = bugunGunu(OLCUM_SIMDI)

const kayit = (durum: UiDurum, ek: Partial<TeklifKaydi> = {}): TeklifKaydi => ({
  id: `id-${durum}`,
  no: 'TK20260001',
  revizyon: 1,
  durum,
  kaynak: 'pdp',
  musteri: 'Örnek Firma A',
  para: 'TRY',
  vergisiz: 1000,
  genel: 1200,
  gecerlilik: '2027-06-30',
  gonderim: null,
  olusturma: '2026-12-20T10:00:00Z',
  siparisBagli: false,
  projeBagli: false,
  kalemler: [],
  maliyet: null,
  sorumlu: null,
  ...ek,
})

const durumSutunu = (): ListeSutunu<TeklifKaydi> => {
  const s = teklifSutunlari({ M, dil: 'tr', bugun }).find((x) => x.id === 'durum')
  if (s === undefined) throw new Error('durum sütunu yok')
  return s
}

type Zincir = NonNullable<React.ComponentProps<typeof ZincirNoktalari>['zincir']>
interface ZincirliHucre {
  readonly rozetler?: unknown
  zincir?: Zincir
  zAlt?: string
}

/** Durum hücresinin zincir alanı (DataTable çalışma anında okur; kalıp tipi bu alanı bildirmez). */
function zincirOku(t: TeklifKaydi): { zincir: Zincir | undefined; zAlt: string | undefined } {
  const h: DataTableHucre = durumSutunu().hucre(t, () => undefined)
  if (h === null || typeof h !== 'object' || !('rozetler' in h)) throw new Error('durum hücresi rozet hücresi değil')
  const z: ZincirliHucre = h
  return { zincir: z.zincir, zAlt: z.zAlt }
}

const ZINCIRLI: readonly UiDurum[] = ['gonderildi', 'kabul', 'siparise_dondu']

describe('durum hücresi: belge zinciri', () => {
  it.each(ZINCIRLI)('%s: beş adım, adlar ve durumlar prototipteki sırada', (d) => {
    const { zincir } = zincirOku(kayit(d))
    expect(zincir?.map((a) => a.ad)).toEqual(['Teklif', 'Müşteri siparişi', 'İrsaliye', 'Fatura', 'Tahsilat'])
    expect(zincir?.map((a) => a.durum)).toEqual(['tamam', 'sirada', 'bos', 'bos', 'bos'])
    expect(zincir?.map((a) => a.durumAd)).toEqual(['tamam', 'sırada', 'yok', 'yok', 'yok'])
  })

  it('zincirsiz durumlar: Taslak ve ölçülmeyen her durumda alan yok (Süresi doldu ölçüldü, aşağıda ayrı)', () => {
    const digerleri = UI_DURUMLARI.filter((d) => !ZINCIRLI.includes(d) && d !== 'suresi_doldu')
    expect(digerleri.length).toBeGreaterThan(0)
    for (const d of digerleri) {
      const { zincir, zAlt } = zincirOku(kayit(d))
      expect(zincir, d).toBeUndefined()
      expect(zAlt, d).toBeUndefined()
    }
    expect(digerleri).toContain('taslak')
    expect(digerleri).not.toContain('siparise_dondu')
    expect(digerleri).not.toContain('suresi_doldu')
  })

  it('ipucu yazısı: "Sıradaki: Müşteri siparişi"', () => {
    expect(zincirOku(kayit('gonderildi')).zAlt).toBe('Sıradaki: Müşteri siparişi')
  })

  it('siparişe dönmüş ve siparişe bağı okunan teklifte Müşteri siparişi halkası da geçilmiştir; sıradaki İrsaliye; sipariş halkasına numara yazılmaz', () => {
    const { zincir, zAlt } = zincirOku(kayit('siparise_dondu', { siparisBagli: true }))
    expect(zincir?.map((a) => a.durum)).toEqual(['tamam', 'tamam', 'sirada', 'bos', 'bos'])
    expect(zAlt).toBe('Sıradaki: İrsaliye')
    expect(zincir?.[1]?.belgeler).toEqual([])
  })

  it('siparişe bağı yoksa ya da başka durumda bağ olsa bile Müşteri siparişi sırada kalır', () => {
    expect(zincirOku(kayit('siparise_dondu', { siparisBagli: false })).zincir?.map((a) => a.durum)).toEqual(['tamam', 'sirada', 'bos', 'bos', 'bos'])
    expect(zincirOku(kayit('kabul', { siparisBagli: true })).zincir?.map((a) => a.durum)).toEqual(['tamam', 'sirada', 'bos', 'bos', 'bos'])
  })

  it('Teklif adımının belgesi kaydın kendisidir (numara, tarih, tutar, durum); öteki adımda belge ve başlatma yok', () => {
    const { zincir } = zincirOku(kayit('kabul'))
    const teklif = zincir?.[0]?.belgeler?.[0]
    expect(zincir?.[0]?.belgeler).toHaveLength(1)
    expect(teklif?.no).toBe('TK20260001')
    expect(teklif?.tarih).toBe('20.12.2026')
    expect(teklif?.durumAd).toBe('Kabul edildi')
    expect(teklif?.tutar).not.toBe('')
    expect(teklif?.bu).toBe(true)
    for (const a of (zincir ?? []).slice(1)) {
      expect(a.belgeler ?? [], a.ad).toHaveLength(0)
      expect(a.baslat ?? null, a.ad).toBeNull()
      expect(a.bekleAd, a.ad).toBe('Henüz belge yok')
    }
  })

  it('numarasız teklifte belge adı "Teklif"; tutar bilinmiyorsa tutar boş', () => {
    const teklif = zincirOku(kayit('gonderildi', { no: null, genel: null })).zincir?.[0]?.belgeler?.[0]
    expect(teklif?.no).toBe('Teklif')
    expect(teklif?.tutar).toBe('')
  })
})

describe('zincir düğmesi (DS ZincirNoktalari, kip b)', () => {
  function ciz(d: UiDurum): HTMLElement {
    const { zincir } = zincirOku(kayit(d))
    if (zincir === undefined) throw new Error('zincir yok')
    render(<ZincirNoktalari zincir={zincir} />)
    const dugme = screen.getByRole('button')
    return dugme
  }

  it.each(ZINCIRLI)('%s: aria-label ve menü anlamı prototipteki gibi', (d) => {
    const dugme = ciz(d)
    expect(dugme.getAttribute('aria-label')).toBe('Teklif: tamam · Müşteri siparişi: sırada · İrsaliye: yok · Fatura: yok · Tahsilat: yok · belgeleri göster')
    expect(dugme.getAttribute('aria-haspopup')).toBe('menu')
    expect(dugme.closest('[data-dt-zincir]')?.getAttribute('data-zincir-kip')).toBe('b')
    expect(dugme.querySelectorAll('span[aria-hidden="true"]')).toHaveLength(6) // basma alanı + beş nokta
  })

  it('basınca beş satırlı menü açılır: Teklif satırı açık, dört satır kapalı ("Henüz belge yok")', () => {
    const dugme = ciz('gonderildi')
    fireEvent.click(dugme)
    const satirlar = screen.getAllByRole('menuitem')
    expect(satirlar).toHaveLength(5)
    expect(satirlar.map((s) => s.hasAttribute('disabled') || s.getAttribute('aria-disabled') === 'true')).toEqual([false, true, true, true, true])
    expect(screen.getAllByText('Henüz belge yok')).toHaveLength(4)
  })
})

// STS-156: prototip (yayındaki PanelTeklifler.dc, Playwright ölçümü) süresi dolan satırda zinciri çizer: Teklif halkası "sırada" (kesinleşmiş sayılmaz, belge.js KES.teklif), ötekiler "yok".
describe('süresi dolan teklifte belge zinciri (STS-156, prototip ölçüldü)', () => {
  it('beş adım: Teklif sırada, dört halka yok; ipucu "Sıradaki: Teklif"', () => {
    const { zincir, zAlt } = zincirOku(kayit('suresi_doldu'))
    expect(zincir?.map((a) => a.ad)).toEqual(['Teklif', 'Müşteri siparişi', 'İrsaliye', 'Fatura', 'Tahsilat'])
    expect(zincir?.map((a) => a.durum)).toEqual(['sirada', 'bos', 'bos', 'bos', 'bos'])
    expect(zAlt).toBe('Sıradaki: Teklif')
  })

  it('düğme: prototipin aria-label metni birebir ("Teklif: sırada · Müşteri siparişi: yok · İrsaliye: yok · Fatura: yok · Tahsilat: yok · belgeleri göster"), basma alanı + beş nokta', () => {
    const { zincir } = zincirOku(kayit('suresi_doldu'))
    if (zincir === undefined) throw new Error('zincir yok')
    render(<ZincirNoktalari zincir={zincir} />)
    const dugme = screen.getByRole('button')
    expect(dugme.getAttribute('aria-label')).toBe('Teklif: sırada · Müşteri siparişi: yok · İrsaliye: yok · Fatura: yok · Tahsilat: yok · belgeleri göster')
    expect(dugme.querySelectorAll('span[aria-hidden="true"]')).toHaveLength(6)
  })

  it('EN: düğmenin adında Türkçe kalmaz ("show documents"); metin verilmezse son parça hiç yazılmaz (Türkçe varsayılan yok)', () => {
    const en = teklifMetniDilden('en')
    const z = teklifZinciri('suresi_doldu', { id: 'k1', no: 'T-1', tarih: '01.01.2026', tutar: '1' }, (a) => en[a] ?? '')
    if (z === null) throw new Error('zincir yok')
    render(<ZincirNoktalari zincir={z.zincir} />)
    const ad = screen.getByRole('button').getAttribute('aria-label') ?? ''
    expect(ad.endsWith(' · show documents')).toBe(true)
    expect(ad).not.toContain('göster')
    cleanup()
    render(<ZincirNoktalari zincir={z.zincir.map((a) => ({ ...a, belgeleriGosterAd: undefined }))} />)
    expect(screen.getByRole('button').getAttribute('aria-label')).not.toContain('show documents')
  })

  it('siparişe bağı olsa da süresi dolan teklifte Müşteri siparişi halkası geçilmez (yalnız siparişe dönen teklif geçer)', () => {
    expect(zincirOku(kayit('suresi_doldu', { siparisBagli: true })).zincir?.map((a) => a.durum)).toEqual(['sirada', 'bos', 'bos', 'bos', 'bos'])
  })
})
