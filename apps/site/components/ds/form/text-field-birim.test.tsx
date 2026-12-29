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

  it("'sol': birim girdinin DIŞINDA, satır içi öğe olarak girdinin solunda (mutlak konum yok), girdi iç boşluğu 14/14", () => {
    render(<TextField etiket="Teslim" birim="gün" birimYeri="sol" sayisal deger="14" />)
    const birim = birimKutusu()
    expect(birim.getAttribute('data-birim-yeri')).toBe('sol')
    expect(birim.textContent).toBe('gün')
    expect(birim.style.position).toBe('')
    expect(birim.style.left).toBe('')
    expect(birim.style.right).toBe('')
    expect(birim.style.transform).toBe('')
    expect(girdi().style.padding).toBe('0px 14px')
    expect(girdi().value).toBe('14')
    // DOM sırası: birim girdiden ÖNCE, aynı satır kabında; kapta flex + dikey ortalama + boşluk 14.
    const kap = birim.parentElement as HTMLElement
    expect(girdi().parentElement).toBe(kap)
    expect(Array.from(kap.children).indexOf(birim)).toBeLessThan(Array.from(kap.children).indexOf(girdi()))
    expect([kap.style.display, kap.style.alignItems, kap.style.gap]).toEqual(['flex', 'center', 'var(--bosluk-14)'])
    // Birim girdi içinde değil; yazısı sabit 13 jetonu (--size-caption), mobilde 14'e çıkan --alan-yazi'ye bağlı DEĞİL; daralmaz.
    expect(birim.style.fontSize).toBe('var(--size-caption)')
    expect(birim.style.flexShrink).toBe('0')
    expect(kap.contains(birim) && !girdi().contains(birim)).toBe(true)
  })

  it("'sol' girdi satırın kalanını doldurur (flex 1, minWidth 0) ve dar kapta taşmaz", () => {
    render(<TextField etiket="Teslim" birim="gün" birimYeri="sol" sayisal deger="14" />)
    expect(girdi().style.flex).toBe('1 1 auto')
    expect(girdi().style.minWidth).toBe('0px')
    expect((girdi().parentElement as HTMLElement).style.width).toBe('100%')
  })

  it('birim verilmezse birimYeri etkisizdir: birim kutusu yok, iç boşluk 14', () => {
    render(<TextField etiket="Ad" birimYeri="sol" deger="x" />)
    expect(document.querySelector('[data-birim-yeri]')).toBeNull()
    expect(girdi().style.padding).toBe('0px 14px')
  })
})
