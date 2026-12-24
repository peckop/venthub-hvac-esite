import { describe, expect, it } from 'vitest'
import { seriKatalogu } from './veri'

const AYAR = { pdfKok: 'https://katalog.venthub.com.tr', kapakKok: null }
const SATIR = { aile: 'lineo', ad: 'Lineo', marka: 'Vortice', sayfaSayisi: 40, seriler: ['vortice-lineo', 'vortice-lineo-quiet'], pdf: 'katalog/vortice/Doc Lineo.pdf', mb: 4.8 }

describe('seriKatalogu (URN-352)', () => {
  it('seri koduyla ya da aile kimliğiyle eşleşir; adres PDF kurucusundan gelir (katalog/ öneki atılır, parçalar kodlanır)', () => {
    const beklenen = { kimlik: 'lineo', ad: 'Lineo', pdf: 'https://katalog.venthub.com.tr/vortice/Doc%20Lineo.pdf', boy: 4.8, sayfa: 40, pdfDil: 'en' }
    expect(seriKatalogu([SATIR], 'vortice-lineo-quiet', AYAR)).toEqual(beklenen)
    expect(seriKatalogu([SATIR], 'lineo', AYAR)).toEqual(beklenen)
  })

  it('dizinde pdfDil varsa o kullanılır; sayfa sayısı geçersizse yok sayılır', () => {
    const s = seriKatalogu([{ ...SATIR, pdfDil: 'tr', sayfaSayisi: 0 }], 'lineo', AYAR)
    expect(s?.pdfDil).toBe('tr')
    expect(s?.sayfa).toBeNull()
  })

  it('eşleşme yok, PDF yok, kök yok, kod boş ya da ham veri dizi değil: null', () => {
    expect(seriKatalogu([SATIR], 'baska-seri', AYAR)).toBeNull()
    expect(seriKatalogu([{ ...SATIR, pdf: null }], 'lineo', AYAR)).toBeNull()
    expect(seriKatalogu([SATIR], 'lineo', { pdfKok: null, kapakKok: null })).toBeNull()
    expect(seriKatalogu([SATIR], '  ', AYAR)).toBeNull()
    expect(seriKatalogu([SATIR], undefined, AYAR)).toBeNull()
    expect(seriKatalogu({ aile: 'lineo' }, 'lineo', AYAR)).toBeNull()
    expect(seriKatalogu([null, 3, { aile: 'x' }], 'x', AYAR)).toBeNull()
  })
})
