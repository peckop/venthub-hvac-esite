import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { GrupModeli } from '@/lib/katalog/sayfa/grup'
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
