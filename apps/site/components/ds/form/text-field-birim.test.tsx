import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { TextField } from './TextField'

/**
 * URN-409 (DS değişikliği): `TextField.birimYeri`. Öntanımlı 'sag' = bugünkü davranış (hiçbir mevcut kullanım değişmez); 'sol' = birim girdinin SOLUNDA
 * (prototip: Teslim günü "gün [girdi]"). Konum DOM ve stil üzerinden ölçülür (jsdom yerleşim hesaplamaz): birim kapsayıcısı sol ya da sağ kenara sabitlenir
 * ve girdinin iç boşluğu o tarafta birime yer açar.
 */
afterEach(cleanup)

const birimKutusu = (): HTMLElement => document.querySelector('[data-birim-yeri]') as HTMLElement
const girdi = (): HTMLInputElement => screen.getByRole('textbox') as HTMLInputElement

describe('TextField birimYeri', () => {
  it('öntanımlı sağ: birim sağ kenarda, girdinin sağ iç boşluğu 64, sol 14 (mevcut davranış)', () => {
    render(<TextField etiket="Debi" birim="m3/h" deger="5" />)
    expect(birimKutusu().getAttribute('data-birim-yeri')).toBe('sag')
    expect(birimKutusu().textContent).toBe('m3/h')
    expect(birimKutusu().style.right).toBe('var(--bosluk-14)')
    expect(birimKutusu().style.left).toBe('')
    expect(girdi().style.padding).toBe('0px 64px 0px 14px')
  })

  it("'sag' açıkça verilse de öntanımlıyla aynıdır", () => {
    render(<TextField etiket="Debi" birim="m3/h" birimYeri="sag" deger="5" />)
    expect(birimKutusu().style.right).toBe('var(--bosluk-14)')
    expect(girdi().style.padding).toBe('0px 64px 0px 14px')
  })

  it("'sol': birim sol kenarda (right yok), girdinin sol iç boşluğu 64 sağ 14; birim metni ve kapsayıcı aynı", () => {
    render(<TextField etiket="Teslim" birim="gün" birimYeri="sol" sayisal deger="14" />)
    expect(birimKutusu().getAttribute('data-birim-yeri')).toBe('sol')
    expect(birimKutusu().textContent).toBe('gün')
    expect(birimKutusu().style.left).toBe('var(--bosluk-14)')
    expect(birimKutusu().style.right).toBe('')
    expect(girdi().style.padding).toBe('0px 14px 0px 64px')
    expect(girdi().value).toBe('14')
  })

  it('birim verilmezse birimYeri etkisizdir: birim kutusu yok, iç boşluk 14', () => {
    render(<TextField etiket="Ad" birimYeri="sol" deger="x" />)
    expect(document.querySelector('[data-birim-yeri]')).toBeNull()
    expect(girdi().style.padding).toBe('0px 14px')
  })
})
