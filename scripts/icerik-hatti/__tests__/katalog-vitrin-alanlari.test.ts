import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { KATEGORI_SIRASI, LOGOLAR, argumanlar, hedefSatirlar, logoPlani, raporDenetle, sonDenetim, yedekDenetle } from '../katalog-vitrin-alanlari.mjs'
import { aileSatirlari } from '../katalog-m2-paket-kurallar.mjs'

const temiz = { ok: true, ozet: { toplam: 1, ekle: 0, guncelle: 1, degismez: 0, hata: 0, sil: 0 }, satirlar: [{ sira: 1, hatalar: [], fark: { logo_yol: {} } }] }

describe('katalog-vitrin-alanlari (KTL-154/155)', () => {
  it('12 ana kategori, prototip sırasında, yinelemesiz; satırlar yalnız kod + sira taşır', () => {
    expect(new Set(KATEGORI_SIRASI).size).toBe(12)
    const s = hedefSatirlar('sira')
    expect(s.map((x) => x.sira)).toEqual([10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120])
    expect(s[0]).toEqual({ kod: 'konut', sira: 10 })
    expect(s[11]).toEqual({ kod: 'kontrol', sira: 120 })
    expect(s.every((x) => Object.keys(x).join() === 'kod,sira')).toBe(true)
  })

  it('marka adı ve sırası: satırlar yalnız kod + tek kolon; sıra prototipteki', () => {
    expect(hedefSatirlar('marka-ad')).toEqual([
      { kod: 'vortice', ad: 'Vortice' }, { kod: 'seat', ad: 'SEAT' }, { kod: 'avens', ad: 'AVenS' },
      { kod: 'nicotra-gebhardt', ad: 'Nicotra Gebhardt' }, { kod: 'danfoss', ad: 'Danfoss' }, { kod: 'casals', ad: 'Casals' },
      { kod: 'flexiva', ad: 'Flexiva' },
    ])
    const s = hedefSatirlar('marka-sira')
    expect(s.map((x) => x.kod)).toEqual(['vortice', 'seat', 'avens', 'nicotra-gebhardt', 'danfoss', 'casals', 'flexiva'])
    expect(s.map((x) => x.sira)).toEqual([10, 20, 30, 40, 50, 60, 70])
  })

  it('seri kapağı: 4 seri, yalnız kod + kapak; paket yeniden üretilince kapak boşa dönmez', () => {
    const s = hedefSatirlar('seri-kapak')
    expect(s.map((x) => x.kod)).toEqual(['vortice-k-range', 'vortice-platt', 'vortice-penta', 'avens-qe-b-kasa'])
    expect(s.every((x) => Object.keys(x).join() === 'kod,kapak_gorsel_yol')).toBe(true)
    const katalog = { aile: { 'vortice-penta': { ad: 'Penta', m: 'vortice', g: '' }, 'vortice-x': { ad: 'X', m: 'vortice', g: '' } } }
    const adres = { aile: { 'vortice-penta': { tr: '/tr/a', en: '/en/a' }, 'vortice-x': { tr: '/tr/b', en: '/en/b' } } }
    const { satirlar } = aileSatirlari(katalog, adres, new Map())
    expect(satirlar.map((x) => x.kapak_gorsel_yol)).toEqual(['https://medya.venthub.com.tr/vortice-penta/VRT-12103.webp', null])
  })

  it('başka kipin yedeği reddedilir (üç kip aynı tabloyu kullanır)', () => {
    const is = { tablo: 'katalog_marka', kolon: 'ad', kiraci: 'k' }
    const yedek = { tablo: 'katalog_marka', kiraci: 'k', satirlar: [{ kod: 'seat', sira: 0 }] }
    expect(() => yedekDenetle(yedek, is)).toThrow(/yedeği değil/)
    expect(() => yedekDenetle({ ...yedek, satirlar: [{ kod: 'seat', ad: 'seat' }] }, is)).not.toThrow()
    expect(() => yedekDenetle({ ...yedek, satirlar: [] }, is)).toThrow()
    expect(() => yedekDenetle({ ...yedek, kiraci: 'x' }, is)).toThrow(/kiracı/)
  })

  it('özeti uyuşmayan logo dosyası reddedilir', () => {
    expect(() => logoPlani('yok', () => Buffer.from('başka dosya'))).toThrow(/özet uyuşmuyor/)
    expect(Object.keys(LOGOLAR)).toHaveLength(7)
  })

  it('logo anahtarı içerik adreslidir ve adres DB kısıtının desenine uyar', () => {
    const icerik = Buffer.from('x')
    const ozet = createHash('sha256').update(icerik).digest('hex')
    const asil = { ...LOGOLAR }
    for (const k of Object.keys(LOGOLAR)) LOGOLAR[k] = [asil[k][0], ozet]
    try {
      const plan = logoPlani('d', () => icerik)
      expect(plan[0].anahtar).toBe(`marka/vortice-${ozet.slice(0, 16)}.png`)
      for (const p of plan) expect(p.url).toMatch(/^https:\/\/medya\.venthub\.com\.tr\/[^\s"'()<>\\]+$/)
      expect(hedefSatirlar('logo', { plan })[0]).toEqual({ kod: 'vortice', logo_yol: plan[0].url })
    } finally {
      Object.assign(LOGOLAR, asil)
    }
  })

  it('yanlış yazılmış ya da değersiz bayrak ileri yazıma dönmez', () => {
    expect(argumanlar(['--is', 'logo', '--geri-al', 'y.json', '--yaz'])).toEqual({ is: 'logo', 'geri-al': 'y.json', yaz: true })
    for (const kotu of [['--geri-al'], ['--geri-al', '--yaz'], ['--geri-al=y.json'], ['--gerial', 'y.json'], ['y.json']]) {
      expect(() => argumanlar(kotu), kotu.join(' ')).toThrow()
    }
  })

  it('geri alma yedekteki değeri (null dahil) aynen gönderir', () => {
    expect(hedefSatirlar('logo', { yedek: { satirlar: [{ kod: 'seat', logo_yol: null }] } })).toEqual([{ kod: 'seat', logo_yol: null }])
  })

  it('kuru koşu: hedef dışı kolon, ekleme, hata ve eksik satır yakalanır', () => {
    expect(raporDenetle(temiz, 'logo_yol', 1)).toEqual([])
    expect(raporDenetle({ ...temiz, satirlar: [{ sira: 1, hatalar: [], fark: { ad: {} } }] }, 'logo_yol', 1)[0]).toMatch(/hedef dışı/)
    expect(raporDenetle({ ...temiz, ozet: { ...temiz.ozet, ekle: 1 } }, 'logo_yol', 1)[0]).toMatch(/EKLENİYOR/)
    expect(raporDenetle(temiz, 'logo_yol', 7)[0]).toMatch(/beklenen 7/)
    expect(raporDenetle({ ok: false, ozet: { toplam: 1, hata: 1 }, satirlar: [{ sira: 1, hatalar: ['panel kolonu'] }] }, 'sira', 1)[0]).toMatch(/panel kolonu/)
  })

  it('son denetim: yalnız hedef kolon ve updated_at değişebilir', () => {
    const once = [{ id: '1', kod: 'seat', ad: 'seat', sira: 0, updated_at: 'a' }, { id: '2', kod: 'diger', ad: 'd', sira: 0, updated_at: 'a' }]
    const hedef = [{ kod: 'seat', sira: 10 }]
    expect(sonDenetim(once, [{ ...once[0], sira: 10, updated_at: 'b' }, once[1]], hedef, 'sira')).toEqual([])
    expect(sonDenetim(once, once, hedef, 'sira')[0]).toMatch(/yazılmamış/)
    expect(sonDenetim(once, [{ ...once[0], sira: 10, ad: 'x' }, once[1]], hedef, 'sira')[0]).toMatch(/beklenmeyen/)
    expect(sonDenetim(once, [{ ...once[0], sira: 10 }, { ...once[1], sira: 5 }], hedef, 'sira')[0]).toMatch(/diger/)
  })
})
