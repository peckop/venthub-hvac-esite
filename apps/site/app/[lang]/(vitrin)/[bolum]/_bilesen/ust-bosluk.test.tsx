import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { MetinUst } from './metin-ust'
import { SiteHaritasiUst } from './site-haritasi-ust'

/* Kabul ölçümü 21 Aralık: kabuk içeriğe zaten --kapak-ust üst boşluk veriyor; sayfa üstleri (kırıntı + başlık) bu boşluğu ikinci kez
 * eklememeli (masaüstünde kırıntı +17 px, H1 +19 px; telefonda H1 +10 px aşağıdaydı). Kök kap boşluğu eksi kenar boşluğuyla geri alır. */
const metin = { 'tx.e_konumN': 'Konum', 'ds.konum-gizli-seviyeler': 'Gizli seviyeler' }

describe('sayfa üstü kapak boşluğu', () => {
  it('MetinUst kökü --kapak-ust kadar eksi üst kenar boşluğu taşır', () => {
    const { container } = render(<MetinUst baslik="Markalar" konum={[{ ad: 'Anasayfa', href: '/tr' }, { ad: 'Markalar' }]} metin={metin} />)
    expect((container.firstElementChild as HTMLElement).style.marginTop).toBe('calc(-1 * var(--kapak-ust))')
  })
  it('SiteHaritasiUst kökü --kapak-ust kadar eksi üst kenar boşluğu taşır', () => {
    const { container } = render(<SiteHaritasiUst baslik="Site haritası" alt="Tüm sayfalar" anaSayfa={{ ad: 'Anasayfa', href: '/tr' }} metin={metin} />)
    expect((container.firstElementChild as HTMLElement).style.marginTop).toBe('calc(-1 * var(--kapak-ust))')
  })
})
