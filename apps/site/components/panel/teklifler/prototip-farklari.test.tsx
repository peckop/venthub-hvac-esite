import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { sozluk } from '@/i18n'
import { bugunGunu, type HizliKimlik } from '@/lib/panel/teklifler/gorunum'
import { teklifMetniDilden } from '@/lib/panel/teklifler/metin'
import type { TeklifKaydi } from '@/lib/panel/teklifler/okuma'
import { OLCUM_BENIM_SAYISI, OLCUM_SIMDI, olcumOkumasi } from '@/lib/panel/teklifler/olcum-ornek'

import { type OlcumAyari, TeklifListesi } from './teklif-listesi'

/**
 * Teklifler liste: şablon (prototip) ile kod farkları, ikinci tur (STS-141): sol rayda "Benim", Sorumlu bloğu veri yokken, "Onay bekliyor" sayacı (gerçek veri "Henüz açık değil",
 * ölçüm örneği "0 / Bekleyen yok"), durum payı çubuğunun tutarsız kayıtla çizilmesi. Ağ yok.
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

const ornek = (zor = false): readonly TeklifKaydi[] => {
  const o = olcumOkumasi(false, true, zor)
  return o.durum === 'tamam' ? o.teklifler : []
}
const gercekKayitlar = (): readonly TeklifKaydi[] => ornek().map((t) => ({ ...t, sorumlu: null }))

const goster = (teklifler: readonly TeklifKaydi[], olcum?: OlcumAyari, sorumluOkunamadi = false, hizli: HizliKimlik = '') =>
  render(
    <TeklifListesi
      teklifler={teklifler}
      bugun={bugunGunu(OLCUM_SIMDI)}
      dil="tr"
      metin={teklifMetniDilden('tr')}
      kesildi={false}
      sinir={200}
      ilk={{ hizli, tarih: '', site: false }}
      maliyetYetkisi
      sorumluOkunamadi={sorumluOkunamadi}
      {...(olcum === undefined ? {} : { olcum })}
    />,
  )

const blok = (ad: string): HTMLElement => {
  const b = screen.getAllByRole('region', { name: ad })[0]
  if (b === undefined) throw new Error(`ray bloğu yok: ${ad}`)
  return b
}
const ogeler = (ad: string): Array<{ ad: string; n: string; kapali: boolean; ipucu: string | null }> =>
  within(blok(ad))
    .getAllByRole('button')
    .map((o) => ({ ad: o.querySelector('.vh-rail-ad')?.textContent ?? '', n: o.querySelector('.vh-rail-n')?.textContent ?? '', kapali: (o as HTMLButtonElement).disabled, ipucu: o.getAttribute('title') }))

describe('sol ray: "Benim" Açık teklif\'in hemen altında, sorumlu verisiyle çalışır (STS-154)', () => {
  const benimOge = () => ogeler(T['tk.tt-gorunumler'] ?? '').find((o) => o.ad === T['tk.hz-benim'])
  const sorumluluYap = (kimler: ReadonlyArray<{ ad: string; ben: boolean } | null>): TeklifKaydi[] => gercekKayitlar().map((t, i) => ({ ...t, sorumlu: kimler[i] ?? null }))

  it('sorumlusuz gerçek veri: Benim yerinde, sayı "0", basılabilir ve "Henüz açık değil" ipucu YOK (kapı yalnız sorumlu için kalktı)', () => {
    goster(gercekKayitlar())
    const adlar = ogeler(T['tk.tt-gorunumler'] ?? '').map((o) => o.ad)
    expect(adlar.slice(0, 3)).toEqual([T['tk.hz-tumu'], T['tk.hz-acik'], T['tk.hz-benim']])
    expect(benimOge()).toEqual({ ad: T['tk.hz-benim'], n: '0', kapali: false, ipucu: null })
  })

  it('sorumlusu oturumdaki kullanıcı olan kayıtlar sayılır (ben bayrağı); başkasının ve sorumlusuz kayıt sayılmaz', () => {
    goster(sorumluluYap([{ ad: 'Ben Kişi', ben: true }, { ad: 'Ben Kişi', ben: true }, { ad: 'Başka Kişi', ben: false }]))
    expect(benimOge()?.n).toBe('2')
    expect(benimOge()?.kapali).toBe(false)
  })

  it("Benim'e basınca yalnız sorumlusu ben olan satırlar kalır (alt toplam satırı süzülen kümeyi söyler)", () => {
    const kayitlar = sorumluluYap([{ ad: 'Ben Kişi', ben: true }, { ad: 'Başka Kişi', ben: false }])
    goster(kayitlar)
    fireEvent.click(within(blok(T['tk.tt-gorunumler'] ?? '')).getByRole('button', { name: new RegExp(T['tk.hz-benim'] ?? '') }))
    expect(document.body.textContent).toContain((T['tk.tt-gosterilen'] ?? '').replace('{n}', String(kayitlar.length)).replace('{m}', '1'))
  })

  it('sorumlu okuması düştüyse Benim "–" ve kapalıdır ("0" yalanı yok); Açık gibi öteki görünümler çalışır', () => {
    goster(gercekKayitlar(), undefined, true)
    expect(benimOge()).toMatchObject({ n: '–', kapali: true })
    expect(ogeler(T['tk.tt-gorunumler'] ?? '').find((o) => o.ad === T['tk.hz-acik'])?.kapali).toBe(false)
  })

  it('?hz=benim açıkken sorumlu okuması düşmüşse boşalan liste "okunamadı" der; "0 kayıt" ya da genel boş süzgeç metni DEĞİL (TR ve EN)', () => {
    for (const dil of ['tr', 'en'] as const) {
      const yerel = teklifMetniDilden(dil)
      render(
        <TeklifListesi
          teklifler={gercekKayitlar()}
          bugun={bugunGunu(OLCUM_SIMDI)}
          dil={dil}
          metin={yerel}
          kesildi={false}
          sinir={200}
          ilk={{ hizli: 'benim', tarih: '', site: false }}
          maliyetYetkisi
          sorumluOkunamadi
        />,
      )
      const metin = yerel['tkl.sorumlu-okunamadi'] ?? ''
      expect(metin).not.toBe('')
      expect(screen.getAllByText(metin).length).toBeGreaterThan(0)
      expect(screen.queryByText(yerel['tk.liste-bos-suzgec'] ?? '')).toBeNull()
      cleanup()
    }
  })

  it('okuma düşmediyse (sorumlusuz gerçek veri) ?hz=benim boşken genel "süzgece uyan yok" metni görünür, okunamadı metni DEĞİL', () => {
    goster(gercekKayitlar(), undefined, false, 'benim')
    expect(screen.queryByText(teklifMetniDilden('tr')['tkl.sorumlu-okunamadi'] ?? '')).toBeNull()
  })

  it('ölçüm örneği: Benim prototipin sayısını (12) taşır ve basılabilir', () => {
    goster(ornek(), { benim: OLCUM_BENIM_SAYISI })
    expect(OLCUM_BENIM_SAYISI).toBe(12)
    expect(benimOge()?.n).toBe('12')
    expect(benimOge()?.kapali).toBe(false)
  })
})

describe('sol ray: "Onay bekliyor" kapalı, sayısı veri yokken "–"', () => {
  it('gerçek veri: sayı "–" (boş bırakılmaz), kapalı ve "Henüz açık değil" ipucu', () => {
    goster(gercekKayitlar())
    const onay = ogeler(T['tk.tt-gorunumler'] ?? '').find((o) => o.ad === T['tk.hz-onay'])
    expect(onay).toEqual({ ad: T['tk.hz-onay'], n: '–', kapali: true, ipucu: T['pu.henuz-acik-degil'] })
  })

  it('ölçüm örneği: prototipin "0" değeri yazılır', () => {
    goster(ornek(), { benim: OLCUM_BENIM_SAYISI })
    const onay = ogeler(T['tk.tt-gorunumler'] ?? '').find((o) => o.ad === T['tk.hz-onay'])
    expect(onay?.n).toBe('0')
  })
})

describe('sol ray: Sorumlu bloğu veri yokken de şablondaki yerinde çizilir', () => {
  it('sorumlusuz gerçek veri: blok Tarih\'ten önce, "Tümü" + "–" kapalı öğe; değer uydurulmaz', () => {
    goster(gercekKayitlar())
    const basliklar = [...document.querySelectorAll('h3.vh-rail-baslik')].map((h) => h.textContent)
    expect(basliklar).toEqual([T['tk.tt-gorunumler'], T['tk.tt-durumlar'], T['tk.tt-kar-aralik'], T['pj.t-sorumlu'], T['tk.tt-tarih']])
    const s = ogeler(T['pj.t-sorumlu'] ?? '')
    expect(s.map((o) => o.ad)).toEqual([T['tk.tt-tumu'], '–'])
    expect(s[1]).toMatchObject({ n: '–', kapali: true })
  })

  it('sorumlu verisi varken (ölçüm örneği) gerçek sorumlular listelenir, "–" öğesi çizilmez', () => {
    goster(ornek())
    const s = ogeler(T['pj.t-sorumlu'] ?? '')
    expect(s.map((o) => o.ad)).toEqual([T['tk.tt-tumu'], 'Ali Kaya', 'Elif Yıldız', 'Mehmet Demir'])
  })
})

describe('sayaç "Onay bekliyor"', () => {
  const sayac = (): HTMLElement => {
    const s = document.querySelector<HTMLElement>('[data-sayac="onay"]')
    if (s === null) throw new Error('sayaç yok')
    return s
  }

  it('gerçek veri: "—" ve "Henüz açık değil" (iç onay kaydı yok), kapalı', () => {
    goster(gercekKayitlar())
    expect(sayac().querySelector('b')?.textContent).toBe('—')
    expect(sayac().textContent).toContain(T['pu.henuz-acik-degil'])
    expect((sayac() as HTMLButtonElement).disabled).toBe(true)
  })

  it('ölçüm örneği: "0" ve "Bekleyen yok" (prototip); basılamaz kalır', () => {
    goster(ornek(), { benim: OLCUM_BENIM_SAYISI })
    expect(sayac().querySelector('b')?.textContent).toBe('0')
    expect(sayac().textContent).toContain(T['tk.say-yok'])
    expect(sayac().textContent).not.toContain(T['pu.henuz-acik-degil'])
    expect((sayac() as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('durum payı çubuğu tutarı eksik kayıtla çizilir', () => {
  const dilimler = (): string[] => [...document.querySelectorAll('[data-pano-pay] span')].map((s) => s.getAttribute('data-durum') ?? '')

  it('zor veride (kalemsiz, tutarı olmayan genel kayıt) çubuk çizilir: yalnız tutarı bilinenlerden', () => {
    const zor = ornek(true)
    expect(zor.some((t) => t.genel === null)).toBe(true)
    goster(zor)
    expect(dilimler()).toEqual(['taslak', 'gonderildi', 'kabul', 'siparise_dondu'])
  })

  it('tutarı olmayanlar çubuğa 0 gibi katılmaz: genişlikler bilinen tutarlardan elle hesaplanır; tutarsızlar için ek satır yazılmaz (prototipte yok)', () => {
    // Taslak: i=0 (2.400), 1 (7.200 → 6.000×1,2), 2 (14.400 → 12.000×1,2) ve i=9 (…); yalnız elle: ayrı küçük küme kurulur.
    const taban = ornek()
    const t = (durum: TeklifKaydi['durum'], genel: number | null, id: string): TeklifKaydi => {
      const b = taban[0]
      if (b === undefined) throw new Error('örnek yok')
      return { ...b, id, durum, genel, vergisiz: genel === null ? null : genel / 1.2, no: id }
    }
    goster([t('taslak', 100, 'a'), t('taslak', null, 'b'), t('taslak', null, 'c'), t('gonderildi', 300, 'd')])
    const genislik = (d: string): string | undefined => (document.querySelector(`[data-pano-pay] span[data-durum="${d}"]`) as HTMLElement | null)?.style.width
    expect([genislik('taslak'), genislik('gonderildi')]).toEqual(['25%', '75%'])
    expect(document.querySelector('[data-pay-tutarsiz]')).toBeNull()
    expect(document.body.textContent ?? '').not.toContain('Tutarı olmayan')
  })
})
