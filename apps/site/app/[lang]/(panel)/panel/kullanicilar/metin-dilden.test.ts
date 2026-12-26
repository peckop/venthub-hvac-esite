import { describe, expect, it } from 'vitest'

import { KULLANICI_ANAHTARLARI, gunlukAltYazisi, kullaniciMetniDilden, rolAltYazisi } from './metin-dilden'

/**
 * Sözlük bağı (STS-135 PR-B): `kullaniciMetniDilden` sözlükte olmayan anahtarı SESSİZCE boş metin yapar (`?? ''`); boş başlık sayfada fark edilmez ama
 * erişilebilirlik ihlalidir (axe: empty-table-header, `ku.g-deg` kaydı). Bu kapı her anahtarın İKİ dilde dolu olmasını ölçer.
 */
describe.each([['tr'], ['en']] as const)('Kullanıcılar sözlük anahtarları (%s)', (dil) => {
  const metin = kullaniciMetniDilden(dil)

  it('hiçbir anahtar boş çözülmez', () => {
    const bos = KULLANICI_ANAHTARLARI.filter((k) => metin[k].trim() === '')
    expect(bos).toEqual([])
  })
})

describe('bölüm alt yazıları (prototip metni)', () => {
  it('rol alt yazısındaki sistem rolü sayısı veridekiyle DEĞİŞTİRİLİR (metin 7 der, veri 8)', () => {
    for (const dil of ['tr', 'en'] as const) {
      const m = kullaniciMetniDilden(dil)
      expect(m['ku.roller-alt']).toContain('7')
      const yeni = rolAltYazisi(m, 8)
      expect(yeni).toBe(m['ku.roller-alt'].replace('7', '8'))
      expect(yeni).not.toContain('7')
    }
  })

  it('günlük alt yazısında prototipin sunum notu ikinci cümle YAZILMAZ', () => {
    expect(kullaniciMetniDilden('tr')['ku.gunluk-alt']).toContain('Canlıda')
    expect(gunlukAltYazisi(kullaniciMetniDilden('tr'))).toBe('Son 30 gün: kim, ne zaman, hangi kayıtta ne değiştirdi (ayarlar dahil).')
    expect(gunlukAltYazisi(kullaniciMetniDilden('en'))).toBe('Last 30 days: who changed what and when (settings included).')
  })
})

describe('Kullanıcılar sözlük anahtarları (iki dil)', () => {
  it('TR ve EN farklı metin taşır (kalıp ve sayı anahtarları hariç)', () => {
    const tr = kullaniciMetniDilden('tr')
    const en = kullaniciMetniDilden('en')
    for (const k of ['ku.roller', 'ku.matris', 'ku.gunluk-b', 'ku.roller-alt', 'ku.gunluk-alt', 'ak.t-degisiklik'] as const) expect(en[k], k).not.toBe(tr[k])
  })
})
