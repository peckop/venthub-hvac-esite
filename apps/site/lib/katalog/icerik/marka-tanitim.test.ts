import { describe, expect, it } from 'vitest'
import { hamTohum } from '@/lib/rota/ham-tohum'
import { dogrulanmisKunye, markaTanitimi, tanitimKayitlari } from './marka-tanitim'

/**
 * URN-202 (KTL-204 bölüm 7.1): marka tanıtım verisinin kuralları. Beklenen değerler bilerek düz yazıdır (bağımsız kaynak: KTL-204 hüküm tablosu).
 * Doğrulayıcı (`tanitimKayitlari`) iyi ve kötü sentetik girdiyle sınanır; gerçek veri dosyası da aynı kurallardan geçer.
 */
const MARKALAR = ['avens', 'casals', 'danfoss', 'flexiva', 'nicotra-gebhardt', 'seat', 'vortice'] as const
const DILLER = ['tr', 'en'] as const

/** Gerçek verideki tüm metinler (başlık, paragraf, kilometre, künye) tek dizide. */
function tumMetin(): string {
  const parcalar: string[] = []
  for (const slug of MARKALAR) {
    for (const dil of DILLER) {
      const t = markaTanitimi(slug, dil)
      if (t === null) continue
      parcalar.push(t.baslik, ...t.paragraf.map((p) => p.m), ...t.kilometre.flatMap((k) => [k.y, k.m]))
      parcalar.push(...dogrulanmisKunye(slug, dil).map((k) => k.deger))
    }
  }
  return parcalar.join('\n')
}

describe('gerçek veri: yedi marka, iki dil', () => {
  it('veri dosyasındaki markalar rota tablosundaki markalarla aynı kümedir', () => {
    const tablo = Object.keys(hamTohum().marka).filter((k) => !k.startsWith('_')).sort()
    expect(tablo).toEqual([...MARKALAR])
  })

  it('her markanın iki dilde tanıtımı vardır; her paragraf ve kilometre satırı en az bir https kaynağı taşır', () => {
    for (const slug of MARKALAR) {
      for (const dil of DILLER) {
        const t = markaTanitimi(slug, dil)
        expect(t, `${slug}/${dil}`).not.toBeNull()
        expect(t?.baslik.length).toBeGreaterThan(0)
        expect(t?.paragraf.length).toBeGreaterThan(0)
        for (const oge of [...(t?.paragraf ?? []), ...(t?.kilometre ?? [])]) {
          expect(oge.k.length, `${slug}/${dil}: ${oge.m}`).toBeGreaterThan(0)
          for (const adres of oge.k) expect(adres).toMatch(/^https:\/\/\S+$/)
        }
      }
    }
  })

  it('TR ve EN aynı yapıdadır: aynı paragraf sayısı, aynı kilometre sayısı, aynı kaynak adresleri, aynı künye alanları', () => {
    for (const slug of MARKALAR) {
      const tr = markaTanitimi(slug, 'tr')
      const en = markaTanitimi(slug, 'en')
      expect(en?.paragraf.length, slug).toBe(tr?.paragraf.length)
      expect(en?.kilometre.length, slug).toBe(tr?.kilometre.length)
      expect(en?.paragraf.map((p) => p.k.length), slug).toEqual(tr?.paragraf.map((p) => p.k.length))
      expect(dogrulanmisKunye(slug, 'en').map((k) => k.alan), slug).toEqual(dogrulanmisKunye(slug, 'tr').map((k) => k.alan))
    }
  })

  it('resmî olmayan kaynak yok: Vikipedi, ISIB, basın ve haber siteleri, ölü bağlantı', () => {
    const adresler: string[] = []
    for (const slug of MARKALAR) {
      for (const dil of DILLER) {
        const t = markaTanitimi(slug, dil)
        adresler.push(...(t?.paragraf.flatMap((p) => p.k) ?? []), ...(t?.kilometre.flatMap((k) => k.k) ?? []), ...dogrulanmisKunye(slug, dil).map((k) => k.kaynak))
      }
    }
    expect(adresler.length).toBeGreaterThan(0)
    for (const yasak of ['wikipedia', 'isib.org', 'tesisatmarket', 'fondazionefiera', 'regalrexnord', 'vortice_acquires_casals_4']) {
      expect(adresler.filter((a) => a.includes(yasak)), yasak).toEqual([])
    }
  })

  it('OPS kararı: siteye yazılmayacak ifadeler veride yoktur (klima santrali, Barselona, SEAT 1968, Waldenburg, yüksek verimli, Fransa\'da şirketi, aşınmaya)', () => {
    const metin = tumMetin().toLocaleLowerCase('tr')
    for (const yasak of ['klima santral', 'barselona', 'barcelona', '1968', 'waldenburg', 'yüksek verimli', 'high-efficiency', 'high efficiency', 'fransa, birleşik krallık', 'subsidiaries in france', 'aşınmaya', 'abrasion']) {
      expect(metin, yasak).not.toContain(yasak)
    }
    expect(metin).not.toContain('merkez ofisi')
    expect(metin).not.toContain('head offices')
  })

  it('düzeltmeler: SEAT "korozyona dayanıklı", Nicotra menşei "Almanya ve İtalya", AVenS "sunuyor" (üretiyor yok), Danfoss "1940\'larda", Vortice "Paris\'te şube"', () => {
    const seat = markaTanitimi('seat', 'tr')?.paragraf.map((p) => p.m).join(' ') ?? ''
    expect(seat).toContain('korozyona dayanıklı')
    expect(dogrulanmisKunye('nicotra-gebhardt', 'tr').find((k) => k.alan === 'mensei')?.deger).toBe('Almanya ve İtalya')
    expect(dogrulanmisKunye('nicotra-gebhardt', 'en').find((k) => k.alan === 'mensei')?.deger).toBe('Germany and Italy')
    const avens = markaTanitimi('avens', 'tr')?.paragraf.map((p) => p.m).join(' ') ?? ''
    expect(avens).toContain('sunuyor')
    expect(avens).not.toContain('üretiyor')
    const danfoss = markaTanitimi('danfoss', 'tr')
    expect((danfoss?.paragraf.map((p) => p.m).join(' ') ?? '')).toContain("1940'larda")
    expect(danfoss?.kilometre.some((k) => k.y === "1940'lar")).toBe(true)
    const vortice = markaTanitimi('vortice', 'tr')
    expect(vortice?.kilometre.find((k) => k.y === '1974')?.m).toBe("Paris'te şube")
  })

  it('künye yalnız doğrulanmış alanlar: SEAT kuruluşsuz, AVenS yalnız kuruluş, Flexiva künyesiz, Vortice dört satır; her satır kaynaklı', () => {
    expect(dogrulanmisKunye('seat', 'tr').map((k) => k.alan)).toEqual(['mensei', 'merkez'])
    expect(dogrulanmisKunye('avens', 'tr').map((k) => k.alan)).toEqual(['kurulus'])
    expect(dogrulanmisKunye('flexiva', 'tr')).toEqual([])
    expect(dogrulanmisKunye('vortice', 'tr').map((k) => k.alan)).toEqual(['mensei', 'kurulus', 'merkez', 'grup'])
    for (const slug of MARKALAR) for (const k of dogrulanmisKunye(slug, 'tr')) expect(k.kaynak).toMatch(/^https:\/\//)
  })
})

describe('doğrulayıcı: kaynaksız ya da bozuk öğe sessizce elenir (sentetik iyi ve kötü girdi)', () => {
  const iyi = { m: 'Metin', k: ['https://ornek.example/a'] }

  it('kaynaksız paragraf, boş metin, geçersiz şema ve kaynaksız kilometre çizilmez', () => {
    const kayit = tanitimKayitlari({
      marka: {
        x: {
          kunye: [],
          tr: {
            baslik: 'X hakkında',
            paragraf: [iyi, { m: 'Kaynaksız', k: [] }, { m: 'Kötü şema', k: ['javascript:alert(1)', 'ftp://x'] }, { m: '  ', k: ['https://ornek.example/b'] }, { k: ['https://ornek.example/c'] }],
            kilometre: [{ y: '2000', ...iyi }, { y: '2001', m: 'Kaynaksız', k: [] }, { m: 'Yılsız', k: ['https://ornek.example/d'] }],
          },
          en: { baslik: 'About X', paragraf: [], kilometre: [] },
        },
      },
    })
    const t = markaTanitimi('x', 'tr', kayit)
    expect(t?.paragraf).toEqual([iyi])
    expect(t?.kilometre.map((k) => k.y)).toEqual(['2000'])
    // Hiç kaynaklı öğe kalmayan dil: bölüm yok (null).
    expect(markaTanitimi('x', 'en', kayit)).toBeNull()
  })

  it('başlıksız kayıt, hiç öğesi kalmayan kayıt ve kayıtsız marka null; bozuk üst yapı boş harita', () => {
    const kayit = tanitimKayitlari({ marka: { a: { tr: { paragraf: [iyi] } }, b: { tr: { baslik: 'B', paragraf: [{ m: 'x', k: [] }] } } } })
    expect(markaTanitimi('a', 'tr', kayit)).toBeNull()
    expect(markaTanitimi('b', 'tr', kayit)).toBeNull()
    expect(markaTanitimi('yok', 'tr', kayit)).toBeNull()
    for (const bozuk of [null, undefined, 3, 'x', [], {}, { marka: [] }, { marka: 'x' }]) expect(tanitimKayitlari(bozuk).size).toBe(0)
  })

  it('künye: kaynaksız ya da değeri boş satır elenir, alan başına ilk geçerli satır alınır, sıra sabittir (menşei, kuruluş, merkez, grup)', () => {
    const kayit = tanitimKayitlari({
      marka: {
        x: {
          kunye: [
            { alan: 'grup', tr: 'G', en: 'G', kaynak: 'https://ornek.example/g' },
            { alan: 'mensei', tr: 'Kaynaksız', en: 'No source' },
            { alan: 'mensei', tr: '  ', en: 'Blank', kaynak: 'https://ornek.example/m1' },
            { alan: 'mensei', tr: 'İlk', en: 'First', kaynak: 'https://ornek.example/m2' },
            { alan: 'mensei', tr: 'İkinci', en: 'Second', kaynak: 'https://ornek.example/m3' },
            { alan: 'bilinmeyen', tr: 'Z', en: 'Z', kaynak: 'https://ornek.example/z' },
            { alan: 'kurulus', tr: '1999', kaynak: 'https://ornek.example/k' },
          ],
        },
      },
    })
    expect(dogrulanmisKunye('x', 'tr', kayit).map((k) => [k.alan, k.deger])).toEqual([['mensei', 'İlk'], ['kurulus', '1999'], ['grup', 'G']])
    // EN değeri olmayan alan EN'de çizilmez (TR ödünç alınmaz).
    expect(dogrulanmisKunye('x', 'en', kayit).map((k) => [k.alan, k.deger])).toEqual([['mensei', 'Blank'], ['grup', 'G']])
    expect(dogrulanmisKunye('yok', 'tr', kayit)).toEqual([])
  })

  it('girdi değişmez', () => {
    const ham = { marka: { x: { kunye: [], tr: { baslik: 'X', paragraf: [iyi, { m: 'k', k: [] }], kilometre: [] } } } }
    const once = JSON.stringify(ham)
    tanitimKayitlari(ham)
    expect(JSON.stringify(ham)).toBe(once)
  })
})
