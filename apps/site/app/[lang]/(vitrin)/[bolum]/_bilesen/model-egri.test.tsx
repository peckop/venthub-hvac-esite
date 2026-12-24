import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { EgriKademesi } from '@/lib/katalog/sayfa/model-sayfasi'
import { egriMetni } from '@/lib/katalog/sayfa/model-metin'
import { ModelEgri } from './model-egri'

afterEach(cleanup)

/**
 * Çalışma noktası kartı (URN-344; prototip bundle.js:10130-10158): güç eğrisi (`egri_pw`) varsa seçilen noktada "Emilen güç" (bir ondalık, W) ve
 * SFP (güç / (debi / 3600), tam sayı, W/(m³/s)) satırları çizilir; eğri yoksa ikisi de çizilmez. Girdi: debi 100 m³/h, basınç 40 Pa.
 */
const PQ: Array<[number, number]> = [[0, 100], [200, 0]]
const IHTIYAC = { debi: 100, basinc: 40 }

function ciz(kademeler: EgriKademesi[]) {
  return render(<ModelEgri dil="tr" kademeler={kademeler} metin={egriMetni('tr')} ihtiyac={IHTIYAC} onIhtiyac={() => undefined} />)
}

describe('ModelEgri: çalışma noktasında güç', () => {
  it('güç eğrisi varsa Emilen güç ve SFP satırları çizilir', () => {
    // DS kesişim hesabı (debi 100, basınç 40 girdisi): çalışma noktası ≈ 108 m³/h, 46 Pa (eğri p = 100 − 0,5 q). Güç doğrusal 10 → 20 W: w = 15,4 W; SFP = 15,4 / (108 / 3600) ≈ 515.
    ciz([{ ad: '1. hız', pq: PQ, pw: [[0, 10], [200, 20]] }])
    expect(screen.getAllByText('SFP').length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Emilen güç/).length).toBeGreaterThan(0)
    expect(screen.getAllByText('15,4 W').length).toBeGreaterThan(0)
    expect(screen.getAllByText('515 W/(m³/s)').length).toBeGreaterThan(0)
  })

  it('güç eğrisi yoksa iki satır da çizilmez', () => {
    ciz([{ ad: '1. hız', pq: PQ }])
    expect(screen.queryByText('SFP')).toBeNull()
    expect(screen.queryByText(/Emilen güç/)).toBeNull()
  })
})
