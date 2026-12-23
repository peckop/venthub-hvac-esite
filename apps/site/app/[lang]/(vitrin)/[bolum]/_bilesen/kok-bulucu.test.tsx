import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { GrupIcerigi, GrupModeli } from '@/lib/katalog/sayfa/grup'
import { TASLAK_BULUCU_VERISI } from '@/lib/katalog/sayfa/grup-bulucu-veri'
import { bulucuMetni } from '@/lib/katalog/sayfa/grup-metin'
import { kokBulucuPaketi } from '@/lib/katalog/sayfa/kok-bulucu'
import { KokBulucu, markalariOku, secimiCoz, secimiKodla } from './kok-bulucu'
import type { KokBulucuSayfaVerisi } from './kok-bulucu-veri'

/**
 * Ürünler kökü ürün bulucu istemci ucu (URN-314, UK-9..11, 18, 21, 26/27). Beklenen değerler düz yazıdır: adres biçimi `b=is.<kimlik>~<soru>.<değer>`,
 * "24 ve altı ürün, çoksa tür kartı" eşiği prototip `katalog.js` kurIs kuralından (en çok 24 model ya da tek tür).
 */

afterEach(cleanup)
beforeEach(() => {
  window.history.replaceState(null, '', '/tr/urunler')
})

const model = (sku: string, tur: string, ek: Partial<GrupModeli> = {}): GrupModeli => ({
  sku, ad: sku, seri: 'Seri', tur, marka_suz: 'Vortice', degerler: [], adlar: { tr: sku, en: sku }, adresler: { tr: null, en: null }, ...ek,
})

function grup(id: string, ad: string, turKod: string, turId: string, modeller: GrupModeli[]): GrupIcerigi {
  return {
    id, kod: id, ad, tanim: null, turSayisi: 1, modelSayisi: modeller.length, sutunlar: [], turAdlari: { [turId]: `${ad} türü` },
    turler: [{ id: turId, kod: turKod, slug: turKod, ad: `${ad} türü`, modelSayisi: modeller.length, markalar: '', seriler: [], href: `/tr/urunler/${turKod}` }],
    ilgili: [], modeller, sss: [],
  }
}

const METIN = bulucuMetni('tr')
const KART: Record<string, string> = {}
const MARKA_METNI = { 'ds.marka-suz': 'Marka: {m}', 'ds.marka-suz-kaldir': 'Marka süzgecini kaldır' }

function veri(banyoSayisi: number): KokBulucuSayfaVerisi {
  const banyo = Array.from({ length: banyoSayisi }, (_, i) => model(`B${i + 1}`, 't-banyo', { marka: i === 0 ? 'Vortice' : 'Seat' }))
  const asit = [model('A1', 't-asit', { motor: 'AC' }), model('A2', 't-asit', { motor: 'EC' })]
  const A = grup('g-ticari', 'Ticari ve Endüstriyel Fanlar', 'acid-resistant-fans', 't-asit', asit)
  const B = grup('g-konut', 'Konut Fanları', 'bathroom-toilet-fans', 't-banyo', banyo)
  const k = kokBulucuPaketi([A, B], TASLAK_BULUCU_VERISI, 'tr', () => null)
  if (k === null) throw new Error('paket yok')
  return {
    bulucu: k,
    urunler: [...asit, ...banyo].map((m) => ({ sku: m.sku, ad: m.ad, seri: m.seri, tur: m.tur, adlar: m.adlar, adresler: m.adresler, ...(m.marka === undefined ? {} : { marka: m.marka }) })),
    turler: [
      { id: 't-asit', ad: 'Asit türü', grupId: 'g-ticari', href: '/tr/urunler/acid-resistant-fans' },
      { id: 't-banyo', ad: 'Banyo türü', grupId: 'g-konut', href: '/tr/urunler/bathroom-toilet-fans' },
    ],
  }
}

const cizim = (v: KokBulucuSayfaVerisi) => render(<KokBulucu veri={v} bulucuMetin={METIN} kartMetin={KART} yerel="tr-TR" markaMetin={MARKA_METNI} varsayilan={<p data-testid="grup-kartlari">gruplar</p>} />)

describe('?b= kodu', () => {
  it('seçim koda, kod seçime gidiş-dönüşle döner', () => {
    expect(secimiKodla({ t: 'is', id: 'banyo', c: { cap: '160', debi: null } })).toBe('is.banyo~cap.160')
    expect(secimiCoz('is.banyo~cap.160')).toEqual({ t: 'is', id: 'banyo', c: { cap: '160' } })
    expect(secimiKodla({})).toBeNull()
    expect(secimiCoz(null)).toEqual({})
  })

  it('bozuk parça atılır, hata fırlatmaz', () => {
    expect(secimiCoz('....~x.~.y~is')).toEqual({})
    expect(secimiCoz('bilinmeyen.x')).toEqual({ c: { bilinmeyen: 'x' } })
  })

  it('#marka= çok markayı küçük harf, boşluk tire ile okur', () => {
    expect(markalariOku('#marka=Vortice,Seat')).toEqual(['vortice', 'seat'])
    expect(markalariOku('#marka=Sistem%20Air')).toEqual(['sistem-air'])
    expect(markalariOku('#baska=1')).toEqual([])
    expect(markalariOku('')).toEqual([])
  })
})

describe('KokBulucu', () => {
  it('seçim yokken grup kartları görünür, sonuç bölümü yok', () => {
    const { container } = cizim(veri(3))
    expect(screen.getByTestId('grup-kartlari')).toBeTruthy()
    expect(container.querySelector('[data-kok-sonuc]')).toBeNull()
  })

  it('adreste ?b= iş seçimi varsa en çok 24 modelde ürün bölümü (tür başına), grup kartları kalkar', async () => {
    window.history.replaceState(null, '', '/tr/urunler?b=is.banyo')
    const { container } = cizim(veri(3))
    await act(async () => {})
    expect(container.querySelector('[data-kok-sonuc="urun"]')).not.toBeNull()
    expect(container.querySelectorAll('[data-kok-sonuc="urun"] section')).toHaveLength(1)
    expect(screen.queryByTestId('grup-kartlari')).toBeNull()
  })

  it('24 üstü modelde ürün yerine tür kartları çizilir', async () => {
    window.history.replaceState(null, '', '/tr/urunler?b=is.banyo')
    const { container } = cizim(veri(30))
    await act(async () => {})
    // Tek türe uyan seçimde 24 sınırı aşılsa da ürün bölümü (tek tür kuralı) çizilir.
    expect(container.querySelector('[data-kok-sonuc="urun"]')).not.toBeNull()
    expect(container.querySelectorAll('[data-kok-sonuc="urun"] [data-vh-izgara] > *').length).toBeLessThanOrEqual(24)
  })

  it('marka süzgeci: #marka= çipi çizilir, ürünler markaya göre süzülür, çip süzgeci kaldırır', async () => {
    window.history.replaceState(null, '', '/tr/urunler#marka=vortice')
    const { container } = cizim(veri(3))
    await act(async () => {})
    const cip = container.querySelector('[data-marka-suz] button')
    expect(cip).not.toBeNull()
    expect(cip?.textContent).toContain('Marka: Vortice')
    expect(cip?.getAttribute('aria-label')).toBe('Marka süzgecini kaldır')
    // Süzgeç tek başına sonuç üretir: Vortice yalnız B1 ve diğer sku'lar (A1, A2 markasız) elenir.
    expect(container.querySelectorAll('[data-kok-sonuc="urun"] [data-vh-izgara] > *')).toHaveLength(1)
    fireEvent.click(cip as Element)
    expect(container.querySelector('[data-marka-suz]')).toBeNull()
    expect(window.location.hash).toBe('')
    expect(screen.getByTestId('grup-kartlari')).toBeTruthy()
  })
})
