import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { GrupModeli } from '@/lib/katalog/sayfa/grup'
import { modelListesiMetni } from '@/lib/katalog/sayfa/grup-metin'
import type { ModelKomsusu } from '@/lib/katalog/sayfa/model-sayfasi'
import type { SeriModeli } from '@/lib/katalog/sayfa/seri-sayfasi'
import type { TurModeli, TurSayfasi } from '@/lib/katalog/sayfa/tur-sayfasi'
import { ListeBaglam } from '@/components/ds/shell/KiyasBaglam'
import { GrupModelListesi } from './grup-model-listesi'
import { ModelSeriListesi, type ModelSeriTablosu } from './model-seri-listesi'
import { SeriModelListesi } from './seri-model-listesi'
import { TurGovdesi } from './tur-govdesi'

/**
 * URN-360: model listelerinde satıra tıklamak (ya da Enter) modelin sayfasına gider. DS `ModelRow` satır tıklamasını `onAc`e bırakır; dört liste
 * (seri/aile, grup, tür, model sayfası çekmecesi) `onAc` vermediği için satır tıklaması hiçbir şey yapmıyordu. Gerçek bileşenler çizilir; yalnız
 * `next/navigation` sahte.
 */
const itme = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: itme }),
  useSearchParams: () => new URLSearchParams(),
}))

beforeEach(() => {
  itme.mockClear()
  window.localStorage.clear()
  window.localStorage.setItem('vh-model-gorunum', 'liste')
  window.HTMLElement.prototype.scrollIntoView = vi.fn()
  window.matchMedia = (q: string): MediaQueryList => ({
    matches: false,
    media: q,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  })
})
afterEach(cleanup)

const METIN: Record<string, string> = new Proxy({}, { get: (_h, ad) => (typeof ad === 'string' ? ad : undefined) })

/** Satır kabuğu: `role="link"` taşıyan `div` (içindeki ad bağlantısı `<a>`, satır değil). */
const satir = (ad: string): HTMLElement => {
  const s = Array.from(document.querySelectorAll<HTMLElement>('div[role="link"]')).find((e) => (e.getAttribute('aria-label') ?? '').startsWith(ad))
  if (s === undefined) throw new Error(`satır yok: ${ad}`)
  return s
}
/** Satırın düğmeleri: teklif ve kıyas (kıyas `role="checkbox"` taşır ama yine bir `button` öğesidir). */
const dugmeler = (s: HTMLElement): HTMLButtonElement[] => Array.from(s.querySelectorAll('button'))

const ADRES = (sku: string) => `/tr/urunler/model-${sku}-p-${sku}`
const ListeSaglayici = ({ children }: { children: React.ReactNode }) => <ListeBaglam.Provider value={{ ekle: vi.fn(), adet: () => 0, onAdet: vi.fn() }}>{children}</ListeBaglam.Provider>

function seriModeli(sku: string, href?: string): SeriModeli {
  return {
    sku, ad: `Model ${sku}`, kod: sku, motor: 'AC', degerler: [{ v: '260', birim: 'm³/h' }], suz: {}, gorseller: [],
    adlar: { tr: `Model ${sku}`, en: `Model ${sku}` }, adresler: { tr: null, en: null }, debi: 260, egri: [],
    ...(href === undefined ? {} : { href }),
  }
}

function grupModeli(sku: string, href?: string): GrupModeli {
  return {
    sku, ad: `Model ${sku}`, seri: 'Seri', tur: 'tur-a', marka_suz: 'Marka',
    degerler: [{ v: '100', birim: 'm³/h' }, { v: '50', birim: 'Pa' }, { v: null }],
    adlar: { tr: `Model ${sku}`, en: `Model ${sku}` }, adresler: { tr: null, en: null },
    ...(href === undefined ? {} : { href }),
  }
}

function turModeli(sku: string, href?: string): TurModeli {
  return {
    sku, ad: `Model ${sku}`, seri: 'Punto', seriSlug: 's1',
    adlar: { tr: `Model ${sku}`, en: `Model ${sku}` }, adresler: { tr: null, en: null },
    degerler: [{ v: '100', birim: 'm³/h' }, { v: null }, { v: '40', birim: 'dB(A)' }],
    kartDegerleri: [{ k: 'debi', v: '100', birim: 'm³/h' }], gorseller: [], suz: { seri: 's1', motor: 'AC' }, debi: 100,
    olcu: { debi: 100, basinc: null, ses: 40, cap: null }, bul: {},
    ...(href === undefined ? {} : { href }),
  }
}

function turVerisi(modeller: TurModeli[]): TurSayfasi {
  return {
    ad: 'Banyo Fanları', adres: '/tr/urunler/banyo-fanlari', modelSayisi: modeller.length,
    seriler: [{ slug: 's1', ad: 'Punto', modelSayisi: modeller.length }],
    seriGruplari: [{ anahtar: 's1', ad: 'Punto', kisaAd: 'Punto', modelSayisi: modeller.length, seriSayisi: 1, seriSluglari: ['s1'] }],
    modeller, sutunlar: ['debi', 'basinc', 'ses'],
    fark: { kolonlar: [{ kisa: 'Punto', tam: 'Punto' }], satirlar: [{ tur: 'model', degerler: [String(modeller.length)] }] },
    ozet: { cap: null, debi: '100', basinc: null, motor: 'AC' }, kapakFoto: null, sss: [],
  }
}

function komsu(sku: string, href?: string): ModelKomsusu {
  return {
    sku, ad: `Model ${sku}`, tablo: { debi: '100', basinc: null, guc: null, ses: null, sesMesafe: null }, degerler: [{ v: '100', birim: 'm³/h' }],
    adlar: { tr: `Model ${sku}`, en: `Model ${sku}` }, adresler: { tr: null, en: null },
    ...(href === undefined ? {} : { href }),
  }
}

const KOMSU_TABLO: ModelSeriTablosu = { kolonlar: [], satirlar: [], secili: -1, seciliEtiketi: 'Bu model', not: '' }

type Cizim = { ad: string; ciz: (href: boolean) => void; adresli: string; adressiz: string }

const CIZIMLER: Cizim[] = [
  {
    ad: 'seri/aile listesi',
    adresli: 'Model A1',
    adressiz: 'Model A2',
    ciz: (h) =>
      render(
        <ListeSaglayici>
          <SeriModelListesi dil="tr" baslik="Modeller" modeller={[seriModeli('A1', h ? ADRES('A1') : undefined), seriModeli('A2')]} sutunlar={['Debi']} suzgecler={[]} metin={METIN} seriAdi="Seri" />
        </ListeSaglayici>,
      ),
  },
  {
    ad: 'grup listesi',
    adresli: 'Model A1',
    adressiz: 'Model A2',
    ciz: (h) =>
      render(
        <ListeSaglayici>
          <GrupModelListesi dil="tr" baslik="Tüm modeller" modeller={[grupModeli('A1', h ? ADRES('A1') : undefined), grupModeli('A2')]} sutunlar={['Debi', 'Basınç', 'Ses']} turAdlari={{ 'tur-a': 'Tür A' }} turBasligi="Ürün türü" markaBasligi="Marka" metin={modelListesiMetni('tr')} />
        </ListeSaglayici>,
      ),
  },
  {
    ad: 'tür listesi',
    adresli: 'Model A1',
    adressiz: 'Model A2',
    ciz: (h) =>
      render(
        <ListeSaglayici>
          <TurGovdesi dil="tr" veri={turVerisi([turModeli('A1', h ? ADRES('A1') : undefined), turModeli('A2')])} gruplar={[]} agac={null} />
        </ListeSaglayici>,
      ),
  },
  {
    ad: 'model sayfası çekmecesi',
    adresli: 'Model A1',
    adressiz: 'Model A2',
    ciz: (h) => {
      // Komşu penceresine sığmayan model varsa "Tümü →" çekmeceyi açar (6 model > 5 sütun).
      const modeller = [komsu('A1', h ? ADRES('A1') : undefined), komsu('A2'), komsu('A3'), komsu('A4'), komsu('A5'), komsu('A6')]
      render(
        <ListeSaglayici>
          <ModelSeriListesi dil="tr" baslik="Bu üründeki modeller" tumu={{ metin: 'Tümü', aria: 'Bütün modeller' }} modeller={modeller} tablo={KOMSU_TABLO} sutunlar={['Debi']} metin={METIN} />
        </ListeSaglayici>,
      )
      fireEvent.click(screen.getByRole('link', { name: 'Bütün modeller' }))
    },
  },
]

describe.each(CIZIMLER)('URN-360 · $ad', ({ ciz, adresli, adressiz }) => {
  describe.each([
    ['masaüstü satırı', 2000],
    ['dar (telefon) satır', 0],
  ] as const)('%s', (_ad, genislik) => {
    beforeEach(() => {
      // DS ModelList satır düzenini kendi genişliğinden seçer (clientWidth < eşik → telefon düzeni); jsdom'da 0 olduğu için masaüstü açıkça verilir.
      Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => genislik })
    })
    afterEach(() => {
      Reflect.deleteProperty(HTMLElement.prototype, 'clientWidth')
    })

    it('satıra tıklamak modelin adresine gider', () => {
      ciz(true)
      fireEvent.click(satir(adresli))
      expect(itme).toHaveBeenCalledTimes(1)
      expect(itme).toHaveBeenCalledWith(ADRES('A1'))
    })

    it('Enter aynı adrese gider', () => {
      ciz(true)
      fireEvent.keyDown(satir(adresli), { key: 'Enter' })
      expect(itme).toHaveBeenCalledWith(ADRES('A1'))
    })

    it('teklif ve kıyas düğmeleri gezinmeyi tetiklemez', () => {
      ciz(true)
      const d = dugmeler(satir(adresli))
      expect(d.length).toBeGreaterThan(1)
      for (const b of d) fireEvent.click(b)
      expect(itme).not.toHaveBeenCalled()
    })

    it('adresi olmayan satırda tıklama ve Enter hiçbir şey yapmaz', () => {
      ciz(false)
      const s = satir(adressiz)
      fireEvent.click(s)
      fireEvent.keyDown(s, { key: 'Enter' })
      expect(itme).not.toHaveBeenCalled()
    })

    if (genislik > 0) {
      it('ad düz tıkta satırın gezinmesine karışır (bir kez), Ctrl ve Cmd ile satır gezinmesi çalışmaz; yeni sekmeyi tarayıcı gerçek bağlantıyla açar', () => {
        ciz(true)
        const ad = satir(adresli).querySelector('a')
        if (ad === null) throw new Error('ad bağlantısı yok')
        expect(ad.getAttribute('href')).toBe(ADRES('A1'))
        fireEvent.click(ad, { ctrlKey: true })
        fireEvent.click(ad, { metaKey: true })
        expect(itme).not.toHaveBeenCalled()
        fireEvent.click(ad)
        expect(itme).toHaveBeenCalledTimes(1)
        expect(itme).toHaveBeenCalledWith(ADRES('A1'))
      })
    }
  })
})
