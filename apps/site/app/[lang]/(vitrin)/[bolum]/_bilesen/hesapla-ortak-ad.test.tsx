import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sozluk } from '@/i18n'
import { FAN_FIKSTUR } from '@/lib/hesaplayici/fan-secim.fikstur'
import { secHesapla } from '@/lib/hesaplayici/hesapla-sec'
import { HESAP_VERISI } from '@/lib/hesaplayici/veri'
import { BAS, adresDurumu, fanSorgusu } from './hesapla-durum'
import { HesaplaGovdesi, type GovdeProps } from './hesapla-govdesi.fikstur'
import { haMetinSuz } from './hesapla-ortak'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))

/**
 * TSR-322 (şartname HS2-7) ve TSR-325 (HS2-10): ortak öğenin ADI ve gösterdiği büyüklük "Detaylı seçim" kapalıyken de açıkken de aynıdır; açık hâl yalnız EKLER
 * (Sade/Mühendis anahtarı kalktı). Sınav: aynı girdiyle iki hâli çiz, ortak öğelerin adlarını karşılaştır (TR ve EN, üç araç).
 */
const SERIT = { 'tx.e_konumN': 'Konum', 'ds.konum-gizli-seviyeler': 'Gizli seviyeler', 'ds.bolumler': 'Bölümler', 'ds.diger-n': 'Diğer ({n})' }

function govde(arama: string, dil: 'tr' | 'en'): GovdeProps {
  const durum = adresDurumu(arama, BAS)
  const sorgu = fanSorgusu(durum, dil)
  const yanit = sorgu ? secHesapla(FAN_FIKSTUR, sorgu) : null
  return {
    dil: dil === 'en' ? 'EN' : 'TR', mobil: false, anasayfaHref: '/' + dil, metin: haMetinSuz(sozluk(dil), dil), serit: SERIT, urunler: {}, veri: HESAP_VERISI, teklifHref: '/' + dil + '/teklif-iste',
    ilkOneri: sorgu && yanit ? { sorgu, yanit } : null,
  }
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q, addEventListener: () => undefined, removeEventListener: () => undefined }))
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 503, json: async () => ({}) })))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  window.history.replaceState({}, '', '/')
})

const metinler = (kok: ParentNode, secici: string): string[] => Array.from(kok.querySelectorAll<HTMLElement>(secici)).filter((e) => !e.closest('[aria-hidden="true"]')).map((e) => (e.textContent ?? '').trim()).filter((t) => t !== '')

/** Ad taşıyan ortak öğeler: iki hâlde aynı sırayla aynı metin. */
const ADLAR: ReadonlyArray<readonly [string, string]> = [
  ['araç adı ve girişe dönüş', '.ha-ust h1, .ha-ust a'],
  ['adım başlığı', '.ha-adim-ad'],
  ['şerit başlığı', '.ha-pay-bas > span'],
  ['model listesi başlığı', '.ha-mod-bas h2'],
  ['büyük sayı adı', '.ha-buyuk > div > span'],
  ['büyük sayı birimi', '.ha-buyuk > div > b > small'],
  ['büyük sayı açıklaması', '.ha-buyuk > div > em'],
  ['sonuç cümlesi', 'aside .ha-cumle'],
]

function iki(arama: string, dil: 'tr' | 'en') {
  const ciz = (detay: boolean) => {
    /* Araç yoldan gelir (HS3-7): kaynak tablodaki "?arac=jet" yazımı prop'a çevrilir, adreste yazılmaz. */
    const arac = /arac=(perde|jet)/.exec(arama)?.[1] as 'perde' | 'jet' | undefined
    const a = arama.replace(/[?&]?arac=\w+/, '').replace(/^&/, '?') + (detay ? '&detay=1' : '')
    window.history.replaceState({}, '', '/' + dil + '/hesapla' + a)
    const r = render(<HesaplaGovdesi {...govde(a, dil)} arac={arac} />)
    const gelen = { kok: document.body.cloneNode(true) as HTMLElement }
    r.unmount()
    return gelen.kok
  }
  return { kapali: ciz(false), acik: ciz(true) }
}

const DURUMLAR: ReadonlyArray<readonly [string, string]> = [
  ['fan, adım 1', '?adim=1'],
  ['fan, adım 2 kanalla', '?adim=2&cikis=kanal'],
  ['fan, adım 2 duvardan', '?adim=2&cikis=duvar'],
  ['hava perdesi', '?arac=perde&adim=1'],
  ['jet fan', '?arac=jet&adim=1'],
]

describe.each(['tr', 'en'] as const)('ortak öğe adları Detaylı seçim kapalı = açık (HS2-7, HS2-10) [%s]', (dil) => {
  it.each(DURUMLAR)('%s: adlar aynı', (_ad, arama) => {
    const { kapali, acik } = iki(arama, dil)
    for (const [ad, secici] of ADLAR) {
      const a = metinler(kapali, secici)
      if (secici === '.ha-ust h1, .ha-ust a') expect(a.length, ad + ' kapalıyken bulunmalı').toBe(2)
      expect(metinler(acik, secici), ad).toEqual(a)
    }
  })

  it.each(DURUMLAR)('%s: kapalıyken görünen alan etiketlerinin hepsi açıkken de var (açık hâl yalnız ekler)', (_ad, arama) => {
    const { kapali, acik } = iki(arama, dil)
    const a = metinler(kapali, '.ha-girdi label')
    const m = metinler(acik, '.ha-girdi label')
    for (const e of a) expect(m, e).toContain(e)
  })
})

describe('Detaylı seçim ekleri', () => {
  it('jet fanda adet iki hâlde ikinci büyük sayıdır; itki yalnız açık hâlde ek satırdır', () => {
    const { kapali, acik } = iki('?arac=jet&adim=1', 'tr')
    const buyuk = (k: HTMLElement) => metinler(k, '.ha-buyuk > div').map((t) => t.replace(/\s+/g, ' '))
    expect(buyuk(acik)).toEqual(buyuk(kapali))
    expect(buyuk(kapali)).toHaveLength(2)
    expect(metinler(kapali, '.ha-dl dt').some((t) => t === sozluk('tr')['jf.itki'])).toBe(false)
    expect(metinler(acik, '.ha-dl dt')).toContain(sozluk('tr')['jf.itki'])
  })

  it('şeritte yazı yok; altındaki liste her parçayı ad, yüzde ve Pa ile yazar (HS2-48, TSR-336); hız alt satırda', () => {
    const { kapali, acik } = iki('?adim=2&cikis=kanal', 'tr')
    for (const k of [kapali, acik]) {
      expect(k.querySelector('.ha-pay-bar')?.textContent).toBe('')
      const parca = metinler(k, '.ha-pay-liste button')
      expect(parca).toHaveLength(k.querySelectorAll('.ha-pay-bar > i').length)
      expect(parca.length).toBeGreaterThan(0)
      for (const t of parca) expect(t.replace(/\u00A0/g, ' ')).toMatch(/^\D.*%\d+ · \d+ Pa$/)
      expect((k.querySelector('.ha-pay > p')?.textContent ?? '').replace(/\u00A0/g, ' ')).toMatch(/^Kanal ve 2 dirsek \d+ Pa\. Kanal hızı [\d,]+ m\/s/)
    }
  })
})
