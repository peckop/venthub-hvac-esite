import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sozluk } from '@/i18n'
import { FAN_FIKSTUR } from '@/lib/hesaplayici/fan-secim.fikstur'
import { secHesapla } from '@/lib/hesaplayici/hesapla-sec'
import { HESAP_VERISI } from '@/lib/hesaplayici/veri'
import { BAS, adresDurumu, fanSorgusu } from './hesapla-durum'
import { HesaplaGovdesi, type HesaplaGovdesiProps } from './hesapla-govdesi'
import { haMetinSuz } from './hesapla-ortak'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))

/**
 * TSR-322 (şartname HS2-7): ortak öğenin ADI ve gösterdiği büyüklük Sade ve Mühendis'te aynıdır; Mühendis yalnız EKLER.
 * Sınav: aynı girdiyle iki görünümü çiz, ortak öğelerin adlarını karşılaştır (TR ve EN, üç araç).
 */
const SERIT = { 'tx.e_konumN': 'Konum', 'ds.konum-gizli-seviyeler': 'Gizli seviyeler', 'ds.bolumler': 'Bölümler', 'ds.diger-n': 'Diğer ({n})' }

function govde(arama: string, dil: 'tr' | 'en'): HesaplaGovdesiProps {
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

/** Ad taşıyan ortak öğeler: iki görünümde aynı sırayla aynı metin. */
const ADLAR: ReadonlyArray<readonly [string, string]> = [
  ['araç sekmesi adı', '.ha-arac button b'],
  ['adım başlığı', '.ha-adim-ad'],
  ['şerit başlığı', '.ha-pay-bas > span'],
  ['model listesi başlığı', '.ha-mod-bas h2'],
  ['büyük sayı adı', '.ha-buyuk > div > span'],
  ['büyük sayı birimi', '.ha-buyuk > div > b > small'],
]

function iki(arama: string, dil: 'tr' | 'en') {
  const ciz = (gor: 'sade' | 'muh') => {
    window.history.replaceState({}, '', '/' + dil + '/hesapla' + arama + '&gor=' + gor)
    const r = render(<HesaplaGovdesi {...govde(arama + '&gor=' + gor, dil)} />)
    const gelen = { kok: document.body.cloneNode(true) as HTMLElement }
    r.unmount()
    return gelen.kok
  }
  return { sade: ciz('sade'), muh: ciz('muh') }
}

const DURUMLAR: ReadonlyArray<readonly [string, string]> = [
  ['fan, adım 1', '?adim=1'],
  ['fan, adım 2 kanalla', '?adim=2&cikis=kanal'],
  ['fan, adım 2 duvardan', '?adim=2&cikis=duvar'],
  ['hava perdesi', '?arac=perde&adim=1'],
  ['jet fan', '?arac=jet&adim=1'],
]

describe.each(['tr', 'en'] as const)('ortak öğe adları Sade = Mühendis (HS2-7) [%s]', (dil) => {
  it.each(DURUMLAR)('%s: adlar aynı', (_ad, arama) => {
    const { sade, muh } = iki(arama, dil)
    for (const [ad, secici] of ADLAR) {
      const a = metinler(sade, secici)
      if (secici === '.ha-arac button b') expect(a.length, ad + ' Sade\'de bulunmalı').toBe(3)
      expect(metinler(muh, secici), ad).toEqual(a)
    }
  })

  it.each(DURUMLAR)('%s: Sade alan etiketlerinin hepsi Mühendis\'te de var (Mühendis yalnız ekler)', (_ad, arama) => {
    const { sade, muh } = iki(arama, dil)
    const a = metinler(sade, '.ha-girdi label')
    const m = metinler(muh, '.ha-girdi label')
    for (const e of a) expect(m, e).toContain(e)
  })
})

describe('Mühendis ekleri', () => {
  it('jet fanda adet iki görünümde ikinci büyük sayıdır; itki Mühendis\'te ek satırdır', () => {
    const { sade, muh } = iki('?arac=jet&adim=1', 'tr')
    const buyuk = (k: HTMLElement) => metinler(k, '.ha-buyuk > div').map((t) => t.replace(/\s+/g, ' '))
    expect(buyuk(muh)).toEqual(buyuk(sade))
    expect(buyuk(sade)).toHaveLength(2)
    expect(metinler(sade, '.ha-dl dt').some((t) => t === sozluk('tr')['jf.itki'])).toBe(false)
    expect(metinler(muh, '.ha-dl dt')).toContain(sozluk('tr')['jf.itki'])
  })

  it('şeritte Mühendis "%yüzde · Pa" yazar, Sade yalnız yüzde yazar', () => {
    const { sade, muh } = iki('?adim=2&cikis=kanal', 'tr')
    const parca = (k: HTMLElement) => metinler(k, '.ha-pay-bar button')
    expect(parca(sade).some((t) => /Pa$/.test(t))).toBe(false)
    expect(parca(muh).some((t) => /%\d+ · \d+ Pa$/.test(t))).toBe(true)
  })
})
