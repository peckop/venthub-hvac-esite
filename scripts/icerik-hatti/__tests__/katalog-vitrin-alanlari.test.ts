import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { KATEGORI_SIRASI, LOGOLAR, argumanlar, hedefSatirlar, logoPlani, prototipAdlari, raporDenetle, sonDenetim, yedekDenetle } from '../katalog-vitrin-alanlari.mjs'
import { aileSatirlari, seriAdlari } from '../katalog-m2-paket-kurallar.mjs'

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

  const adKatalog = {
    aile: {
      k: { ad: 'Vortice K RANGE s.54–57', m: 'vortice', sAd: 'K', sAdEn: 'K' },
      seat: { ad: 'SEAT Serisi', m: 'seat', sAd: 'SEAT Serisi', sAdEn: 'SEAT Storm Jet' },
      yok: { ad: 'Eski Ad', m: 'vortice' },
    },
  }
  const adKart = { kok: [{ dal: [{ seri: [{ f: 'yok', marka: 'Vortice' }] }] }] }

  it('seri adı prototip kuralıyla: marka + kısa ad, "Serisi" atılır, marka iki kez yazılmaz, kaynak yoksa null', () => {
    expect(seriAdlari(adKatalog, adKart)).toEqual({
      k: { tr: 'Vortice K', en: 'Vortice K' },
      seat: { tr: 'SEAT', en: 'SEAT Storm Jet' },
      yok: { tr: null, en: null },
    })
    const adres = { aile: { k: { tr: '/tr/a', en: '/en/a' }, yok: { tr: '/tr/b', en: '/en/b' } } }
    const { satirlar } = aileSatirlari(adKatalog, adres, new Map(), adKart)
    expect(satirlar.map((x) => x.ad_tr)).toEqual(['Vortice K', 'Eski Ad'])
  })

  it('seri-adi: yalnız yayındaki ve farklı seriler; iki ad kolonu yedeklenir ve denetlenir', () => {
    const once = [
      { id: '1', kod: 'k', durum: 'yayinda', ad_tr: 'Vortice K RANGE s.54–57', ad_en: 'Vortice K RANGE s.54–57', slug_tr: 's', updated_at: 'a' },
      { id: '2', kod: 'seat', durum: 'taslak', ad_tr: 'SEAT Serisi', ad_en: 'x', slug_tr: 's', updated_at: 'a' },
      { id: '3', kod: 'yok', durum: 'yayinda', ad_tr: 'Eski Ad', ad_en: 'Old', slug_tr: 's', updated_at: 'a' },
    ]
    const hedef = hedefSatirlar('seri-adi', { mevcut: once, adlar: seriAdlari(adKatalog, adKart) })
    expect(hedef).toEqual([{ kod: 'k', ad_tr: 'Vortice K', ad_en: 'Vortice K' }])
    const kolon = ['ad_tr', 'ad_en']
    expect(sonDenetim(once, [{ ...once[0], ...hedef[0], updated_at: 'b' }, once[1], once[2]], hedef, kolon)).toEqual([])
    expect(sonDenetim(once, [{ ...once[0], ad_tr: 'Vortice K' }, once[1], once[2]], hedef, kolon)[0]).toMatch(/ad_en yazılmamış/)
    expect(raporDenetle({ ...temiz, satirlar: [{ sira: 1, hatalar: [], fark: { ad_tr: {}, slug_tr: {} } }] }, kolon, 1)[0]).toMatch(/hedef dışı kolon değişiyor: slug_tr/)
    const is = { tablo: 'katalog_aile', kolon, kiraci: 'k' }
    expect(() => yedekDenetle({ tablo: 'katalog_aile', kiraci: 'k', satirlar: [{ kod: 'k', ad_tr: 'a' }] }, is)).toThrow(/yedeği değil/)
    expect(hedefSatirlar('seri-adi', { yedek: { satirlar: [{ kod: 'k', ad_tr: 'a', ad_en: null }] } })).toEqual([{ kod: 'k', ad_tr: 'a', ad_en: null }])
  })

  it('özeti uyuşmayan adlandırma kaynağı reddedilir', () => {
    expect(() => prototipAdlari('yok', () => Buffer.from('{}'))).toThrow(/özet uyuşmuyor/)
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

  it('mekan-hikaye (KTL-172): 3 mahal, medya adresi kısıtına uyan tam adres, tam yalnız mağaza ve bina girişinde true', () => {
    const s = hedefSatirlar('mekan-hikaye')
    expect(s.map((x) => x.kod)).toEqual(['endustriyel-tesis', 'magaza-avm', 'bina-girisi'])
    expect(s.every((x) => /^https:\/\/medya\.venthub\.com\.tr\/[^\s"'()<>\\]+$/.test(x.hikaye_gorsel))).toBe(true)
    expect(s.map((x) => x.hikaye_tam)).toEqual([false, true, true])
    expect(s.every((x) => Object.keys(x).join() === 'kod,hikaye_gorsel,hikaye_tam')).toBe(true)
  })
})
