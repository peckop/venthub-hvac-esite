import { describe, expect, it } from 'vitest'

import { ANON_ANAHTAR, type KayitliIstek, mahalSatiri, sahteIstemci, yaziSatiri } from './test-destek'
import { sekmeleriCoz, sekmeleriOku, yazilariCoz, yazilariOku } from './okuma'

/** URN-379: panel › Katalog içeriği okuma katmanı. Ağ yok: gerçek Supabase istemcisi + sahte PostgREST (test-destek.ts). */

describe('sekmeleriCoz', () => {
  it('mekân satırı çıkar; bina sekmeleri sitenin bina sırasındadır, listede olmayan sona koda göre gider', () => {
    const sonuc = sekmeleriCoz([
      mahalSatiri('spor-spa', 'bina', 'Spor ve spa', 'Sports'),
      mahalSatiri('mutfak', 'mekan', 'Mutfak'),
      mahalSatiri('zzz-yeni', 'bina', 'Yeni'),
      mahalSatiri('konut', 'bina', 'Konut', 'Residential'),
      mahalSatiri('aaa-yeni', 'bina', 'Eski yeni'),
      mahalSatiri('ofis-ticari', 'bina', 'Ofis'),
    ])
    expect(sonuc?.map((s) => s.kod)).toEqual(['konut', 'ofis-ticari', 'spor-spa', 'aaa-yeni', 'zzz-yeni'])
  })

  it('İngilizce adı yoksa null taşınır (ödünç adı yazılmaz)', () => {
    expect(sekmeleriCoz([mahalSatiri('konut', 'bina', 'Konut')])).toEqual([{ id: 'id-konut', kod: 'konut', adTr: 'Konut', adEn: null }])
  })

  it('bozuk satır bütün sonucu null yapar (yarım liste yok)', () => {
    expect(sekmeleriCoz([mahalSatiri('konut', 'bina', 'Konut'), { id: 'x', kod: '', tip: 'bina', ad_tr: 'A' }])).toBeNull()
    expect(sekmeleriCoz([{ id: 'x', kod: 'k', tip: 'bina', ad_tr: null }])).toBeNull()
    expect(sekmeleriCoz([{ id: 'x', kod: 'k', tip: 'bina', ad_tr: 'A', ad_en: 3 }])).toBeNull()
    expect(sekmeleriCoz(null)).toBeNull()
    expect(sekmeleriCoz('x')).toBeNull()
  })
})

describe('yazilariCoz', () => {
  it('görünür = durum yayinda; raf ve tarih boşsa null; sıra korunur', () => {
    const sonuc = yazilariCoz([yaziSatiri('b', 'İkinci', { raf: null, yayin_tarihi: null }), yaziSatiri('a', 'Birinci', { durum: 'taslak' })])
    expect(sonuc).toEqual([
      { id: 'id-b', kod: 'b', raf: null, baslik: 'İkinci', yayinTarihi: null, gorunur: true },
      { id: 'id-a', kod: 'a', raf: 'konfor', baslik: 'Birinci', yayinTarihi: '2026-11-03', gorunur: false },
    ])
  })

  it('bozuk satır bütün sonucu null yapar', () => {
    expect(yazilariCoz([yaziSatiri('a', '')])).toBeNull()
    expect(yazilariCoz([yaziSatiri('a', 'X', { durum: null })])).toBeNull()
    expect(yazilariCoz([yaziSatiri('a', 'X', { raf: 5 })])).toBeNull()
    expect(yazilariCoz([yaziSatiri('a', 'X', { yayin_tarihi: 5 })])).toBeNull()
    expect(yazilariCoz(undefined)).toBeNull()
  })
})

describe('sekmeleriOku', () => {
  it('tamam: yalnız GET, yalnız uygulama_mahal, oturumlu istemci anahtarıyla; yalnız izinli kolonlar', async () => {
    const istekler: KayitliIstek[] = []
    const sonuc = await sekmeleriOku(sahteIstemci({ mahal: { veri: [mahalSatiri('konut', 'bina', 'Konut', 'Residential'), mahalSatiri('mutfak', 'mekan', 'Mutfak')] } }, istekler))
    expect(sonuc).toEqual({ durum: 'tamam', sekmeler: [{ id: 'id-konut', kod: 'konut', adTr: 'Konut', adEn: 'Residential' }] })
    expect(istekler.length).toBe(1)
    expect(istekler.every((i) => i.kaynak === 'mahal' && i.yontem === 'GET' && i.apikey === ANON_ANAHTAR)).toBe(true)
    expect(istekler[0]?.adres.searchParams.get('select')?.replaceAll(' ', '')).toBe('id,kod,tip,ad_tr,ad_en')
  })

  it('kayıt yok: tamam ve boş liste (okunamadıdan ayrı)', async () => {
    expect(await sekmeleriOku(sahteIstemci({ mahal: { veri: [] } }))).toEqual({ durum: 'tamam', sekmeler: [] })
  })

  it('42501: yetkisiz; başka hata: olculemedi; tanımsız yanıt: olculemedi', async () => {
    expect(await sekmeleriOku(sahteIstemci({ mahal: { kod: '42501' } }))).toEqual({ durum: 'yetkisiz' })
    expect(await sekmeleriOku(sahteIstemci({ mahal: { kod: 'XX000' } }))).toEqual({ durum: 'olculemedi' })
    expect(await sekmeleriOku(sahteIstemci({}))).toEqual({ durum: 'olculemedi' })
  })

  it('istemci fırlatırsa ve şekil bozuksa: olculemedi', async () => {
    const atan = Object.assign(sahteIstemci({ mahal: { veri: [] } }), {
      from: () => {
        throw new Error('ağ yok')
      },
    })
    expect(await sekmeleriOku(atan)).toEqual({ durum: 'olculemedi' })
    expect(await sekmeleriOku(sahteIstemci({ mahal: { veri: [{ id: 1 }] } }))).toEqual({ durum: 'olculemedi' })
    expect(await sekmeleriOku(sahteIstemci({ mahal: { veri: { degil: 'dizi' } } }))).toEqual({ durum: 'olculemedi' })
  })

  it('500 satırı aşan liste sayfalanır: sessiz kesme yok, tekrar yok', async () => {
    const istekler: KayitliIstek[] = []
    const satirlar = Array.from({ length: 1203 }, (_, i) => mahalSatiri(`k${String(i).padStart(4, '0')}`, 'bina', `Ad ${i}`))
    const sonuc = await sekmeleriOku(sahteIstemci({ mahal: { veri: satirlar } }, istekler))
    expect(sonuc.durum === 'tamam' ? sonuc.sekmeler.length : -1).toBe(1203)
    expect(istekler.length).toBe(3)
  })

  it('sayfa sınırını hiç aşmayan sonsuz liste okunamadı sayılır (kaçak döngü yok)', async () => {
    const istekler: KayitliIstek[] = []
    const satirlar = Array.from({ length: 500 }, (_, i) => mahalSatiri(`k${i}`, 'bina', 'A'))
    const sonsuz = sahteIstemci({ mahal: { veri: [] } }, istekler)
    // Her sayfa tam dolu dönen bir kaynak: dilim kullanmadan sabit 500 satır.
    const sabit = Object.assign(sonsuz, {
      from: () => ({
        select: () => ({ order: () => ({ order: () => ({ range: async () => ({ data: satirlar, error: null }) }) }) }),
      }),
    })
    expect(await sekmeleriOku(sabit)).toEqual({ durum: 'olculemedi' })
  })
})

describe('yazilariOku', () => {
  it('tamam: yalnız GET, yalnız icerik_yazi, rehber türü, sitenin liste sırası, izinli kolonlar', async () => {
    const istekler: KayitliIstek[] = []
    const sonuc = await yazilariOku(sahteIstemci({ yazi: { veri: [yaziSatiri('a', 'Birinci'), yaziSatiri('b', 'İkinci', { raf: 'guvenlik' })] } }, istekler))
    expect(sonuc).toEqual({
      durum: 'tamam',
      yazilar: [
        { id: 'id-a', kod: 'a', raf: 'konfor', baslik: 'Birinci', yayinTarihi: '2026-11-03', gorunur: true },
        { id: 'id-b', kod: 'b', raf: 'guvenlik', baslik: 'İkinci', yayinTarihi: '2026-11-03', gorunur: true },
      ],
    })
    const sorgu = istekler[0]?.adres.searchParams
    expect(istekler.every((i) => i.kaynak === 'yazi' && i.yontem === 'GET' && i.apikey === ANON_ANAHTAR)).toBe(true)
    expect(sorgu?.get('select')?.replaceAll(' ', '')).toBe('id,kod,raf,baslik_tr,yayin_tarihi,durum')
    expect(sorgu?.get('tur')).toBe('eq.rehber')
    expect(sorgu?.get('order')).toBe('guncelleme_tarihi.desc.nullslast,kod.asc,id.asc')
  })

  it('kayıt yok: tamam ve boş liste; 42501 yetkisiz; başka hata olculemedi', async () => {
    expect(await yazilariOku(sahteIstemci({ yazi: { veri: [] } }))).toEqual({ durum: 'tamam', yazilar: [] })
    expect(await yazilariOku(sahteIstemci({ yazi: { kod: '42501' } }))).toEqual({ durum: 'yetkisiz' })
    expect(await yazilariOku(sahteIstemci({ yazi: { kod: 'XX000' } }))).toEqual({ durum: 'olculemedi' })
  })

  it('istemci fırlatırsa ve şekil bozuksa: olculemedi', async () => {
    const atan = Object.assign(sahteIstemci({ yazi: { veri: [] } }), {
      from: () => {
        throw new Error('ağ yok')
      },
    })
    expect(await yazilariOku(atan)).toEqual({ durum: 'olculemedi' })
    expect(await yazilariOku(sahteIstemci({ yazi: { veri: [{ id: 'x' }] } }))).toEqual({ durum: 'olculemedi' })
  })

  it('500 satırı aşan liste sayfalanır', async () => {
    const istekler: KayitliIstek[] = []
    const satirlar = Array.from({ length: 1001 }, (_, i) => yaziSatiri(`y${String(i).padStart(4, '0')}`, `Yazı ${i}`))
    const sonuc = await yazilariOku(sahteIstemci({ yazi: { veri: satirlar } }, istekler))
    expect(sonuc.durum === 'tamam' ? sonuc.yazilar.length : -1).toBe(1001)
    expect(istekler.length).toBe(3)
  })
})
