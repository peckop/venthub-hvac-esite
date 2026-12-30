import { beforeEach, describe, expect, it, vi } from 'vitest'

import { adetSiniriAsildi, kalemAdi, kalemAdresi, LISTE_ANAHTARI, listeDeposu } from './liste-deposu'

const fan = { sku: 'VRT-1', adlar: { tr: 'Kanal Fanı', en: 'Duct Fan' }, foto: '/f.webp' }

beforeEach(() => window.localStorage.clear())

describe('listeDeposu', () => {
  it('storage dinleyicisi yalnız abone varken bağlıdır: kurulum bağlamaz, son abone ayrılınca hepsi bırakılır, tekrar kurulan depolar dinleyici biriktirmez', () => {
    const ekle = vi.spyOn(window, 'addEventListener')
    const kaldir = vi.spyOn(window, 'removeEventListener')
    const sayi = (m: typeof ekle) => m.mock.calls.filter((c) => c[0] === 'storage').length
    for (let i = 0; i < 5; i++) listeDeposu().ekle(fan)
    expect(sayi(ekle)).toBe(0)
    const depo = listeDeposu()
    const a = depo.abone(() => undefined)
    const b = depo.abone(() => undefined)
    const baglanan = sayi(ekle)
    expect(baglanan).toBeGreaterThan(0)
    a()
    expect(sayi(kaldir)).toBe(0)
    b()
    expect(sayi(kaldir)).toBe(baglanan)
    ekle.mockRestore()
    kaldir.mockRestore()
  })

  it('ekler, aynı ürünü ikinci kez eklemek adedi artırır ve yeni depo örneği aynı listeyi okur', () => {
    const depo = listeDeposu()
    depo.ekle(fan)
    depo.ekle(fan)
    expect(listeDeposu().al()).toEqual([{ sku: 'VRT-1', adet: 2, ad_tr: 'Kanal Fanı', ad_en: 'Duct Fan', foto: '/f.webp' }])
    expect(depo.adet('VRT-1')).toBe(2)
    expect(depo.adet('yok')).toBe(0)
  })

  it('topluEkle: yeni satırı adetle ekler, var olanın adedine EKLER (üstüne yazmaz), kodsuz öğeyi atlar, aynı kodu toplar ve kaydı korur', () => {
    const depo = listeDeposu()
    depo.ekle(fan) // VRT-1 adet 1
    const sayi = depo.topluEkle([
      { ...fan, adet: 3 },
      { sku: 'VRT-2', adlar: { tr: 'Menfez', en: null }, adet: 2 },
      { sku: 'VRT-2', adlar: { tr: 'Menfez', en: null }, adet: 4 },
      { sku: '', adlar: { tr: 'Kodsuz', en: null }, adet: 9 },
    ])
    expect(sayi).toBe(2)
    expect(depo.al().map((k) => [k.sku, k.adet])).toEqual([
      ['VRT-1', 4],
      ['VRT-2', 6],
    ])
    expect(depo.al()[0]?.foto).toBe('/f.webp')
  })

  it('topluEkle: adet en az 1 ve en çok 999 (yazma tavanı; bozuk adet 1 sayılır); geçerli öğe yoksa 0 döner ve depoya DOKUNMAZ', () => {
    const depo = listeDeposu()
    depo.topluEkle([{ sku: 'A', adlar: { tr: null, en: null }, adet: 0 }, { sku: 'B', adlar: { tr: null, en: null }, adet: 99999 }, { sku: 'C', adlar: { tr: null, en: null }, adet: Number.NaN }])
    expect(depo.al().map((k) => [k.sku, k.adet])).toEqual([['A', 1], ['B', 999], ['C', 1]])
    localStorage.clear()
    const yaz = vi.spyOn(Storage.prototype, 'setItem')
    expect(depo.topluEkle([])).toBe(0)
    expect(depo.topluEkle([{ sku: '', adlar: { tr: null, en: null }, adet: 2 }])).toBe(0)
    expect(yaz).not.toHaveBeenCalled()
    yaz.mockRestore()
  })

  it('topluEkle: tek yazım, tek bildirim (yarım liste kalmaz)', () => {
    const depo = listeDeposu()
    const dinleyen = vi.fn()
    const birak = depo.abone(dinleyen)
    depo.topluEkle([{ sku: 'A', adlar: { tr: null, en: null }, adet: 1 }, { sku: 'B', adlar: { tr: null, en: null }, adet: 1 }])
    expect(dinleyen).toHaveBeenCalledTimes(1)
    birak()
  })

  describe('uzerineYaz: çok ürünlü, atomik (STS-168, HS3-185/186/188)', () => {
    const jet = { sku: 'JET-1', adlar: { tr: 'Jet Fan', en: 'Jet Fan' } }
    const egzoz = { sku: 'EGZ-1', adlar: { tr: 'Ana Egzoz', en: 'Main Exhaust' } }
    const liste = (depo: ReturnType<typeof listeDeposu>) => depo.al().map((k) => [k.sku, k.adet])

    it('listede olanın adedi TOPLANMAZ, üzerine yazılır (ad/foto korunur); olmayan eklenir; sonuç ürün başına eklendi/güncellendi', () => {
      const depo = listeDeposu()
      depo.ekle(fan)
      depo.ekle(fan) // 2
      const s = depo.uzerineYaz([{ sku: 'VRT-1', adlar: { tr: null, en: null }, adet: 5 }, { ...jet, adet: 4 }])
      expect(s).toEqual({
        tamam: true,
        satirlar: [
          { sku: 'VRT-1', sonuc: 'guncellendi', adet: 5 },
          { sku: 'JET-1', sonuc: 'eklendi', adet: 4 },
        ],
      })
      expect(depo.al()).toEqual([
        { sku: 'VRT-1', adet: 5, ad_tr: 'Kanal Fanı', ad_en: 'Duct Fan', foto: '/f.webp' },
        { sku: 'JET-1', adet: 4, ad_tr: 'Jet Fan', ad_en: 'Jet Fan' },
      ])
    })

    it('jet fan ve ana egzoz AYRI satırdır (HS3-185); aynı adetle ikinci kez yazmak yine "güncellendi"', () => {
      const depo = listeDeposu()
      depo.uzerineYaz([{ ...jet, adet: 6 }, { ...egzoz, adet: 2 }])
      expect(liste(depo)).toEqual([['JET-1', 6], ['EGZ-1', 2]])
      const s = depo.uzerineYaz([{ ...jet, adet: 6 }, { ...egzoz, adet: 3 }])
      expect(s.tamam && s.satirlar.map((x) => x.sonuc)).toEqual(['guncellendi', 'guncellendi'])
      expect(liste(depo)).toEqual([['JET-1', 6], ['EGZ-1', 3]])
    })

    it('iki ürünlü yazım: depoya TEK yazım ve dinleyiciye TEK bildirim', () => {
      const depo = listeDeposu()
      depo.ekle(fan)
      const dinleyen = vi.fn()
      const birak = depo.abone(dinleyen)
      dinleyen.mockClear()
      const yaz = vi.spyOn(Storage.prototype, 'setItem')
      depo.uzerineYaz([{ ...jet, adet: 2 }, { ...egzoz, adet: 3 }])
      expect(yaz).toHaveBeenCalledTimes(1)
      expect(dinleyen).toHaveBeenCalledTimes(1)
      yaz.mockRestore()
      birak()
    })

    it('999 aşılırsa KIRPMAZ: hata döner, liste aynı kalır, depoya yazılmaz ve kimse haberdar olmaz (atomik: sıradaki geçerli satır da yazılmaz)', () => {
      const depo = listeDeposu()
      depo.ekle(fan)
      const once = window.localStorage.getItem(LISTE_ANAHTARI)
      const dinleyen = vi.fn()
      const birak = depo.abone(dinleyen)
      dinleyen.mockClear()
      const yaz = vi.spyOn(Storage.prototype, 'setItem')
      expect(depo.uzerineYaz([{ ...jet, adet: 3 }, { ...egzoz, adet: 1000 }])).toEqual({ tamam: false, hata: 'adet-siniri', sku: 'EGZ-1' })
      expect(depo.uzerineYaz([{ ...egzoz, adet: 1000 }, { ...jet, adet: 3 }])).toEqual({ tamam: false, hata: 'adet-siniri', sku: 'EGZ-1' })
      expect(yaz).not.toHaveBeenCalled()
      expect(dinleyen).not.toHaveBeenCalled()
      expect(window.localStorage.getItem(LISTE_ANAHTARI)).toBe(once)
      expect(depo.uzerineYaz([{ ...jet, adet: 999 }]).tamam).toBe(true)
      yaz.mockRestore()
      birak()
    })

    it('geçersiz girdi hata verir ve hiçbir şey yazmaz: boş küme, boş kod, 0, kesirli, NaN, tekrarlanan kod', () => {
      const depo = listeDeposu()
      depo.ekle(fan)
      const once = window.localStorage.getItem(LISTE_ANAHTARI)
      expect(depo.uzerineYaz([])).toEqual({ tamam: false, hata: 'bos' })
      for (const adet of [0, -1, 1.5, Number.NaN]) expect(depo.uzerineYaz([{ ...jet, adet }]), String(adet)).toMatchObject({ tamam: false, hata: 'gecersiz' })
      expect(depo.uzerineYaz([{ sku: '', adlar: { tr: 'x', en: 'x' }, adet: 2 }])).toMatchObject({ tamam: false, hata: 'gecersiz' })
      expect(depo.uzerineYaz([{ ...jet, adet: 2 }, { ...jet, adet: 3 }])).toEqual({ tamam: false, hata: 'tekrar', sku: 'JET-1' })
      expect(window.localStorage.getItem(LISTE_ANAHTARI)).toBe(once)
    })

    it('depo kapalıyken (yazma hatası ya da depo yok) hata döner; liste ve bellek değişmez, bildirim yok', () => {
      for (const depolama of [
        () => ({ getItem: () => null, setItem: () => { throw new Error('kota') }, removeItem: () => undefined }),
        () => null,
      ]) {
        const depo = listeDeposu(depolama)
        const dinleyen = vi.fn()
        const birak = depo.abone(dinleyen)
        dinleyen.mockClear()
        expect(depo.uzerineYaz([{ ...jet, adet: 2 }])).toEqual({ tamam: false, hata: 'depo-kapali' })
        expect(depo.al()).toEqual([])
        expect(dinleyen).not.toHaveBeenCalled()
        birak()
      }
    })

    it('eski kayıttaki 999 üstü adet açık eylemle düşürülebilir; kart/seri/model yolu (ekle) toplamaya devam eder', () => {
      window.localStorage.setItem(LISTE_ANAHTARI, JSON.stringify([{ sku: 'ESKI-1', adet: 5000 }]))
      const depo = listeDeposu()
      expect(depo.uzerineYaz([{ sku: 'ESKI-1', adlar: { tr: null, en: null }, adet: 7 }]).tamam).toBe(true)
      expect(depo.adet('ESKI-1')).toBe(7)
      depo.ekle({ sku: 'ESKI-1', adlar: { tr: null, en: null } })
      expect(depo.adet('ESKI-1')).toBe(8)
    })
  })

  it('adet en az 1 tam sayıdır', () => {
    const depo = listeDeposu()
    depo.ekle(fan)
    depo.adetYaz('VRT-1', 0)
    expect(depo.adet('VRT-1')).toBe(1)
    depo.adetYaz('VRT-1', 3.7)
    expect(depo.adet('VRT-1')).toBe(3)
    depo.adetYaz('VRT-1', Number.NaN)
    expect(depo.adet('VRT-1')).toBe(1)
  })

  it('siler; geri alınan satır adı ve fotoğrafıyla döner', () => {
    const depo = listeDeposu()
    depo.ekle(fan)
    depo.sil('VRT-1')
    expect(depo.al()).toEqual([])
    depo.geriKoy('VRT-1', 4)
    expect(depo.al()).toEqual([{ sku: 'VRT-1', adet: 4, ad_tr: 'Kanal Fanı', ad_en: 'Duct Fan', foto: '/f.webp' }])
  })

  it('temizlenen liste geri alınabilir', () => {
    const depo = listeDeposu()
    depo.ekle(fan)
    depo.temizle()
    expect(depo.al()).toEqual([])
    depo.geriKoy('VRT-1', 1)
    expect(depo.adet('VRT-1')).toBe(1)
  })

  it('ad dile göre seçilir; o dilde ad yoksa diğer dil değil ürün kodu yazılır', () => {
    expect(kalemAdi({ sku: 'X', ad_tr: 'Fan', ad_en: 'Blower' }, 'en')).toBe('Blower')
    expect(kalemAdi({ sku: 'X', ad_tr: 'Fan', ad_en: null }, 'en')).toBe('X')
  })

  it('bozuk kayıt sayfayı düşürmez: geçersiz satır atılır', () => {
    for (const ham of ['{', '"metin"', '{"a":1}', 'null']) {
      window.localStorage.setItem(LISTE_ANAHTARI, ham)
      expect(listeDeposu().al()).toEqual([])
    }
    window.localStorage.setItem(LISTE_ANAHTARI, JSON.stringify([null, { adet: 2 }, { sku: 'A', adet: -5 }, { sku: 'A', adet: 9 }]))
    expect(listeDeposu().al()).toEqual([{ sku: 'A', adet: 1, ad_tr: null, ad_en: null }])
  })

  it('eski kayıttaki 999 üstü adet okunurken KESİLMEZ ve işaretlenir; yazma tavanı 999', () => {
    window.localStorage.setItem(LISTE_ANAHTARI, JSON.stringify([{ sku: 'ESKI-1', adet: 5000 }, { sku: 'DEV-1', adet: 70000 }]))
    const eski = listeDeposu().al()
    expect(eski.map((k) => k.adet)).toEqual([5000, 9999])
    expect(adetSiniriAsildi(eski)).toBe(true)
    expect(adetSiniriAsildi([{ adet: 999 }])).toBe(false)
    const depo = listeDeposu()
    depo.adetYaz('ESKI-1', 5000)
    expect(depo.adet('ESKI-1')).toBe(999)
    expect(adetSiniriAsildi(depo.al())).toBe(true)
    depo.adetYaz('DEV-1', 999)
    expect(adetSiniriAsildi(depo.al())).toBe(false)
  })

  it('eski 999 üstü adet üç yolda sessizce 999\'a İNMEZ: geri koyma, ekle (+1) ve saklanandan geri alma', () => {
    window.localStorage.setItem(LISTE_ANAHTARI, JSON.stringify([{ sku: 'ESKI-1', adet: 5000 }]))
    const depo = listeDeposu()
    // (a) sil + geri koy: panel adedi 5000 olarak geri verir.
    depo.sil('ESKI-1')
    depo.geriKoy('ESKI-1', 5000)
    expect(depo.adet('ESKI-1')).toBe(5000)
    // (b1) ekle: 5000 + 1 → 5001 (999'a düşmez); üst sınır 9999.
    depo.ekle({ sku: 'ESKI-1', adlar: { tr: null, en: null } })
    expect(depo.adet('ESKI-1')).toBe(5001)
    window.localStorage.setItem(LISTE_ANAHTARI, JSON.stringify([{ sku: 'ESKI-1', adet: 9999 }]))
    depo.ekle({ sku: 'ESKI-1', adlar: { tr: null, en: null } })
    expect(depo.adet('ESKI-1')).toBe(9999)
    // (b2) saklaGeri: listede aynı kod 5000 iken saklanan 3 adet eklenince 5003 olur.
    window.localStorage.setItem(LISTE_ANAHTARI, JSON.stringify([{ sku: 'ESKI-1', adet: 5000 }]))
    window.localStorage.setItem('vh-sakla', JSON.stringify([{ sku: 'ESKI-1', adet: 3 }]))
    depo.saklaGeri('ESKI-1')
    expect(depo.adet('ESKI-1')).toBe(5003)
    // Normal aralıkta yazma tavanı 999 kalır.
    window.localStorage.setItem(LISTE_ANAHTARI, JSON.stringify([{ sku: 'N-1', adet: 998 }]))
    depo.ekle({ sku: 'N-1', adlar: { tr: null, en: null } })
    depo.ekle({ sku: 'N-1', adlar: { tr: null, en: null } })
    expect(depo.adet('N-1')).toBe(999)
  })

  it('silProjede: yalnız verilen projenin hücresinden siler; öbür projenin aynı kodlu satırı kalır; silinmiş proje hiçbir şeye dokunmaz', () => {
    window.localStorage.setItem('vh-projeler', JSON.stringify([{ id: 'p1', ad: 'P1' }]))
    window.localStorage.setItem(LISTE_ANAHTARI, JSON.stringify([{ sku: 'A-1', adet: 1 }]))
    window.localStorage.setItem(`${LISTE_ANAHTARI}:p1`, JSON.stringify([{ sku: 'A-1', adet: 2 }, { sku: 'B-2', adet: 1 }]))
    const depo = listeDeposu()
    depo.silProjede('A-1', '')
    expect(JSON.parse(window.localStorage.getItem(LISTE_ANAHTARI) ?? '[]')).toEqual([])
    expect(JSON.parse(window.localStorage.getItem(`${LISTE_ANAHTARI}:p1`) ?? '[]')).toHaveLength(2)
    depo.silProjede('A-1', 'yok-boyle-proje')
    expect(JSON.parse(window.localStorage.getItem(`${LISTE_ANAHTARI}:p1`) ?? '[]')).toHaveLength(2)
    depo.silProjede('A-1', 'p1')
    expect(JSON.parse(window.localStorage.getItem(`${LISTE_ANAHTARI}:p1`) ?? '[]').map((k: { sku: string }) => k.sku)).toEqual(['B-2'])
    // "Geri al" silindiği projeye döner.
    depo.geriKoy('A-1', 2)
    expect(JSON.parse(window.localStorage.getItem(`${LISTE_ANAHTARI}:p1`) ?? '[]')).toHaveLength(2)
  })

  it('adet tavanı 999; geri koyma yinelenen satır açmaz', () => {
    const depo = listeDeposu()
    depo.ekle(fan)
    depo.adetYaz('VRT-1', 123456)
    expect(depo.adet('VRT-1')).toBe(999)
    depo.sil('VRT-1')
    depo.ekle(fan)
    depo.geriKoy('VRT-1', 5)
    expect(depo.al()).toHaveLength(1)
    expect(depo.adet('VRT-1')).toBe(1)
  })

  it('prototip anahtarları listeyi bozmaz', () => {
    window.localStorage.setItem(LISTE_ANAHTARI, '[{"sku":"__proto__","adet":2},{"sku":"constructor","adet":1,"__proto__":{"adet":99}}]')
    const kalemler = listeDeposu().al()
    expect(kalemler.map((k) => [k.sku, k.adet])).toEqual([['__proto__', 2], ['constructor', 1]])
    expect(({} as Record<string, unknown>).adet).toBeUndefined()
  })

  it('ürün yolu yalnız site içi yol olarak saklanır; dil yoksa öbür dilinki açılır', () => {
    const depo = listeDeposu()
    const yol = (tr: string, en: string) => {
      window.localStorage.clear()
      depo.ekle({ ...fan, adresler: { tr, en } })
      return depo.al()[0]
    }
    expect(yol('/urun/fan', '/en/product/fan')).toMatchObject({ adres_tr: '/urun/fan', adres_en: '/en/product/fan' })
    for (const kotu of ['//kotu.example', '/\\kotu.example', 'javascript:alert(1)', 'https://kotu.example', '/a\nb', '']) {
      const kalem = yol(kotu, '/en/product/fan')
      expect(kalem?.adres_tr).toBeUndefined()
      expect(kalemAdresi(kalem!, 'tr')).toBe('/en/product/fan')
    }
  })

  it('fotoğraf yalnız site içi yol ya da https adresi olarak okunur (katalog görselleri https); başka şema, protokol-göreli adres ya da denetim karakteri atılır', () => {
    const oku = (foto: unknown) => {
      window.localStorage.setItem(LISTE_ANAHTARI, JSON.stringify([{ sku: 'VRT-1', adet: 1, foto }]))
      return listeDeposu().al()[0]
    }
    expect(oku('/f.webp')?.foto).toBe('/f.webp')
    expect(oku('https://medya.example/f.png')?.foto).toBe('https://medya.example/f.png')
    for (const kotu of ['http://kotu.example/f.png', 'https://kotu.example/a\nb', '//kotu.example/f.png', '/\\kotu.example', 'javascript:alert(1)', 'data:image/svg+xml,x', '/a\nb', '', 42, null]) {
      expect(oku(kotu)).not.toHaveProperty('foto')
    }
  })

  it('kart bir dilde ad ya da yol vermezse kayıtlı olan silinmez', () => {
    const depo = listeDeposu()
    depo.ekle({ ...fan, adresler: { tr: '/urun/fan', en: '/en/product/fan' } })
    depo.ekle({ sku: 'VRT-1', adlar: { tr: 'Kanal Fanı 2', en: null } })
    expect(depo.al()[0]).toMatchObject({ ad_tr: 'Kanal Fanı 2', ad_en: 'Duct Fan', adres_tr: '/urun/fan', adres_en: '/en/product/fan', foto: '/f.webp', adet: 2 })
  })

  it('aboneye bu sekmenin ve başka sekmenin yazımını bildirir; abonelik kalkınca susar', () => {
    const depo = listeDeposu()
    const dinleyen = vi.fn()
    const birak = depo.abone(dinleyen)
    depo.ekle(fan)
    window.dispatchEvent(new StorageEvent('storage', { key: LISTE_ANAHTARI }))
    window.dispatchEvent(new StorageEvent('storage', { key: 'baska' }))
    expect(dinleyen).toHaveBeenCalledTimes(2)
    birak()
    depo.ekle(fan)
    window.dispatchEvent(new StorageEvent('storage', { key: LISTE_ANAHTARI }))
    expect(dinleyen).toHaveBeenCalledTimes(2)
  })

  it.each([
    ['erişim hata atıyor', () => { throw new Error('SecurityError') }],
    ['depo yok', () => null],
    ['yazma kota hatası veriyor', () => ({ getItem: () => null, removeItem: () => {}, setItem: () => { throw new Error('QuotaExceededError') } })],
  ])('depo kapalıyken (%s) liste bellekte çalışır', (_ad, depolama) => {
    const depo = listeDeposu(depolama)
    depo.ekle(fan)
    depo.ekle(fan)
    expect(depo.adet('VRT-1')).toBe(2)
  })
})

describe('listeDeposu — paylaşılan listeyi içe alma', () => {
  it('olmayan kodu ekler (adı yok, kod görünür); olan kodun adedine ve adına dokunmaz', () => {
    const depo = listeDeposu()
    depo.ekle(fan)
    depo.ekle(fan)
    depo.iceAl([{ sku: 'VRT-1', adet: 9 }, { sku: 'VRT-2', adet: 3 }])
    expect(depo.al()).toEqual([
      { sku: 'VRT-1', adet: 2, ad_tr: 'Kanal Fanı', ad_en: 'Duct Fan', foto: '/f.webp' },
      { sku: 'VRT-2', adet: 3, ad_tr: null, ad_en: null },
    ])
    expect(kalemAdi(depo.al()[1]!, 'tr')).toBe('VRT-2')
  })

  it('aynı adresi ikinci kez almak listeyi değiştirmez', () => {
    const depo = listeDeposu()
    depo.iceAl([{ sku: 'A', adet: 2 }])
    depo.iceAl([{ sku: 'A', adet: 2 }])
    expect(depo.al()).toHaveLength(1)
  })
})

describe('listeDeposu — sonraya saklananlar', () => {
  const dolu = () => {
    const depo = listeDeposu()
    depo.ekle(fan)
    depo.ekle(fan)
    depo.ekle({ sku: 'VRT-2', adlar: { tr: 'Aspiratör', en: 'Extractor' } })
    return depo
  }

  it('saklanan satır listeden çıkar, adedi ve adıyla saklananlarda bekler', () => {
    const depo = dolu()
    depo.sakla('VRT-1')
    expect(depo.al().map((k) => k.sku)).toEqual(['VRT-2'])
    expect(depo.saklananlar()).toEqual([{ sku: 'VRT-1', adet: 2, ad_tr: 'Kanal Fanı', ad_en: 'Duct Fan', foto: '/f.webp' }])
  })

  it('birden çok kod saklanır; listede olmayan kod yok sayılır', () => {
    const depo = dolu()
    depo.sakla(['VRT-1', 'VRT-2', 'yok'])
    expect(depo.al()).toEqual([])
    expect(depo.saklananlar().map((k) => k.sku)).toEqual(['VRT-1', 'VRT-2'])
    depo.sakla('yok')
    expect(depo.saklananlar()).toHaveLength(2)
  })

  it('"Listeye al" satırı adediyle geri koyar; listede varsa adetler toplanır', () => {
    const depo = dolu()
    depo.sakla('VRT-1')
    depo.saklaGeri('VRT-1')
    expect(depo.saklananlar()).toEqual([])
    expect(depo.adet('VRT-1')).toBe(2)
    depo.sakla('VRT-1')
    depo.ekle(fan)
    depo.saklaGeri('VRT-1')
    expect(depo.adet('VRT-1')).toBe(3)
    depo.saklaGeri('yok')
    expect(depo.saklananlar()).toEqual([])
  })

  it('"Saklananlardan sil" yalnız o satırı kaldırır; saklanan liste yenilemede kalır ve abone haber alır', () => {
    const depo = dolu()
    const dinleyen = vi.fn()
    depo.abone(dinleyen)
    depo.sakla(['VRT-1', 'VRT-2'])
    expect(dinleyen).toHaveBeenCalled()
    depo.saklaSil('VRT-1')
    expect(listeDeposu().saklananlar().map((k) => k.sku)).toEqual(['VRT-2'])
  })
})

describe('listeDeposu: proje klasörleri (TL-18/19, prototip vh-projeler / vh-proje-aktif / vh-liste:<id>)', () => {
  it('varsayılan genel liste; yeni proje eklenince açılır ve kendi boş listesi vardır, genel liste dokunulmaz', () => {
    const depo = listeDeposu()
    depo.ekle(fan)
    expect(depo.aktifProje()).toBe('')
    const id = depo.projeEkle('  Okul projesi ')
    expect(depo.projeler()).toEqual([{ id, ad: 'Okul projesi' }])
    expect(depo.aktifProje()).toBe(id)
    expect(depo.al()).toEqual([])
    depo.ekle({ ...fan, sku: 'VRT-2' })
    expect(depo.al().map((k) => k.sku)).toEqual(['VRT-2'])
    expect(window.localStorage.getItem(`vh-liste:${id}`)).toContain('VRT-2')
    depo.projeSec('')
    expect(depo.al().map((k) => k.sku)).toEqual(['VRT-1'])
    depo.projeSec(id)
    expect(depo.al().map((k) => k.sku)).toEqual(['VRT-2'])
  })

  it('proje adı boşsa kimlik ad olur; bozuk ya da bilinmeyen kayıt genel listeye düşer (liste kaybolmaz)', () => {
    const depo = listeDeposu()
    const id = depo.projeEkle('   ')
    expect(depo.projeler()[0]?.ad).toBe(id)
    window.localStorage.setItem('vh-proje-aktif', 'silinmis')
    expect(depo.aktifProje()).toBe('')
    window.localStorage.setItem('vh-projeler', 'bozuk json')
    expect(depo.projeler()).toEqual([])
    window.localStorage.setItem('vh-projeler', JSON.stringify([{ id: 'a', ad: 'A' }, { id: '', ad: 'x' }, { ad: 'y' }, 7]))
    expect(depo.projeler()).toEqual([{ id: 'a', ad: 'A' }])
  })

  it('proje değişince ve proje listesi yazılınca abone bildirilir (yeni hücre de ortak bildirime bağlı)', () => {
    const depo = listeDeposu()
    const dinleyen = vi.fn()
    const kaldir = depo.abone(dinleyen)
    const id = depo.projeEkle('Otel')
    const sayi = dinleyen.mock.calls.length
    expect(sayi).toBeGreaterThan(0)
    depo.ekle(fan)
    expect(dinleyen.mock.calls.length).toBeGreaterThan(sayi)
    kaldir()
    const son = dinleyen.mock.calls.length
    depo.projeSec('')
    expect(dinleyen.mock.calls.length).toBe(son)
    expect(id).not.toBe('')
  })

  it('geçiş (URN-340): proje özelliğinden önce kaydedilmiş liste "Genel liste" olarak aynı anahtarda kalır; proje açılıp kapanınca kaybolmaz', () => {
    window.localStorage.setItem(LISTE_ANAHTARI, JSON.stringify([{ sku: 'ESKI-1', adet: 4, ad_tr: 'Eski Fan', ad_en: null }]))
    const depo = listeDeposu()
    expect(LISTE_ANAHTARI).toBe('vh-liste')
    expect(depo.projeler()).toEqual([])
    expect(depo.aktifProje()).toBe('')
    expect(depo.al().map((k) => `${k.sku}:${k.adet}`)).toEqual(['ESKI-1:4'])
    const id = depo.projeEkle('Okul')
    expect(depo.al()).toEqual([])
    expect(JSON.parse(window.localStorage.getItem(LISTE_ANAHTARI) ?? '[]')).toHaveLength(1)
    depo.projeSec('')
    expect(depo.al().map((k) => `${k.sku}:${k.adet}`)).toEqual(['ESKI-1:4'])
    // Proje silinirse (kayıt gitti) açık kimlik genel listeye düşer; genel liste yerinde durur.
    window.localStorage.setItem('vh-proje-aktif', id)
    window.localStorage.removeItem('vh-projeler')
    expect(depo.aktifProje()).toBe('')
    expect(depo.al().map((k) => k.sku)).toEqual(['ESKI-1'])
  })

  it.each([
    ['erişim hata atıyor', () => { throw new Error('SecurityError') }],
    ['depo yok', () => null],
    ['yazma kota hatası veriyor', () => ({ getItem: () => null, removeItem: () => {}, setItem: () => { throw new Error('QuotaExceededError') } })],
  ])('depo kapalıyken (%s) proje işlemleri hata atmaz, çekmece tek listeyle çalışır', (_ad, depolama) => {
    const depo = listeDeposu(depolama)
    expect(() => {
      expect(depo.projeler()).toEqual([])
      expect(depo.aktifProje()).toBe('')
      depo.ekle(fan)
      depo.projeSec('yok')
      depo.projeEkle('Otel')
    }).not.toThrow()
    // Kapalı depoda kayıt bellektedir: proje açılmış olabilir, ama okuma ve ekleme çalışır.
    depo.ekle(fan)
    expect(depo.adet('VRT-1')).toBeGreaterThan(0)
  })

  it('"Geri al" satırı SİLİNDİĞİ projeye döndürür; araya başka proje girse de açık projenin listesine yazmaz (sil ve temizle)', () => {
    const depo = listeDeposu()
    depo.ekle(fan)
    depo.ekle({ ...fan, sku: 'VRT-2' })
    depo.sil('VRT-1')
    depo.temizle()
    const okul = depo.projeEkle('Okul')
    depo.ekle({ ...fan, sku: 'VRT-9' })
    depo.geriKoy('VRT-1', 3)
    depo.geriKoy('VRT-2', 1)
    expect(depo.al().map((k) => k.sku)).toEqual(['VRT-9'])
    expect(JSON.parse(window.localStorage.getItem(LISTE_ANAHTARI) ?? '[]').map((k: { sku: string; adet: number }) => `${k.sku}:${k.adet}`)).toEqual(['VRT-1:3', 'VRT-2:1'])
    expect(JSON.parse(window.localStorage.getItem(`${LISTE_ANAHTARI}:${okul}`) ?? '[]')).toHaveLength(1)
    // Aynı satır projede de silinip genel listede zaten yeniden eklenmişse yinelenen satır açılmaz.
    depo.sil('VRT-9')
    depo.projeSec('')
    depo.geriKoy('VRT-1', 5)
    expect(depo.al().filter((k) => k.sku === 'VRT-1')).toHaveLength(1)
    depo.projeSec(okul)
    depo.geriKoy('VRT-9', 2)
    expect(depo.al().map((k) => `${k.sku}:${k.adet}`)).toEqual(['VRT-9:2'])
  })
})
