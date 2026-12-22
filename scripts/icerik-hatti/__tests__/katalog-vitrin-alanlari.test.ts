import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { KATEGORI_SIRASI, LOGOLAR, TUR_KAYNAGI, TUR_SIRASI, argumanlar, hedefSatirlar, logoPlani, prototipAdlari, raporDenetle, sonDenetim, turHedefleri, turKaynakDenetle, turKilidi, turOzeti, turYazimOnayi, turYedekDenetle, yedekDenetle } from '../katalog-vitrin-alanlari.mjs'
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

  describe('tur-sira (KTL-221, GR-44)', () => {
    const turler = Object.entries(TUR_SIRASI).flatMap(([ust, kodlar]) => kodlar.map((kod) => ({ kod, ust })))
    const ustKodlari = Object.keys(TUR_SIRASI)
    const mevcut = (sira: (k: string) => number = () => 0) => [
      ...ustKodlari.map((kod, i) => ({ id: `u${i}`, kod, kademe: 1, ust_id: null, sira: (i + 1) * 10 })),
      ...turler.map((t) => ({ id: `t-${t.kod}`, kod: t.kod, kademe: 2, ust_id: `u${ustKodlari.indexOf(t.ust)}`, sira: sira(t.kod) })),
    ]

    it('21 tür, ebeveyn içinde 10, 20, 30…; ticari fanda Kanal, Aksiyel, Radyal, Plug, Çatı, Hücreli, Tavan; satır yalnız kod + sira', () => {
      const s = hedefSatirlar('tur-sira')
      expect(s).toHaveLength(21)
      expect(new Set(s.map((x) => x.kod)).size).toBe(21)
      expect(s.every((x) => Object.keys(x).join() === 'kod,sira')).toBe(true)
      const ticari = TUR_SIRASI['ticari-fan']
      expect(ticari).toEqual(['duct-fans', 'axial-industrial-fans', 'centrifugal-fans', 'plug-fans', 'roof-fans', 'cabinet-fans', 'industrial-ceiling-fans'])
      expect(ticari.map((k) => s.find((x) => x.kod === k)?.sira)).toEqual([10, 20, 30, 40, 50, 60, 70])
      expect(s.find((x) => x.kod === 'shelter-ventilation')?.sira).toBe(10)
      expect(s.find((x) => x.kod === 'mekanik-aksesuar')?.sira).toBe(40)
    })

    it('prototip dosyası özeti sabit; sıra ya da özet sapınca reddedilir', () => {
      const g = { grup: Object.entries(TUR_SIRASI).map(([id, kodlar]) => ({ id, tur: kodlar.map((k) => ({ id: k })) })) }
      expect(() => turKaynakDenetle('x', () => Buffer.from(JSON.stringify(g)))).toThrow(/özet uyuşmuyor/)
      expect(TUR_KAYNAGI[1]).toMatch(/^[0-9a-f]{64}$/)
    })

    it('önceki değer kilidi: hepsi 0 ya da hedef temiz; değişmiş değer, eksik/fazla tür ve yanlış ebeveyn hiçbirini yazdırmaz', () => {
      expect(turKilidi(mevcut())).toEqual([])
      const hedef = new Map(turHedefleri().map((t) => [t.kod, t.sira]))
      expect(turKilidi(mevcut((k) => hedef.get(k) ?? 0))).toEqual([])
      expect(turKilidi(mevcut((k) => (k === 'duct-fans' ? 999 : 0)))[0]).toMatch(/duct-fans: sira 999/)
      expect(turKilidi(mevcut().filter((s) => s.kod !== 'chimney-fans'))[0]).toMatch(/chimney-fans: canlıda yok/)
      expect(turKilidi([...mevcut(), { id: 'x', kod: 'yeni-tur', kademe: 2, ust_id: 'u0', sira: 0 }])[0]).toMatch(/yeni-tur: canlıda var, pakette yok/)
      const yanlis = mevcut().map((s) => (s.kod === 'plug-fans' ? { ...s, ust_id: 'u0' } : s))
      expect(turKilidi(yanlis)[0]).toMatch(/plug-fans: ebeveyn konut, beklenen ticari-fan/)
    })

    it('yazım onayı: kuru koşu onay istemez; yazım özet olmadan ve yanlış özetle reddedilir; başlık özeti ve onay numarası pakete bağlı', () => {
      expect(() => turYazimOnayi({ is: 'tur-sira', yaz: false })).not.toThrow()
      expect(() => turYazimOnayi({ is: 'marka-sira', yaz: true })).not.toThrow()
      expect(() => turYazimOnayi({ is: 'tur-sira', yaz: true })).toThrow(/--beklenen-ozet/)
      expect(() => turYazimOnayi({ is: 'tur-sira', yaz: true, 'beklenen-ozet': 'a'.repeat(64) })).toThrow(/eşleşmiyor/)
      const kaynak = readFileSync(join(__dirname, '..', 'katalog-vitrin-alanlari.mjs'), 'utf8')
      expect(/^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*$/m.exec(kaynak)?.[1]).toBe(turOzeti())
      expect(/OPS-ONAY-NO:[ \t]*(\d+)/.exec(kaynak)?.[1]).toBe('821')
    })

    it('yazımda --kaynak-dizin zorunlu (geri almada değil): doğru özetle bile prototipsiz yazım reddedilir', () => {
      expect(() => turYazimOnayi({ is: 'tur-sira', yaz: true, 'beklenen-ozet': turOzeti() })).toThrow(/--kaynak-dizin zorunlu/)
    })

    it('geri alma yedeği yalnız 21 türü taşır: başka kipin (sira) yedeği, eksik, fazla, tekrar ve yabancı değer reddedilir', () => {
      const temiz = { satirlar: turHedefleri().map(({ kod }) => ({ kod, sira: 0 })) }
      expect(turYedekDenetle(temiz)).toEqual([])
      expect(turYedekDenetle({ satirlar: turHedefleri().map(({ kod, sira }) => ({ kod, sira })) })).toEqual([])
      const sira = { satirlar: [{ kod: 'konut', sira: 10 }, { kod: 'ticari-fan', sira: 20 }] }
      expect(turYedekDenetle(sira).join('\n')).toMatch(/konut: yedekte var, 21 türün biri değil/)
      expect(turYedekDenetle(sira).join('\n')).toMatch(/duct-fans: 21 türten biri yedekte yok/)
      expect(turYedekDenetle({ satirlar: [...temiz.satirlar, { kod: 'duct-fans', sira: 0 }] }).join('\n')).toMatch(/tekrar/)
      expect(turYedekDenetle({ satirlar: temiz.satirlar.map((s) => (s.kod === 'duct-fans' ? { ...s, sira: 55 } : s)) }).join('\n')).toMatch(/duct-fans: yedekteki sira 55/)
    })

    it('geri alma yedeği önceki değeri (0) aynen gönderir; özet bayrağı bilinir', () => {
      const yedek = { satirlar: [{ kod: 'duct-fans', sira: 0 }, { kod: 'chimney-fans', sira: 0 }] }
      expect(hedefSatirlar('tur-sira', { yedek })).toEqual([{ kod: 'duct-fans', sira: 0 }, { kod: 'chimney-fans', sira: 0 }])
      expect(argumanlar(['--is', 'tur-sira', '--beklenen-ozet', 'abc', '--yaz'])).toMatchObject({ is: 'tur-sira', 'beklenen-ozet': 'abc', yaz: true })
    })
  })
})
