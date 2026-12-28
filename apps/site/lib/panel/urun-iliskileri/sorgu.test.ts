import { describe, expect, it } from 'vitest'

import { BOS_DURUM, type ListeDurumu } from '@/lib/panel/liste/tipler'

import type { IliskiSatiri, IliskiTuru } from './tipler'
import {
  adresliSatirlar,
  gorunenAd,
  ILISKI_BOYUT,
  iliskiSayfasi,
  iliskiSayimlari,
  iliskiSorgusuUret,
  SIRA_ILISKI,
  SIRA_ILISKILI,
  SIRA_URUN,
  SUZGEC_ILISKI,
  SUZGEC_URUN,
  urunSecenekleri,
} from './sorgu'

/** URN-383: ilişki listesinin SAF mantığı (arama, süzgeç, sıralama, sayfalama 50). Adres durumu `lk-` kalıbıdır (`lib/panel/liste/adres`). */
const TUR_ADI: Readonly<Record<IliskiTuru, string>> = { aksesuar: 'Aksesuar', zorunlu: 'Zorunlu aksesuar', alternatif: 'Alternatif', yedek: 'Yedek parça', uyumsuz: 'Uyumsuz' }
const turAdi = (t: IliskiTuru): string => TUR_ADI[t]

function satir(kaynak: string, hedef: string, tur: IliskiTuru, ek: Partial<IliskiSatiri> = {}): IliskiSatiri {
  return {
    id: `${kaynak}:${hedef}:${tur}`,
    kaynakKodu: kaynak.toUpperCase(),
    kaynakAdTr: `Ürün ${kaynak}`,
    kaynakAdEn: `Product ${kaynak}`,
    hedefKodu: hedef.toUpperCase(),
    hedefAdTr: `Ürün ${hedef}`,
    hedefAdEn: null,
    tur,
    sira: 0,
    ...ek,
  }
}

const durum = (ek: Partial<ListeDurumu> = {}): ListeDurumu => ({ ...BOS_DURUM, ...ek })

const VERI: readonly IliskiSatiri[] = [
  satir('b', 'k1', 'aksesuar'),
  satir('a', 'k2', 'zorunlu'),
  satir('a', 'k1', 'aksesuar'),
  satir('c', 'a', 'uyumsuz'),
  satir('b', 'k2', 'yedek'),
]

describe('iliskiSorgusuUret', () => {
  it('yalnız lk- parametrelerini taşır; ilk değeri alır; başka parametre ve tanımsız değer düşer', () => {
    expect(iliskiSorgusuUret({ 'lk-q': 'fan', 'lk-p': ['2', '3'], 'lk-s-iliski': 'yedek', x: 'y', 'lk-o': undefined })).toBe('lk-q=fan&lk-p=2&lk-s-iliski=yedek')
    expect(iliskiSorgusuUret(undefined)).toBe('')
  })
})

describe('gorunenAd (IM-3)', () => {
  it('EN: EN adı, yoksa TR; TR: TR; ikisi de yoksa kod', () => {
    expect(gorunenAd('K1', 'Ad TR', 'Name EN', 'en')).toBe('Name EN')
    expect(gorunenAd('K1', 'Ad TR', null, 'en')).toBe('Ad TR')
    expect(gorunenAd('K1', 'Ad TR', 'Name EN', 'tr')).toBe('Ad TR')
    expect(gorunenAd('K1', null, null, 'tr')).toBe('K1')
    expect(gorunenAd('K1', null, 'Name EN', 'en')).toBe('Name EN')
  })
})

describe('iliskiSayimlari (IM-5)', () => {
  it('toplam ilişki, farklı kaynak ürün ve tür başına sayı (beş tür de anahtar, 0 dahil)', () => {
    expect(iliskiSayimlari(VERI)).toEqual({ toplam: 5, urun: 3, tur: { aksesuar: 2, zorunlu: 1, alternatif: 0, yedek: 1, uyumsuz: 1 } })
    expect(iliskiSayimlari([])).toEqual({ toplam: 0, urun: 0, tur: { aksesuar: 0, zorunlu: 0, alternatif: 0, yedek: 0, uyumsuz: 0 } })
  })

  it('aynı çiftin iki türü iki ilişkidir ama tek kaynak üründür', () => {
    expect(iliskiSayimlari([satir('a', 'k1', 'aksesuar'), satir('a', 'k1', 'zorunlu')])).toMatchObject({ toplam: 2, urun: 1 })
  })
})

describe('adresliSatirlar (UI-5)', () => {
  it('kaynak adresi ürün kartının İlişkiler sekmesidir (sekme=iliski); hedef adresi kartın varsayılan sekmesi; kod adrese kodlanır, dil önekini adres modülü verir', () => {
    const [s] = adresliSatirlar([satir('a', 'k/1', 'aksesuar', { kaynakKodu: 'FAN 1', hedefKodu: 'K/1' })], 'tr')
    expect(s?.kaynakAdresi).toBe('/tr/panel/urunler/FAN%201?sekme=iliski')
    expect(s?.hedefAdresi).toBe('/tr/panel/urunler/K%2F1')
    expect(adresliSatirlar([satir('a', 'b', 'yedek')], 'en')[0]?.kaynakAdresi.startsWith('/en/panel/urunler/')).toBe(true)
  })

  it('satır alanlarını korur, girdiyi değiştirmez', () => {
    const girdi = [satir('a', 'b', 'yedek')]
    const once = JSON.stringify(girdi)
    const [s] = adresliSatirlar(girdi, 'tr')
    expect(s).toMatchObject(girdi[0] ?? {})
    expect(JSON.stringify(girdi)).toBe(once)
  })
})

describe('urunSecenekleri', () => {
  it('kaynak ürün başına kod, dile göre ad ve adet; ada göre sıralı', () => {
    expect(urunSecenekleri(VERI, 'tr')).toEqual([
      { deger: 'A', ad: 'Ürün a', n: 2 },
      { deger: 'B', ad: 'Ürün b', n: 2 },
      { deger: 'C', ad: 'Ürün c', n: 1 },
    ])
    expect(urunSecenekleri(VERI, 'en')[0]).toEqual({ deger: 'A', ad: 'Product a', n: 2 })
  })
})

describe('iliskiSayfasi: süzgeç, arama', () => {
  it('süzgeçsiz: hepsi; sıra seçilmediyse kayıt sırası (prototip): kaynak ürünler ilk göründükleri sırayla kümelenir, küme içinde okuma sırası korunur', () => {
    const s = iliskiSayfasi(VERI, durum(), 'tr', turAdi)
    expect(s.toplam).toBe(5)
    expect(s.satirlar.map((x) => x.id)).toEqual(['b:k1:aksesuar', 'b:k2:yedek', 'a:k2:zorunlu', 'a:k1:aksesuar', 'c:a:uyumsuz'])
  })

  it('Ürün sütun başlığı seçilince ad sırası (ad, sonra sıra/hedef)', () => {
    const s = iliskiSayfasi(VERI, durum({ sira: { id: 'urun', yon: 'artan' } }), 'tr', turAdi)
    expect(s.satirlar.map((x) => x.id)).toEqual(['a:k1:aksesuar', 'a:k2:zorunlu', 'b:k1:aksesuar', 'b:k2:yedek', 'c:a:uyumsuz'])
  })

  it('İlişki (tür) süzgeci; bilinmeyen tür değeri süzgeç sayılmaz', () => {
    expect(iliskiSayfasi(VERI, durum({ suzgec: { [SUZGEC_ILISKI]: 'aksesuar' } }), 'tr', turAdi).toplam).toBe(2)
    expect(iliskiSayfasi(VERI, durum({ suzgec: { [SUZGEC_ILISKI]: 'hayali' } }), 'tr', turAdi).toplam).toBe(5)
  })

  it('Ürün süzgeci kaynak ürün koduyla; iki süzgeç birlikte daraltır; bilinmeyen sütun süzgeci etkisiz', () => {
    expect(iliskiSayfasi(VERI, durum({ suzgec: { [SUZGEC_URUN]: 'B' } }), 'tr', turAdi).satirlar.map((x) => x.id)).toEqual(['b:k1:aksesuar', 'b:k2:yedek'])
    expect(iliskiSayfasi(VERI, durum({ suzgec: { [SUZGEC_URUN]: 'B', [SUZGEC_ILISKI]: 'yedek' } }), 'tr', turAdi).satirlar.map((x) => x.id)).toEqual(['b:k2:yedek'])
    expect(iliskiSayfasi(VERI, durum({ suzgec: { baska: 'x' } }), 'tr', turAdi).toplam).toBe(5)
  })

  it('arama: ürün kodu, ürün adı (TR/EN), ilişkili ürün kodu/adı ve ilişki türü adı; büyük-küçük harfe bakmaz', () => {
    const ara = (q: string): string[] => iliskiSayfasi(VERI, durum({ arama: q, sira: { id: SIRA_URUN, yon: 'artan' } }), 'tr', turAdi).satirlar.map((x) => x.id)
    expect(ara('k1')).toEqual(['a:k1:aksesuar', 'b:k1:aksesuar'])
    expect(ara('ZORUNLU')).toEqual(['a:k2:zorunlu'])
    expect(ara('product c')).toEqual(['c:a:uyumsuz'])
    expect(ara('  ürün b ')).toEqual(['b:k1:aksesuar', 'b:k2:yedek'])
    expect(ara('yokböyle')).toEqual([])
  })

  it('arama 100 karakterle sınırlanır (sunucu RPC kalıbı)', () => {
    const uzun = 'a'.repeat(150)
    expect(iliskiSayfasi(VERI, durum({ arama: `${uzun}` }), 'tr', turAdi).toplam).toBe(0)
    expect(iliskiSayfasi([satir('x', 'y', 'yedek', { kaynakAdTr: 'a'.repeat(100) })], durum({ arama: uzun }), 'tr', turAdi).toplam).toBe(1)
  })
})

describe('iliskiSayfasi: sıralama', () => {
  it('İlişkili ürün sütunu ada göre; azalan yön', () => {
    const s = iliskiSayfasi(VERI, durum({ sira: { id: SIRA_ILISKILI, yon: 'azalan' } }), 'tr', turAdi)
    expect(s.satirlar.map((x) => x.hedefKodu)).toEqual(['K2', 'K2', 'K1', 'K1', 'A'])
  })

  it('İlişki sütunu görünen tür adına göre (dile bağlı); bilinmeyen sütun varsayılana düşer', () => {
    expect(iliskiSayfasi(VERI, durum({ sira: { id: SIRA_ILISKI, yon: 'artan' } }), 'tr', turAdi).satirlar.map((x) => x.tur)).toEqual(['aksesuar', 'aksesuar', 'uyumsuz', 'yedek', 'zorunlu'])
    expect(iliskiSayfasi(VERI, durum({ sira: { id: 'hayali', yon: 'azalan' } }), 'tr', turAdi).satirlar.map((x) => x.id)).toEqual(iliskiSayfasi(VERI, durum(), 'tr', turAdi).satirlar.map((x) => x.id))
    expect(SIRA_URUN).toBe('urun')
  })

  it('adı olmayan ürün koduyla sıralanır (IM-3), aynı ada sahip satırlar sıra numarasıyla ayrılır', () => {
    const s = iliskiSayfasi([satir('a', 'k1', 'aksesuar', { kaynakAdTr: null, sira: 2 }), satir('a', 'k2', 'aksesuar', { kaynakAdTr: null, sira: 1 })], durum({ sira: { id: SIRA_URUN, yon: 'artan' } }), 'tr', turAdi)
    expect(s.satirlar.map((x) => x.hedefKodu)).toEqual(['K2', 'K1'])
  })
})

describe('iliskiSayfasi: sayfalama (50)', () => {
  const cok: IliskiSatiri[] = Array.from({ length: 120 }, (_, i) => satir(`u${String(i).padStart(3, '0')}`, 'h', 'aksesuar'))

  it('sayfa boyutu 50: 120 kayıt → 50, 50, 20; toplam süzgeçten sonraki sayıdır', () => {
    expect(ILISKI_BOYUT).toBe(50)
    const s1 = iliskiSayfasi(cok, durum(), 'tr', turAdi)
    expect([s1.satirlar.length, s1.toplam, s1.sayfa, s1.boyut]).toEqual([50, 120, 1, 50])
    const s3 = iliskiSayfasi(cok, durum({ sayfa: 3 }), 'tr', turAdi)
    expect([s3.satirlar.length, s3.sayfa]).toEqual([20, 3])
    expect(s3.satirlar[0]?.kaynakKodu).toBe('U100')
  })

  it('adresteki sayfa taşmışsa son sayfa; 0 ya da eksi sayfa 1; boş liste tek boş sayfa', () => {
    expect(iliskiSayfasi(cok, durum({ sayfa: 99 }), 'tr', turAdi).sayfa).toBe(3)
    expect(iliskiSayfasi(cok, durum({ sayfa: 0 }), 'tr', turAdi).sayfa).toBe(1)
    expect(iliskiSayfasi([], durum({ sayfa: 4 }), 'tr', turAdi)).toEqual({ satirlar: [], toplam: 0, sayfa: 1, boyut: 50 })
  })

  it('girdi dizisini değiştirmez (sıralama kopya üzerinde)', () => {
    const once = cok.map((x) => x.id)
    iliskiSayfasi(cok, durum({ sira: { id: SIRA_ILISKILI, yon: 'azalan' } }), 'tr', turAdi)
    expect(cok.map((x) => x.id)).toEqual(once)
  })
})
