import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { GrupModeli } from '@/lib/katalog/sayfa/grup'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { modelListesiMetni } from '@/lib/katalog/sayfa/grup-metin'
import { GrupModelListesi } from './grup-model-listesi'

let sorgu = ''
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(sorgu), useRouter: () => ({ push: vi.fn() }) }))

/** HS-143: Hesapla düğmelerinin `?ihtD&ihtP` sorgusu ürün grubu listesinde fan eğrisiyle süzme çalıştırır. */
function model(sku: string, egri?: Array<[number, number]>): GrupModeli {
  return {
    sku,
    ad: `Model ${sku}`,
    seri: 'Seri',
    tur: 'tur-a',
    marka_suz: 'Marka',
    degerler: [{ v: '100', birim: 'm³/h' }, { v: '50', birim: 'Pa' }, { v: null }],
    adlar: { tr: `Model ${sku}`, en: `Model ${sku}` },
    adresler: { tr: null, en: null },
    ...(egri === undefined ? {} : { egri }),
  }
}

// A: 2000 m³/h açık debi, 1000 m³/h'te 300 Pa (1000 m³/h · 100 Pa'da yeter). B: 0–200 m³/h (1000'e yetmez). C: eğrisi yok.
const MODELLER = [
  model('YETEN-A', [[0, 600], [1000, 300], [2000, 0]]),
  model('KUCUK-B', [[0, 100], [100, 60], [200, 0]]),
  model('EGRISIZ-C'),
]

function ciz() {
  return render(
    <GrupModelListesi
      dil="tr"
      baslik="Tüm modeller"
      modeller={MODELLER}
      sutunlar={['Debi', 'Basınç', 'Ses']}
      turAdlari={{ 'tur-a': 'Tür A' }}
      turBasligi="Ürün türü"
      markaBasligi="Marka"
      metin={modelListesiMetni('tr')}
    />,
  )
}

afterEach(() => {
  cleanup()
  sorgu = ''
})

/**
 * URN-410: "Tüm modeller" tür seçenekleri prototip `KT.secenek` sırasıyla: tür KODUNA göre `localeCompare(…, 'tr')` (axial-industrial-fans, cabinet-fans,
 * centrifugal-fans, duct-fans, …), model sayısına ya da ilk görülme sırasına göre değil. Ticari fanlarda site "Kanal Tipi, Aksiyel, Radyal…" çiziyordu.
 */
describe('GrupModelListesi · tür seçenek sırası (URN-410)', () => {
  const tur = (sku: string, turId: string): GrupModeli => ({ ...model(sku), tur: turId })
  // Giriş sırası ve model sayısı tür kodu sırasından farklı: kanal 3, aksiyel 2, radyal 1, hücreli 1.
  const modeller = [tur('1', 't-kanal'), tur('2', 't-kanal'), tur('3', 't-kanal'), tur('4', 't-aksiyel'), tur('5', 't-aksiyel'), tur('6', 't-radyal'), tur('7', 't-hucreli')]
  const turAdlari = { 't-kanal': 'Kanal Tipi Fanlar', 't-aksiyel': 'Aksiyel Fanlar', 't-radyal': 'Radyal Fanlar', 't-hucreli': 'Hücreli Aspiratörler' }
  const turKodlari = { 't-kanal': 'duct-fans', 't-aksiyel': 'axial-industrial-fans', 't-radyal': 'centrifugal-fans', 't-hucreli': 'cabinet-fans' }

  function turEtiketleri(kodlariVer: boolean): string[] {
    render(
      <OlcuBaglam.Provider value>
        <GrupModelListesi dil="tr" baslik="Tüm modeller" modeller={modeller} sutunlar={['Debi', 'Basınç', 'Ses']} turAdlari={turAdlari} {...(kodlariVer ? { turKodlari } : {})} turBasligi="Ürün türü" markaBasligi="Marka" metin={modelListesiMetni('tr')} />
      </OlcuBaglam.Provider>,
    )
    const adlar = Object.values(turAdlari)
    return [...document.querySelectorAll('button')].map((b) => (b.textContent ?? '').trim()).flatMap((t) => adlar.filter((a) => t.startsWith(a)))
  }

  it('tür kodları verilince çipler kod sırasıyla: Aksiyel, Hücreli, Radyal, Kanal Tipi', () => {
    expect(turEtiketleri(true)).toEqual(['Aksiyel Fanlar', 'Hücreli Aspiratörler', 'Radyal Fanlar', 'Kanal Tipi Fanlar'])
  })

  it('tür kodu verilmezse süzgeç değerinin (tür kimliği) kendisine göre dizilir; yine ilk görülme ya da sayıya göre değil', () => {
    // Kimlikler: t-aksiyel < t-hucreli < t-kanal < t-radyal.
    expect(turEtiketleri(false)).toEqual(['Aksiyel Fanlar', 'Hücreli Aspiratörler', 'Kanal Tipi Fanlar', 'Radyal Fanlar'])
  })
})

describe('GrupModelListesi · ihtD/ihtP (HS-143)', () => {
  it('sorgu yok: liste açılmaz, hiçbir model süzülmez (satırlar DOM\'da)', () => {
    sorgu = ''
    ciz()
    for (const sku of ['YETEN-A', 'KUCUK-B', 'EGRISIZ-C']) expect(screen.queryAllByText(new RegExp(sku)).length, sku).toBeGreaterThan(0)
  })

  it('ihtD=1000&ihtP=100: yeten model kalır, yetmeyen ve eğrisi olmayan gizlenir', () => {
    sorgu = 'ihtD=1000&ihtP=100'
    ciz()
    expect(screen.queryAllByText(/YETEN-A/).length).toBeGreaterThan(0)
    expect(screen.queryAllByText(/KUCUK-B/)).toHaveLength(0)
    expect(screen.queryAllByText(/EGRISIZ-C/)).toHaveLength(0)
    // URN-275: hüküm rozeti sözlükten gelir; eksik anahtar ⟦anahtar⟧ yazardı.
    expect(document.body.textContent).not.toContain('⟦')
    expect(document.body.textContent).toContain('En yüksek')
  })

  it('yalnız ihtD (basınç yok) ya da geçersiz sorgu: süzme çalışmaz, liste olduğu gibi kalır', () => {
    for (const s of ['ihtD=1000', 'ihtD=abc&ihtP=100', 'ihtP=100', 'ihtD=0&ihtP=100']) {
      sorgu = s
      ciz()
      for (const sku of ['YETEN-A', 'KUCUK-B', 'EGRISIZ-C']) expect(screen.queryAllByText(new RegExp(sku)).length, `${s} ${sku}`).toBeGreaterThan(0)
      cleanup()
    }
  })
})
