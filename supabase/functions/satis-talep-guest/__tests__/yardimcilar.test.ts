import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { govdeImzasi, hmacHex, ipKabaKovasi56, istemciIp, istemciIp56, sayacAnahtari } from '../anahtar'
import { icBildirimOlustur } from '../bildirim'
import { sinirliSentry } from '../sentry_sinirli'
import {
  ayEkle,
  ILLER,
  jsonbBayt,
  referansOlustur,
  saklamaAyi,
  secimBaglamiSuz,
  SEKTORLER,
  SINIR,
  talepDogrula,
  telefonBicimle,
  telefonOzu,
  urunleriSigdir,
  YAYIMLANMIS_IZIN_SURUMLERI,
} from '../dogrulama'
import type { KayitUrunu } from '../dogrulama'

/**
 * `satis-talep-guest` SAF YARDIMCILARI (STS-46 PR-B): doğrulama, IP, HMAC anahtarı, bildirim metni.
 * Beklenen değerler bağımsız kaynaktan gelir (RFC 4231 HMAC vektörü, elle yazılmış örnekler), koddan yeniden hesaplanmaz.
 * Uç davranışı: `index.test.ts`. Kapı: src/__tests__/conformance/sts46-satis-talep-uc.test.ts (INV-SATIS-TALEP-2).
 */

const kacirSade = (s: unknown): string =>
  String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

const iletisim = { ad: 'Ayşe Yılmaz', eposta: 'ayse@example.com' }
const kalem = { sku: 'abc-100', adet: 3 }
const KVKK = { kvkkOnay: true, kvkkAydinlatmaSurumu: '2026-12-22' }

function a(ek: Record<string, unknown> = {}): Record<string, unknown> {
  return { tur: 'teklif', yol: 'a', iletisim, urunler: [kalem], ...KVKK, ...ek }
}
function b(ek: Record<string, unknown> = {}): Record<string, unknown> {
  return { tur: 'teklif', yol: 'b', iletisim, ihtiyac: 'Restoran mutfağı için havalandırma', ...KVKK, ...ek }
}
const hata = (g: unknown): string | null => {
  const r = talepDogrula(g)
  return r.ok ? null : r.hata
}

describe('talepDogrula · yollar', () => {
  it('A yolu kalemli talep geçer; SKU büyük harfe çevrilir, adet tamsayı', () => {
    const r = talepDogrula(a())
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.veri.urunler).toEqual([{ sku: 'ABC-100', adet: 3, not: null, secimBaglami: null }])
    expect(r.veri.yol).toBe('a')
    expect(r.veri.kvkkSurum).toBe('2026-12-22')
  })

  it('A yolu kalemsiz reddedilir', () => {
    expect(hata(a({ urunler: [] }))).toBe('urun_gerekli')
    expect(hata(a({ urunler: undefined }))).toBe('urun_gerekli')
  })

  it('B yolu ihtiyaç metniyle geçer, ihtiyaçsız reddedilir (tablo b_ihtiyac_ck ile aynı)', () => {
    expect(talepDogrula(b()).ok).toBe(true)
    expect(hata(b({ ihtiyac: undefined }))).toBe('ihtiyac_gerekli')
    expect(hata(b({ ihtiyac: '   ' }))).toBe('ihtiyac_gerekli')
  })

  it('tur ve yol kümesi dışı değer reddedilir', () => {
    expect(hata(a({ tur: 'siparis' }))).toBe('tur_gecersiz')
    expect(hata(a({ yol: 'c' }))).toBe('yol_gecersiz')
    expect(hata('metin')).toBe('govde_gecersiz')
    expect(hata([])).toBe('govde_gecersiz')
  })

  it('KVKK aydınlatma sürümü biçimi doğrulanır', () => {
    expect(hata(a({ kvkkAydinlatmaSurumu: '' }))).toBe('kvkk_surum_gecersiz')
    expect(hata(a({ kvkkAydinlatmaSurumu: 'x'.repeat(41) }))).toBe('kvkk_surum_gecersiz')
    expect(hata(a({ kvkkAydinlatmaSurumu: "2026'; drop" }))).toBe('kvkk_surum_gecersiz')
    expect(talepDogrula(a({ kvkkAydinlatmaSurumu: 'v1.2_a-3' })).ok).toBe(true)
  })
})

describe('talepDogrula · iletişim ve telefon kuralı', () => {
  it('e-posta ya da telefondan en az biri gerekir', () => {
    expect(hata(a({ iletisim: { ad: 'Ayşe' } }))).toBe('iletisim_eksik')
    expect(talepDogrula(a({ iletisim: { ad: 'Ayşe', telefon: '0532 123 45 67' } })).ok).toBe(true)
    expect(talepDogrula(a({ iletisim: { ad: 'Ayşe', eposta: 'a@b.co' } })).ok).toBe(true)
  })

  it('telefon/WhatsApp kanalı seçilirse telefon ZORUNLU', () => {
    expect(hata(a({ donusKanallari: ['telefon'] }))).toBe('telefon_gerekli')
    expect(hata(a({ donusKanallari: ['whatsapp', 'eposta'] }))).toBe('telefon_gerekli')
    expect(talepDogrula(a({ donusKanallari: ['eposta'] })).ok).toBe(true)
    expect(talepDogrula(a({ donusKanallari: ['telefon'], iletisim: { ...iletisim, telefon: '+90 532 123 45 67' } })).ok).toBe(true)
  })

  it('telefon biçimi tablo desenine uyar; noktalar boşluğa çevrilir, anlamsız değer reddedilir', () => {
    expect(telefonBicimle('0532.123.45.67')).toBe('0532 123 45 67')
    const nokta = talepDogrula(a({ iletisim: { ...iletisim, telefon: '0532.123.45.67' } }))
    expect(nokta.ok && nokta.veri.telefon).toBe('0532 123 45 67')
    for (const kotu of ['abc', '12345', '-------', '++++++++', '0532 123 45 6x', '1'.repeat(41)]) {
      expect(hata(a({ iletisim: { ...iletisim, telefon: kotu } })), kotu).toBe('telefon_gecersiz')
    }
  })

  it('e-posta alıcı listesi/başlık enjeksiyonuna açık karakter taşıyamaz (virgül, noktalı virgül, <, >)', () => {
    for (const e of ['a@b.co,k@x.co', 'a@b.co;k@x.co', '<a@b.co>', 'a@b.co>', 'a<@b.co', 'a@b,co.tr']) {
      expect(hata(a({ iletisim: { ad: 'A', eposta: e } })), e).toBe('eposta_gecersiz')
    }
    expect(talepDogrula(a({ iletisim: { ad: 'A', eposta: 'ali.veli+etiket@alt.ornek.com.tr' } })).ok).toBe(true)
  })

  it('tekil vekil karakter ve NUL tüm metin alanlarında atılır; sonuç iyi biçimli', () => {
    const r = talepDogrula(
      a({
        iletisim: { ad: 'Ali\ud800\u0000Veli', eposta: 'a@b.co', firma: 'Fir\udfffma' },
        ihtiyac: 'Satır\u0000bir\ud83d',
        projeAdi: 'Proje\ude00',
        urunler: [{ sku: 'ABC-1', adet: 1, not: 'N\ud800ot\u0000' }],
      }),
    )
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.veri.ad).toBe('Ali Veli')
    expect(r.veri.firma).toBe('Firma')
    expect(r.veri.ihtiyac).toBe('Satır bir')
    expect(r.veri.projeAdi).toBe('Proje')
    expect(r.veri.urunler[0].not).toBe('Not')
    for (const m of [r.veri.ad, r.veri.firma, r.veri.ihtiyac, r.veri.projeAdi, r.veri.urunler[0].not]) {
      expect(m?.isWellFormed()).toBe(true)
      expect(m).not.toContain('\u0000')
    }
  })

  it('e-posta biçimi ve ad sınırı', () => {
    expect(hata(a({ iletisim: { ad: 'A', eposta: 'yok' } }))).toBe('eposta_gecersiz')
    expect(hata(a({ iletisim: { ad: '   ', eposta: 'a@b.co' } }))).toBe('ad_gecersiz')
    expect(hata(a({ iletisim: { ad: 'x'.repeat(121), eposta: 'a@b.co' } }))).toBe('ad_gecersiz')
    expect(talepDogrula(a({ iletisim: { ad: 'x'.repeat(120), eposta: 'a@b.co' } })).ok).toBe(true)
  })

  it('geri arama: telefon zorunlu, yalnız ad/telefon/firma/e-posta/not saklanır, ürün ve yol yok sayılır', () => {
    const g = { tur: 'geri-arama', iletisim: { ad: 'Mehmet', telefon: '0212 555 11 22', firma: 'ACME' }, not: 'Akşam arayın', ...KVKK }
    const r = talepDogrula({ ...g, urunler: [kalem], il: 'Ankara' })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.veri.tur).toBe('geri-arama')
    expect(r.veri.yol).toBeNull()
    expect(r.veri.urunler).toEqual([])
    expect(r.veri.il).toBeNull()
    expect(r.veri.ekNot).toBe('Akşam arayın')
    expect(hata({ ...g, iletisim: { ad: 'Mehmet', eposta: 'm@e.co' } })).toBe('telefon_gerekli')
  })
})

describe('talepDogrula · kümeler ve sınırlar', () => {
  it('il ve sektör kümesi dışı değer reddedilir', () => {
    expect(hata(a({ il: 'Atlantis' }))).toBe('il_gecersiz')
    expect(talepDogrula(a({ il: 'İstanbul' })).ok).toBe(true)
    expect(hata(a({ sektorler: ['konut', 'uzay'] }))).toBe('sektor_gecersiz')
    expect(talepDogrula(a({ sektorler: ['konut', 'konut', 'otel'] })).ok).toBe(true)
  })

  it('81 il ve 15 sektör, kopya yok', () => {
    expect(ILLER).toHaveLength(81)
    expect(new Set(ILLER).size).toBe(81)
    expect(SEKTORLER).toHaveLength(15)
    expect(new Set(SEKTORLER).size).toBe(15)
  })

  it('küme alanları: rol, proje durumu, zaman, muadil, montaj, sıklık, ses', () => {
    expect(hata(a({ iletisim: { ...iletisim, rol: 'patron' } }))).toBe('rol_gecersiz')
    expect(hata(a({ projeDurumu: 'belki' }))).toBe('proje_durumu_gecersiz')
    expect(hata(a({ zaman: 'dun' }))).toBe('zaman_gecersiz')
    expect(hata(a({ muadil: 'olabilir' }))).toBe('muadil_gecersiz')
    expect(hata(a({ montaj: true }))).toBe('montaj_gecersiz')
    expect(hata(a({ siklik: 'sik' }))).toBe('siklik_gecersiz')
    expect(hata(a({ teknik: { ses: 'gurultulu' } }))).toBe('teknik_gecersiz')
    expect(talepDogrula(a({ projeDurumu: 'var', zaman: '3ay', muadil: 'evet', montaj: 'hayir', siklik: 'tek', teknik: { debi: '500 m3/h', ses: 'normal' } })).ok).toBe(true)
  })

  it('metin sınırları tablo CHECK ile aynı (ihtiyaç 4000, proje adı 200, ürün notu 300)', () => {
    expect(talepDogrula(b({ ihtiyac: 'x'.repeat(4000) })).ok).toBe(true)
    expect(hata(b({ ihtiyac: 'x'.repeat(4001) }))).toBe('ihtiyac_gecersiz')
    expect(hata(a({ projeAdi: 'x'.repeat(201) }))).toBe('proje_adi_gecersiz')
    expect(hata(a({ not: 'x'.repeat(4001) }))).toBe('not_gecersiz')
    expect(hata(a({ urunler: [{ ...kalem, not: 'x'.repeat(301) }] }))).toBe('urun_not_gecersiz')
  })

  it('uzunluk kod noktasıyla sayılır (Postgres char_length gibi): 4000 emoji geçer', () => {
    expect(talepDogrula(b({ ihtiyac: '😀'.repeat(4000) })).ok).toBe(true)
    expect(hata(b({ ihtiyac: '😀'.repeat(4001) }))).toBe('ihtiyac_gecersiz')
  })

  it('kontrol karakterleri atılır; ad tek satıra iner', () => {
    const r = talepDogrula(a({ iletisim: { ad: 'Ayşe\r\nYılmaz\u0000', eposta: 'a@b.co' }, not: 'a\u0007b\nc' }))
    expect(r.ok && r.veri.ad).toBe('Ayşe Yılmaz')
    expect(r.ok && r.veri.ekNot).toBe('a b\nc')
  })

  it('ürün satırı: sku deseni, adet 1..999 tamsayı, en çok 50 kalem', () => {
    expect(hata(a({ urunler: [{ sku: 'a b', adet: 1 }] }))).toBe('urun_sku_gecersiz')
    expect(hata(a({ urunler: [{ sku: "A'--", adet: 1 }] }))).toBe('urun_sku_gecersiz')
    expect(hata(a({ urunler: [{ sku: 'A', adet: 0 }] }))).toBe('urun_adet_gecersiz')
    expect(hata(a({ urunler: [{ sku: 'A', adet: 1000 }] }))).toBe('urun_adet_gecersiz')
    expect(hata(a({ urunler: [{ sku: 'A', adet: 1.5 }] }))).toBe('urun_adet_gecersiz')
    expect(hata(a({ urunler: [{ sku: 'A', adet: '2' }] }))).toBe('urun_adet_gecersiz')
    expect(talepDogrula(a({ urunler: Array.from({ length: 50 }, (_, i) => ({ sku: `S${i}`, adet: 999 })) })).ok).toBe(true)
    expect(hata(a({ urunler: Array.from({ length: 51 }, (_, i) => ({ sku: `S${i}`, adet: 1 })) }))).toBe('urun_sayisi_gecersiz')
  })

  it('ürün adı İSTEMCİDEN alınmaz: gövdedeki ad alanı yok sayılır', () => {
    const r = talepDogrula(a({ urunler: [{ ...kalem, ad: '<a href="https://kotu.example">Öde</a>', cozuldu: true }] }))
    expect(r.ok && Object.keys(r.veri.urunler[0]).sort()).toEqual(['adet', 'not', 'secimBaglami', 'sku'])
  })

  it('seçim bağlamı: büyükse sessizce düşer (talebi reddettirmez), küçükse taşınır', () => {
    const kucuk = talepDogrula(a({ urunler: [{ ...kalem, secimBaglami: { yontem: 'debi' } }] }))
    expect(kucuk.ok && kucuk.veri.urunler[0].secimBaglami).toEqual({ yontem: 'debi' })
    const buyuk = talepDogrula(a({ urunler: [{ ...kalem, secimBaglami: { x: 'y'.repeat(2000) } }] }))
    expect(buyuk.ok).toBe(true)
    expect(buyuk.ok && buyuk.veri.urunler[0].secimBaglami).toBeNull()
  })

  it('seçim bağlamı İZİN LİSTESİ: yalnız sonlu sayı (|x|<=1e9), boolean ve kısa metin; gerisi alan olarak düşer, kalem düşmez', () => {
    const girdi = {
      debi: 500,
      negatif: -1e9,
      acik: true,
      yontem: 'Debi \u0000ile\ud800',
      dev: 1e308,
      sinirAsan: 1e9 + 1,
      sonsuz: null,
      ic: { x: 1 },
      liste: [1, 2],
      uzun: 'u'.repeat(201),
      bos: '   ',
      'kotu anahtar': 1,
      [`${'a'.repeat(41)}`]: 1,
    }
    const s = secimBaglamiSuz(girdi)
    expect(s).toEqual({ debi: 500, negatif: -1e9, acik: true, yontem: 'Debi ile' })
    // JSON.parse ile gelen gerçek '__proto__' anahtarı da düşer
    const proto = secimBaglamiSuz(JSON.parse('{"__proto__": 1, "constructor": 2, "iyi": 3}') as unknown)
    expect(proto).toEqual({ iyi: 3 })
    expect(Object.getPrototypeOf(proto)).toBe(Object.prototype)
    // hiçbir değer geçmezse null; nesne olmayan null
    expect(secimBaglamiSuz({ x: null, y: { z: 1 } })).toBeNull()
    expect(secimBaglamiSuz([1, 2])).toBeNull()
    expect(secimBaglamiSuz('metin')).toBeNull()
    // kalem düşmez
    const r = talepDogrula(a({ urunler: [{ ...kalem, secimBaglami: { dev: 1e308, ic: { x: 1 } } }] }))
    expect(r.ok).toBe(true)
    expect(r.ok && r.veri.urunler).toHaveLength(1)
    expect(r.ok && r.veri.urunler[0].secimBaglami).toBeNull()
  })

  it('seçim bağlamı en çok 12 anahtar taşır', () => {
    const cok = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`k${i}`, i]))
    const s = secimBaglamiSuz(cok)
    expect(Object.keys(s ?? {})).toHaveLength(12)
    expect(Object.keys(s ?? {})).toEqual(Array.from({ length: 12 }, (_, i) => `k${i}`))
  })

  it('jsonbBayt dev sayıyla şaşmaz: 1e308 ve NUL girdileri izin listesinden geçmez, boyut ölçümü tutarlı', () => {
    const r = talepDogrula(
      a({ urunler: Array.from({ length: 50 }, (_, i) => ({ sku: `S${i}`, adet: 1, secimBaglami: { dev: 1e308, nul: '\u0000'.repeat(10), ok: 1 } })) }),
    )
    expect(r.ok).toBe(true)
    if (!r.ok) return
    // NUL yalnız boşluğa döner ve boş metin düşer; 1e308 düşer; geriye yalnız ok kalır
    for (const u of r.veri.urunler) expect(u.secimBaglami).toEqual({ ok: 1 })
    expect(jsonbBayt(r.veri.urunler)).toBeLessThan(SINIR.urunlerJson)
    // JSON.stringify(1e308) = '1e+308' (6 bayt) iken jsonb numeric bunu 309 haneyle yazar: izin listesi onu zaten dışarıda bırakır
    expect(JSON.stringify(1e308)).toBe('1e+308')
    expect(JSON.stringify(r.veri.urunler)).not.toContain('e+')
  })

  it('teknik nesnesi yalnız bilinen anahtarlarla ve boşsa null', () => {
    const r = talepDogrula(a({ teknik: { debi: ' 500 ', basinc: '', ses: 'cok-sessiz', sizdir: 'x' } }))
    expect(r.ok && r.veri.teknik).toEqual({ debi: '500', ses: 'cok-sessiz' })
    const bos = talepDogrula(a({ teknik: { debi: '', basinc: '' } }))
    expect(bos.ok && bos.veri.teknik).toBeNull()
  })
})

describe('saklama süresi', () => {
  it('saklamaAyi yalnız 1..120 tamsayıyı kabul eder', () => {
    expect(saklamaAyi(24)).toBe(24)
    expect(saklamaAyi('24')).toBe(24)
    expect(saklamaAyi(1)).toBe(1)
    expect(saklamaAyi(120)).toBe(120)
    for (const kotu of [0, 121, -1, 1.5, '1.5', 'abc', '', null, undefined, {}, [], NaN]) expect(saklamaAyi(kotu), String(kotu)).toBeNull()
  })

  it('ayEkle ay sonuna taşmadan kırpar (Postgres interval gibi), kaynak saatini korur', () => {
    const iso = (t: Date) => t.toISOString()
    expect(iso(ayEkle(new Date('2026-12-22T10:15:30.123Z'), 24))).toBe('2028-12-22T10:15:30.123Z')
    expect(iso(ayEkle(new Date('2026-01-31T00:00:00.000Z'), 1))).toBe('2026-02-28T00:00:00.000Z')
    expect(iso(ayEkle(new Date('2027-12-31T23:59:59.000Z'), 2))).toBe('2028-02-29T23:59:59.000Z')
    expect(iso(ayEkle(new Date('2028-02-29T12:00:00.000Z'), 120))).toBe('2038-02-28T12:00:00.000Z')
    expect(iso(ayEkle(new Date('2026-11-30T00:00:00.000Z'), 3))).toBe('2027-02-28T00:00:00.000Z')
  })

  it('tablo kısıtı: saklama_bitis her zaman onaydan SONRA ve onay + 120 ayı AŞMAZ (her ay başı/sonu, 1..120 ay)', () => {
    for (const gun of ['2028-02-29', '2026-01-31', '2026-12-31', '2027-03-31', '2026-06-30']) {
      const onay = new Date(`${gun}T08:00:00.000Z`)
      for (const ay of [1, 2, 12, 24, 119, 120]) {
        const bitis = ayEkle(onay, ay)
        const ust = ayEkle(onay, 120)
        expect(bitis.getTime(), `${gun} +${ay}`).toBeGreaterThan(onay.getTime())
        expect(bitis.getTime(), `${gun} +${ay}`).toBeLessThanOrEqual(ust.getTime())
      }
    }
  })
})

describe('jsonb boyut ölçümü', () => {
  it('jsonbBayt Postgres jsonb metin biçimini (ayraçtan sonra boşluk) sayar, JSON.stringify değil', () => {
    expect(jsonbBayt({ a: 1, b: [1, 2] })).toBe('{"a": 1, "b": [1, 2]}'.length)
    expect(jsonbBayt([])).toBe(2)
    expect(jsonbBayt({ ad: 'ş' })).toBe(new TextEncoder().encode('{"ad": "ş"}').length)
    expect(jsonbBayt({ a: 1, b: [1, 2] })).toBeGreaterThan(JSON.stringify({ a: 1, b: [1, 2] }).length)
  })

  it('urunleriSigdir: sığmıyorsa önce tanısal bağlamı atar, yine sığmıyorsa null', () => {
    const urun = (i: number, baglam: boolean): KayitUrunu => ({
      sku: `S${i}`,
      adet: 1,
      not: 'ş'.repeat(300),
      ad: 'ş'.repeat(200),
      cozuldu: true,
      ...(baglam ? { secimBaglami: { k: 'v'.repeat(900) } } : {}),
    })
    const sigar = Array.from({ length: 5 }, (_, i) => urun(i, true))
    expect(urunleriSigdir(sigar)).toEqual(sigar)
    // 50 kalem × (bağlam 900 bayt) ≈ 60 KB üstü; bağlamsız hâli (50 × ~1.1 KB) sığar
    const baglamAsan = Array.from({ length: 50 }, (_, i) => urun(i, true))
    const sonuc = urunleriSigdir(baglamAsan)
    expect(sonuc).not.toBeNull()
    expect(sonuc?.every((u) => !('secimBaglami' in u))).toBe(true)
    expect(jsonbBayt(sonuc)).toBeLessThanOrEqual(SINIR.urunlerJson)
    // bağlamsız da sığmıyor: 50 × (300 + 200 dört baytlık nokta) taşar
    const dev = Array.from({ length: 50 }, (_, i) => ({ ...urun(i, false), not: '😀'.repeat(300), ad: '😀'.repeat(200) }))
    expect(urunleriSigdir(dev)).toBeNull()
    expect(SINIR.urunlerJson).toBeLessThan(65536)
  })

  it('teknik nesnesinin en kötü hâli tablo sınırının (1024 bayt) altında', () => {
    const r = talepDogrula(a({ teknik: { debi: '😀'.repeat(40), basinc: '😀'.repeat(40), ses: 'cok-sessiz' } }))
    expect(r.ok && jsonbBayt(r.veri.teknik)).toBeLessThan(1024)
  })
})

describe('referans', () => {
  it('kimliğin son 8 hanesi, büyük harf', () => {
    expect(referansOlustur('0f8fad5b-d9cb-469f-a165-70867728950e')).toBe('7728950E')
  })
})

describe('istemciIp · sıra', () => {
  const basliklar = (o: Record<string, string>) => new Headers(o)

  it('cf-connecting-ip öncelikli', () => {
    expect(istemciIp(basliklar({ 'cf-connecting-ip': '203.0.113.7', 'x-forwarded-for': '1.1.1.1, 2.2.2.2' }))).toBe('203.0.113.7')
  })

  it('x-forwarded-for SON öğe (ilk öğe istemci tarafından yazılabilir)', () => {
    expect(istemciIp(basliklar({ 'x-forwarded-for': '9.9.9.9, 8.8.8.8, 203.0.113.9' }))).toBe('203.0.113.9')
  })

  it('x-real-ip KULLANILMAZ', () => {
    expect(istemciIp(basliklar({ 'x-real-ip': '6.6.6.6' }))).toBe('bilinmiyor')
    expect(istemciIp(basliklar({ 'x-real-ip': '6.6.6.6', 'x-forwarded-for': '5.5.5.5' }))).toBe('5.5.5.5')
  })

  it('başlık yoksa bilinmiyor; IP olmayan ya da aşırı uzun değer de bilinmiyor (kova şişmez)', () => {
    expect(istemciIp(basliklar({}))).toBe('bilinmiyor')
    expect(istemciIp(basliklar({ 'cf-connecting-ip': 'a'.repeat(200) }))).toBe('bilinmiyor')
    expect(istemciIp(basliklar({ 'cf-connecting-ip': '1.2.3.999' }))).toBe('bilinmiyor')
    expect(istemciIp(basliklar({ 'cf-connecting-ip': 'gecersiz-deger' }))).toBe('bilinmiyor')
  })

  it('IPv6 /64 önekine iner: aynı blok aynı kova, farklı blok farklı kova', () => {
    const k = (ip: string) => istemciIp(new Headers({ 'cf-connecting-ip': ip }))
    expect(k('2001:db8:1:2:3:4:5:6')).toBe('2001:db8:1:2::/64')
    expect(k('2001:db8:1:2::1')).toBe('2001:db8:1:2::/64')
    expect(k('2001:DB8:1:2:ffff:ffff:ffff:ffff')).toBe('2001:db8:1:2::/64')
    expect(k('2001:db8:1:3::1')).toBe('2001:db8:1:3::/64')
    expect(k('2001:db8::1')).toBe('2001:db8:0:0::/64')
    expect(k('::1')).toBe('0:0:0:0::/64')
    expect(k('[2001:db8:1:2::9]')).toBe('2001:db8:1:2::/64')
    expect(k('fe80::1%eth0')).toBe('fe80:0:0:0::/64')
    expect(istemciIp(new Headers({ 'x-forwarded-for': '9.9.9.9, 2001:db8:1:2::7' }))).toBe('2001:db8:1:2::/64')
  })

  it('IPv4-eşlenmiş IPv6 IPv4 kovasına iner (iki yazım biçimi)', () => {
    const k = (ip: string) => istemciIp(new Headers({ 'cf-connecting-ip': ip }))
    expect(k('::ffff:192.0.2.1')).toBe('192.0.2.1')
    expect(k('::ffff:c000:201')).toBe('192.0.2.1')
    expect(k('0:0:0:0:0:ffff:c000:0201')).toBe('192.0.2.1')
    expect(k('192.0.2.1')).toBe('192.0.2.1')
    expect(k('::ffff:192.0.2.999')).toBe('bilinmiyor')
  })
})

describe('IPv6 /56 kaba kova', () => {
  it('aynı /56 (ilk üç grup + dördüncü grubun üst baytı) tek kova; /56 sınırı geçilince ayrı', () => {
    const a = ipKabaKovasi56('2001:db8:cafe:1::1')
    expect(a).toBe('2001:db8:cafe:0::/56')
    expect(ipKabaKovasi56('2001:db8:cafe:ff:ffff:ffff:ffff:ffff')).toBe(a)
    expect(ipKabaKovasi56('2001:db8:cafe:100::1')).not.toBe(a)
    expect(ipKabaKovasi56('2001:db8:caff:1::1')).not.toBe(a)
  })
  it('IPv4, IPv4-eşlenmiş ve ayrıştırılamayan değerde kaba kova yok (null)', () => {
    for (const ip of ['192.0.2.1', '::ffff:192.0.2.1', '::ffff:c000:201', 'bozuk', '1.2.3', '2001:db8::1::2', '']) {
      expect(ipKabaKovasi56(ip), ip).toBeNull()
    }
  })
  it('istemciIp56 aynı başlık sırasını kullanır (cf → XFF son); x-real-ip okunmaz', () => {
    const b = (h: Record<string, string>) => ({ get: (k: string) => h[k] ?? null })
    expect(istemciIp56(b({ 'cf-connecting-ip': '2001:db8:cafe:1::1' }))).toBe(ipKabaKovasi56('2001:db8:cafe:1::1'))
    expect(istemciIp56(b({ 'x-forwarded-for': '9.9.9.9, 2001:db8:cafe:1::1' }))).toBe(ipKabaKovasi56('2001:db8:cafe:1::1'))
    expect(istemciIp56(b({ 'x-real-ip': '2001:db8:cafe:1::1' }))).toBeNull()
    expect(istemciIp56(b({}))).toBeNull()
  })
})

describe('sinirliSentry', () => {
  it('aynı anahtar aralık içinde bir kez gider; aralık dolunca yeniden; başka anahtar ayrı sınırda', async () => {
    let t = 1_000_000
    const gidenler: Array<{ mesaj: string; ek: Record<string, unknown> }> = []
    const bildir = sinirliSentry(async (mesaj, _seviye, ek) => void gidenler.push({ mesaj, ek }), { simdi: () => t, aralikMs: 300_000 })
    await bildir('A', 'a mesaj')
    await bildir('A', 'a mesaj')
    t += 299_999
    await bildir('A', 'a mesaj')
    expect(gidenler).toHaveLength(1)
    await bildir('B', 'b mesaj')
    expect(gidenler).toHaveLength(2)
    t += 2
    await bildir('A', 'a mesaj')
    expect(gidenler).toHaveLength(3)
    expect(gidenler[0].ek).toEqual({ kod: 'A' })
  })
  it('takılan gönderici yanıtı beklemeyle sınırlı tutar ve atılan hata yutulur', async () => {
    const bas = performance.now()
    await sinirliSentry(() => new Promise<void>(() => {}), { beklemeMs: 40 })('T', 'm')
    expect(performance.now() - bas).toBeLessThan(1000)
    await expect(sinirliSentry(async () => { throw new Error('ag') })('E', 'm')).resolves.toBeUndefined()
    await expect(sinirliSentry(() => { throw new Error('eşzamanlı') })('S', 'm')).resolves.toBeUndefined()
  })
  it('anahtar haritası sınırsız büyümez (50 anahtardan sonra temizlenir)', async () => {
    let n = 0
    const bildir = sinirliSentry(async () => void (n += 1), { simdi: () => 5 })
    for (let i = 0; i < 120; i++) await bildir(`k${i}`, 'm')
    expect(n).toBe(120)
  })
})

describe('HMAC anahtarları', () => {
  it('hmacHex RFC 4231 test vektörü 2 ile aynı (bağımsız kaynak)', async () => {
    expect(await hmacHex('Jefe', 'what do ya want for nothing?')).toBe(
      '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843',
    )
  })

  it('anahtar HAM e-posta/telefon/IP içermez, düz SHA-256 özeti de değildir', async () => {
    const eposta = 'ayse.yilmaz@example.com'
    const k = await sayacAnahtari('sir-1', 'satis-talep-eposta', eposta)
    expect(k).toMatch(/^satis-talep-eposta:[0-9a-f]{32}$/)
    expect(k).not.toContain('ayse')
    expect(k).not.toContain('example')
    const duz = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(eposta)))
    const duzHex = Array.from(duz).map((x) => x.toString(16).padStart(2, '0')).join('')
    expect(k.split(':')[1]).not.toBe(duzHex.slice(0, 32))
    const ip = await sayacAnahtari('sir-1', 'satis-talep-ip', '203.0.113.7')
    expect(ip).not.toContain('203')
  })

  it('aynı değer farklı sırla ve farklı önekle farklı anahtar verir; aynı girdi aynı anahtarı', async () => {
    const x = await sayacAnahtari('sir-1', 'satis-talep-tel', '5321234567')
    expect(await sayacAnahtari('sir-1', 'satis-talep-tel', '5321234567')).toBe(x)
    expect((await sayacAnahtari('sir-2', 'satis-talep-tel', '5321234567')).split(':')[1]).not.toBe(x.split(':')[1])
    expect((await sayacAnahtari('sir-1', 'satis-talep-geri-tel', '5321234567')).split(':')[1]).not.toBe(x.split(':')[1])
  })

  it('telefonOzu: 0532 / +90 532 / 90532 aynı kovaya düşer', () => {
    expect(telefonOzu('0532 123 45 67')).toBe('5321234567')
    expect(telefonOzu('+90 (532) 123-45-67')).toBe('5321234567')
    expect(telefonOzu('1234567')).toBe('1234567')
  })

  it('gövde imzası: aynı talep aynı imza, sıra farkı ve büyük/küçük harf etkisiz, bir kalem farkı farklı', () => {
    const taban = {
      tur: 'teklif',
      yol: 'a',
      ad: 'Ayşe',
      eposta: 'A@B.CO',
      telefonOzu: null,
      firma: null,
      rol: null,
      donusKanallari: ['telefon', 'eposta'],
      pazarlamaIzni: false,
      il: null,
      sektorler: ['otel', 'konut'],
      projeDurumu: null,
      zaman: null,
      projeAdi: null,
      ekNot: null,
      muadil: null,
      montaj: null,
      siklik: null,
      ihtiyac: null,
      teknik: null,
      urunler: [
        { sku: 'A', adet: 1, not: null },
        { sku: 'B', adet: 2, not: null },
      ],
    }
    const t = '11111111-1111-4111-8111-111111111111'
    const imza = govdeImzasi(t, taban)
    expect(govdeImzasi(t, { ...taban, eposta: 'a@b.co', donusKanallari: ['eposta', 'telefon'], sektorler: ['konut', 'otel'], urunler: [...taban.urunler].reverse() })).toBe(imza)
    expect(govdeImzasi(t, { ...taban, urunler: [{ sku: 'A', adet: 1, not: null }, { sku: 'B', adet: 3, not: null }] })).not.toBe(imza)
    expect(govdeImzasi('22222222-2222-4222-8222-222222222222', taban)).not.toBe(imza)
    // ticari ileti izni imzaya girer: aynı içerik izinsiz ve izinli farklı imza verir; izin yok/false aynıdır
    expect(govdeImzasi(t, { ...taban, pazarlamaIzni: true })).not.toBe(imza)
    expect(govdeImzasi(t, { ...taban, pazarlamaIzni: false })).toBe(imza)
  })
})

describe('icBildirimOlustur · serbest metin KAÇIŞLI, müşteri adresi gövdede alıcı değil', () => {
  const girdi = {
    id: '0f8fad5b-d9cb-469f-a165-70867728950e',
    tur: 'teklif' as const,
    yol: 'b' as const,
    ad: '<script>alert(1)</script>Ali',
    eposta: 'ali@example.com',
    telefon: '0532 123 45 67',
    firma: '<b>ACME</b>',
    rol: null,
    donusKanallari: ['eposta'],
    il: 'Ankara',
    sektorler: ['otel'],
    projeDurumu: null,
    zaman: null,
    projeAdi: null,
    ekNot: null,
    muadil: null,
    montaj: null,
    siklik: null,
    ihtiyac: 'Satır bir\n<img src=x onerror=alert(1)>',
    teknik: null,
    urunler: [
      { sku: 'ABC-1', adet: 2, not: '"><a href="https://kotu.example">tıkla</a>', ad: 'Fan <x>', cozuldu: true },
      { sku: 'YOK-9', adet: 1, not: null, ad: null, cozuldu: false },
    ],
  }

  it('HTML kaçışı: ham etiket ve öznitelik kırıcı yok', () => {
    const ic = icBildirimOlustur(girdi, kacirSade)
    expect(ic.html).not.toContain('<script>')
    expect(ic.html).not.toContain('<img')
    expect(ic.html).not.toContain('<a href=')
    expect(ic.html).not.toContain('<b>ACME')
    expect(ic.html).toContain('&lt;script&gt;')
    expect(ic.html).toContain('&lt;img src=x onerror=alert(1)&gt;')
    expect(ic.html).toContain('Fan &lt;x&gt;')
  })

  it('konu satırı 60 KOD NOKTASINA kesilir (vekil çifti ortadan bölünmez)', () => {
    const ic = icBildirimOlustur({ ...girdi, ad: '😀'.repeat(100) }, kacirSade)
    const ad = ic.subject.split(' — ')[1]
    expect(Array.from(ad)).toHaveLength(60)
    expect(ic.subject.isWellFormed()).toBe(true)
  })

  it('çözülemeyen ürün satırı düşmez ve işaretlenir; konu satırında satır sonu yok, ad 60 karakterle sınırlı', () => {
    const ic = icBildirimOlustur({ ...girdi, ad: `Uzun\r\nAd ${'x'.repeat(100)}` }, kacirSade)
    expect(ic.html).toContain('Katalogda bulunamadı')
    expect(ic.html).toContain('YOK-9')
    expect(ic.subject).not.toMatch(/[\r\n]/)
    expect(ic.subject.length).toBeLessThan(120)
    expect(ic.subject).toContain('#7728950E')
  })

  it('Idempotency anahtarı olayın kimliğidir (talep kimliği), zamanlı/rastgele değil', () => {
    expect(icBildirimOlustur(girdi, kacirSade).idempotencyKey).toBe('satis-talep-ic/0f8fad5b-d9cb-469f-a165-70867728950e')
  })
})

describe('talepDogrula · ticari ileti izni (STS-81)', () => {
  const IZIN = { pazarlamaIzni: true, pazarlamaIzniMetinSurumu: '2026-12-24', pazarlamaIzniDil: 'tr' }
  const izinli = (ek: Record<string, unknown> = {}) => a({ ...IZIN, ...ek })

  it('izin true + yayımlanmış sürüm + dil: üç alan veriye geçer (tr ve en)', () => {
    for (const dil of ['tr', 'en']) {
      const r = talepDogrula(izinli({ pazarlamaIzniDil: dil }))
      expect(r.ok).toBe(true)
      if (!r.ok) continue
      expect(r.veri.pazarlamaIzni).toBe(true)
      expect(r.veri.pazarlamaIzniMetinSurumu).toBe('2026-12-24')
      expect(r.veri.pazarlamaIzniDil).toBe(dil)
    }
  })

  it('izin yok / false: sürüm ve dil gövdede olsa bile YOK SAYILIR (null), talep düşmez', () => {
    const ekler = [{}, { pazarlamaIzni: false }, { pazarlamaIzni: false, pazarlamaIzniMetinSurumu: '2026-12-24', pazarlamaIzniDil: 'tr' }, { pazarlamaIzniMetinSurumu: 'çöp', pazarlamaIzniDil: 'de' }]
    for (const ek of ekler) {
      const r = talepDogrula(a(ek))
      expect(r.ok, JSON.stringify(ek)).toBe(true)
      if (!r.ok) continue
      expect(r.veri.pazarlamaIzni).toBe(false)
      expect(r.veri.pazarlamaIzniMetinSurumu).toBeNull()
      expect(r.veri.pazarlamaIzniDil).toBeNull()
    }
  })

  it('yalnız boolean true izindir: "true" dizgesi, 1, null, dizi, nesne izin SAYILMAZ (false, hatasız)', () => {
    for (const deger of ['true', 1, null, [true], { v: true }, 'evet']) {
      const r = talepDogrula(a({ pazarlamaIzni: deger, pazarlamaIzniMetinSurumu: '2026-12-24', pazarlamaIzniDil: 'tr' }))
      expect(r.ok, JSON.stringify(deger)).toBe(true)
      if (r.ok) expect(r.veri.pazarlamaIzni).toBe(false)
    }
  })

  it('izin true ama sürüm geçersiz: RET pazarlama_izni_gecersiz (bilinmeyen, eksik, tür hatalı, biçim bozuk)', () => {
    for (const surum of ['2026-12-23', '2027-01-01', '', ' 2026-12-24', '2026-12-24 ', '2026-12-24\n', 20261224, null, ['2026-12-24'], undefined]) {
      expect(hata(izinli({ pazarlamaIzniMetinSurumu: surum })), JSON.stringify(surum)).toBe('pazarlama_izni_gecersiz')
    }
  })

  it('izin true ama dil geçersiz: RET pazarlama_izni_gecersiz (de, boş, büyük harf, tür hatalı, eksik)', () => {
    for (const dil of ['de', '', 'TR', 'En', 'tr ', 1, null, ['tr'], undefined]) {
      expect(hata(izinli({ pazarlamaIzniDil: dil })), JSON.stringify(dil)).toBe('pazarlama_izni_gecersiz')
    }
  })

  it('izin true + e-posta ham dizgede dolu ama NORMALİZE değeri boş (yalnız kontrol karakteri): RET, izin yazılmaz (STS-88)', () => {
    const kontrolOnly = ['\u0001', '\u0000', '\u007f', '\u0085', ' \u0001 \u0002 ']
    for (const eposta of kontrolOnly) {
      const govde = a({ ...IZIN, iletisim: { ad: 'Ali', telefon: '0532 111 22 33', eposta } })
      expect(hata(govde), JSON.stringify(eposta)).toBe('pazarlama_izni_gecersiz')
    }
    // izinsiz aynı gövde: e-posta yok sayılır, telefonla talep geçer (izin yok)
    const izinsiz = talepDogrula(a({ iletisim: { ad: 'Ali', telefon: '0532 111 22 33', eposta: '\u0001' } }))
    expect(izinsiz.ok).toBe(true)
    if (izinsiz.ok) {
      expect(izinsiz.veri.eposta).toBeNull()
      expect(izinsiz.veri.pazarlamaIzni).toBe(false)
    }
  })

  it('izin true + 200 karakteri aşan ya da metin olmayan e-posta: eposta_gecersiz (düzeltilebilir hata kodu), izin yazılmaz (STS-88)', () => {
    const uzun = `${'x'.repeat(200)}@example.com`
    for (const eposta of [uzun, 42]) {
      const govde = a({ ...IZIN, iletisim: { ad: 'Ali', telefon: '0532 111 22 33', eposta } })
      expect(hata(govde), String(eposta).slice(0, 20)).toBe('eposta_gecersiz')
    }
  })

  it('geri arama gövdesi de aynı kuralı taşır (izin true + geçerli → veri; geçersiz → ret; izinsiz → false)', () => {
    const geri = (ek: Record<string, unknown>, eposta?: string) => ({
      tur: 'geri-arama',
      iletisim: { ad: 'Ali', telefon: '0532 111 22 33', ...(eposta ? { eposta } : {}) },
      ...KVKK,
      ...ek,
    })
    const r = talepDogrula(geri(IZIN, 'ali@example.com'))
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.veri.pazarlamaIzniDil).toBe('tr')
    // izin metni yalnız e-posta kanalını kapsar: e-postasız kayda izin yazılmaz (geri arama ve teklif)
    expect(hata(geri(IZIN))).toBe('pazarlama_izni_gecersiz')
    expect(hata(geri(IZIN, '   '))).toBe('pazarlama_izni_gecersiz')
    expect(hata(geri({ ...IZIN, pazarlamaIzniDil: 'de' }))).toBe('pazarlama_izni_gecersiz')
    const yok = talepDogrula(geri({}))
    expect(yok.ok).toBe(true)
    if (yok.ok) expect(yok.veri.pazarlamaIzni).toBe(false)
  })

  it('istemci zamanı alanı veriye girmez: izin zamanını uç atar', () => {
    const r = talepDogrula(izinli({ pazarlamaIzniAt: '1999-01-01T00:00:00Z', pazarlama_izni_at: '1999-01-01T00:00:00Z' }))
    expect(r.ok).toBe(true)
    if (r.ok) expect(JSON.stringify(r.veri)).not.toContain('1999')
  })

  it('site sabitiyle bağ: sitenin PAZARLAMA_IZNI_METIN_SURUMU değeri uçtaki yayımlanmış listede VAR; liste biçimi tablo desenine uyar', () => {
    const kaynak = fs.readFileSync(path.resolve(__dirname, '../../../../apps/site/lib/teklif/misafir-talep.ts'), 'utf8')
    const eslesme = /export const PAZARLAMA_IZNI_METIN_SURUMU = '([^']+)'/.exec(kaynak)
    expect(eslesme?.[1], 'site sabiti bulunamadı').toBeDefined()
    expect(YAYIMLANMIS_IZIN_SURUMLERI).toContain(eslesme?.[1])
    for (const s of YAYIMLANMIS_IZIN_SURUMLERI) expect(s).toMatch(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/)
  })
})
