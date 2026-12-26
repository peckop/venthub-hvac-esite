import { describe, expect, it } from 'vitest'

import { KULLANICI_ANAHTARLARI, kullaniciMetniDilden } from './metin-dilden'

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

describe('Kullanıcılar sözlük anahtarları (iki dil)', () => {
  it('TR ve EN farklı metin taşır (kalıp ve sayı anahtarları hariç)', () => {
    const tr = kullaniciMetniDilden('tr')
    const en = kullaniciMetniDilden('en')
    for (const k of ['ku.roller', 'ku.matris', 'ku.gunluk-b', 'sy.ku-roller-alt', 'sy.ku-gunluk-alt', 'ak.t-degisiklik'] as const) expect(en[k], k).not.toBe(tr[k])
  })
})
