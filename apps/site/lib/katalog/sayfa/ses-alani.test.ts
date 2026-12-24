import { describe, expect, it } from 'vitest'
import { SES_ANAHTARLARI } from './ses-alani'
import { bulucuDegerleri } from './tur-bulucu'
import { kartDegerleri } from './kart-ozellikleri'
import { teknikSayi } from './tur-sayfasi'

describe('ses alanı sırası (OPS-802)', () => {
  it('3 m alanı önce, eski alan yedek', () => {
    expect(SES_ANAHTARLARI).toEqual(['noise_lpa_3m_db', 'noise_level_db_a'])
  })

  it('kart, süzgeç ve grup okuyucusu aynı modelde aynı değeri görür (VRT-17160: eski 26,1, doğru 35,3)', () => {
    const teknik = { noise_level_db_a: 26.1, noise_lpa_3m_db: 35.3 }
    expect(kartDegerleri(teknik, ['ses'], 'tr')[0]?.v).toBe('35,3')
    expect(teknikSayi(teknik, SES_ANAHTARLARI)).toBe(35.3)
    expect(bulucuDegerleri(teknik).ses).toBe('a')
  })

  it('ısı geri kazanım modelleri gibi yalnız 3 m değeri olan kayıtta da okunur; yalnız eski değer varsa yedek devreye girer', () => {
    expect(teknikSayi({ noise_lpa_3m_db: 31 }, SES_ANAHTARLARI)).toBe(31)
    expect(kartDegerleri({ noise_lpa_3m_db: 31 }, ['ses'], 'tr')[0]?.v).toBe('31')
    expect(teknikSayi({ noise_level_db_a: 40 }, SES_ANAHTARLARI)).toBe(40)
  })
})
