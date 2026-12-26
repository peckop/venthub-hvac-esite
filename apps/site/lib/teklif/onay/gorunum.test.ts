// @vitest-environment node
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { GECERLI_SECIM, GIRILMEDI_SECIM } from '@/components/teklif-onay/teklif-onay.fikstur'
import { ONAY_UCLARI_ACIK, TALEP_GONDERIMI_ACIK } from '../gonderim'
import {
  bugunIso,
  iskontoYaz,
  kalanGun,
  kararDurumu,
  miktarYaz,
  ozetParaYaz,
  paraYaz,
  secimKaydiCoz,
  tarihYaz,
  UYARI_ESIGI_GUN,
} from './gorunum'
import { BELIRTEC_EN_UZUN, TEKLIF_NO_KALIBI, bagliSaglayici, teklifOku, type TeklifSaglayici } from './oku'
import { ORNEK } from '@/components/teklif-onay/teklif-onay.fikstur'

/**
 * STS-52 (TSR-200): görünüm modelinin saf yardımcıları ve okuma sınırı. Sağlayıcı bu PR'da BAĞLI DEĞİLDİR: `teklifOku` her
 * çağrıda `yok` döner (sayfa 404 verir). Sahte yalnız sağlayıcıdır; tarih, para ve zod gerçektir.
 */
const burasi = path.dirname(fileURLToPath(import.meta.url))

describe('tarih ve süre (TO-3, TO-10, TO-18)', () => {
  it('kalanGun: bugün 0, yarın 1, dün -1, 14 gün 14; geçersiz girdi null', () => {
    expect(kalanGun('2026-12-22', '2026-12-22')).toBe(0)
    expect(kalanGun('2026-12-23', '2026-12-22')).toBe(1)
    expect(kalanGun('2026-12-21', '2026-12-22')).toBe(-1)
    expect(kalanGun('2027-01-05', '2026-12-22')).toBe(14)
    expect(kalanGun(null, '2026-12-22')).toBeNull()
    expect(kalanGun('yarın', '2026-12-22')).toBeNull()
    expect(kalanGun('2026-12-22', 'bugün')).toBeNull()
  })

  it('kalanGun: yaz saati değişimi gün sayısını bozmaz (UTC gün aritmetiği)', () => {
    expect(kalanGun('2027-03-30', '2027-03-26')).toBe(4)
    expect(kalanGun('2026-10-26', '2026-10-24')).toBe(2)
  })

  it('bugunIso: Türkiye günü (gece yarısı sınırı UTC+3)', () => {
    expect(bugunIso(new Date('2026-12-22T20:59:59Z'))).toBe('2026-12-22')
    expect(bugunIso(new Date('2026-12-22T21:00:00Z'))).toBe('2026-12-23')
  })

  it('kararDurumu: gönderilmiş + süresi var → işlem; eşik 3 gün dahil uyarı, 4 gün uyarısız', () => {
    expect(UYARI_ESIGI_GUN).toBe(3)
    expect(kararDurumu({ durum: 'gonderildi', gecerlilik: '2027-01-05' }, '2026-12-22')).toMatchObject({ islem: true, uyari: false, kapali: false, kabul: false, gun: 14 })
    expect(kararDurumu({ durum: 'gonderildi', gecerlilik: '2026-12-25' }, '2026-12-22')).toMatchObject({ islem: true, uyari: true })
    expect(kararDurumu({ durum: 'gonderildi', gecerlilik: '2026-12-26' }, '2026-12-22')).toMatchObject({ islem: true, uyari: false })
    // Son gün (kalan 0) hâlâ işlem alır; ertesi gün dolar.
    expect(kararDurumu({ durum: 'gonderildi', gecerlilik: '2026-12-22' }, '2026-12-22')).toMatchObject({ islem: true, bitti: false, uyari: true })
    expect(kararDurumu({ durum: 'gonderildi', gecerlilik: '2026-12-21' }, '2026-12-22')).toMatchObject({ islem: false, bitti: true, uyari: true, kapali: true })
  })

  it('kararDurumu: kabul ve siparişe dönmüş uyarısız; gönderilmemiş durumlar kapalı; geçerlilik yoksa süre sorunu yok', () => {
    expect(kararDurumu({ durum: 'kabul', gecerlilik: '2026-12-01' }, '2026-12-22')).toMatchObject({ kabul: true, kapali: false, uyari: false })
    expect(kararDurumu({ durum: 'siparise_dondu', gecerlilik: null }, '2026-12-22')).toMatchObject({ kabul: true, kapali: false })
    expect(kararDurumu({ durum: 'taslak', gecerlilik: '2027-01-05' }, '2026-12-22')).toMatchObject({ islem: false, kapali: true })
    expect(kararDurumu({ durum: 'eski_surum', gecerlilik: '2027-01-05' }, '2026-12-22')).toMatchObject({ kapali: true, eskiSurum: true })
    expect(kararDurumu({ durum: 'gonderildi', gecerlilik: null }, '2026-12-22')).toMatchObject({ islem: true, gun: null, uyari: false, bitti: false })
  })

  it('kararDurumu (STS-105 K2): kalemler ve toplamlar birbirini TUTMUYORSA işlem AÇILMAZ; toleransı (kalem sayısı kadar kuruş) aşmayan fark geçer', () => {
    const g = { durum: 'gonderildi' as const, gecerlilik: '2027-01-05' }
    const kalemler = ORNEK.kalemler
    const n = kalemler.length
    expect(kararDurumu({ ...g, toplamlar: ORNEK.toplamlar, kalemler }, '2026-12-22')).toMatchObject({ islem: true })
    // Kalem toplamı ara toplamdan farklı
    expect(kararDurumu({ ...g, toplamlar: { ...ORNEK.toplamlar, araToplam: ORNEK.toplamlar.araToplam + 5 }, kalemler }, '2026-12-22')).toMatchObject({ islem: false, kapali: true })
    // Ara toplam + KDV genel toplamdan farklı
    expect(kararDurumu({ ...g, toplamlar: { ...ORNEK.toplamlar, genel: ORNEK.toplamlar.genel + 5 }, kalemler }, '2026-12-22')).toMatchObject({ islem: false, kapali: true })
    // Tolerans sınırı: n kuruş geçer, n+1 kuruş geçmez
    expect(kararDurumu({ ...g, toplamlar: { ...ORNEK.toplamlar, araToplam: ORNEK.toplamlar.araToplam + n / 100, kdv: ORNEK.toplamlar.kdv - n / 100 }, kalemler }, '2026-12-22')).toMatchObject({ islem: true })
    expect(kararDurumu({ ...g, toplamlar: { ...ORNEK.toplamlar, araToplam: ORNEK.toplamlar.araToplam + (n + 1) / 100 }, kalemler }, '2026-12-22')).toMatchObject({ islem: false })
    // Kalem listesi verilmediyse (eski çağrılar) denetim yapılmaz
    expect(kararDurumu({ ...g, toplamlar: ORNEK.toplamlar }, '2026-12-22')).toMatchObject({ islem: true })
  })

  it('kararDurumu: genel toplam sonlu değilse ya da dolu geçerlilik çözülemiyorsa işlem AÇILMAZ (kapalı)', () => {
    const toplam = ORNEK.toplamlar
    expect(kararDurumu({ durum: 'gonderildi', gecerlilik: '2027-01-05', toplamlar: toplam }, '2026-12-22')).toMatchObject({ islem: true })
    for (const genel of [Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(kararDurumu({ durum: 'gonderildi', gecerlilik: '2027-01-05', toplamlar: { ...toplam, genel } }, '2026-12-22'), String(genel)).toMatchObject({ islem: false, kapali: true })
    }
    expect(kararDurumu({ durum: 'gonderildi', gecerlilik: 'yarın', toplamlar: toplam }, '2026-12-22')).toMatchObject({ islem: false, kapali: true })
  })

  it('tarihYaz: gg.aa.yyyy; boş ve bozuk girdi boş dize', () => {
    expect(tarihYaz('2026-12-22')).toBe('22.12.2026')
    expect(tarihYaz('2026-12-22T10:00:00Z')).toBe('22.12.2026')
    expect(tarihYaz(null)).toBe('')
    expect(tarihYaz('abc')).toBe('')
  })
})

describe('para ve sayı yazımı (TO-5, TO-6)', () => {
  it('paraYaz: tr-TR, iki ondalık, simge sonda', () => {
    expect(paraYaz(14976.58, 'TRY')).toBe('14.976,58 ₺')
    expect(paraYaz(6240.24, 'TRY')).toBe('6.240,24 ₺')
    expect(paraYaz(0, 'TRY')).toBe('0,00 ₺')
    expect(paraYaz(1234567.5, 'USD')).toBe('1.234.567,50 $')
    expect(paraYaz(10, 'EUR')).toBe('10,00 €')
    expect(paraYaz(14976.58, 'TRY')).toBe('14.976,58 ₺') // EN sayfada da tr-TR (dile göre değişmez)
  })

  it('ozetParaYaz: simge ÖNDE (özet şeridi ve karar kutusu), sayı kısmı paraYaz ile aynı; sayı olmayan "–"', () => {
    expect(ozetParaYaz(14976.58, 'TRY')).toBe('₺14.976,58')
    expect(ozetParaYaz(1234567.5, 'USD')).toBe('$1.234.567,50')
    expect(ozetParaYaz(10, 'EUR')).toBe('€10,00')
    expect(ozetParaYaz(Number.NaN, 'TRY')).toBe('–')
    expect(ozetParaYaz(Number.POSITIVE_INFINITY, 'TRY')).toBe('–')
  })

  it('paraYaz: sonsuz ya da sayı olmayan tutar "0,00" YAZILMAZ (sahte sıfır olur), "NaN" da çıkmaz: "–"', () => {
    expect(paraYaz(Number.NaN, 'TRY')).toBe('–')
    expect(paraYaz(Number.POSITIVE_INFINITY, 'TRY')).toBe('–')
  })

  it('iskontoYaz: yalnız sıfırdan büyükler "%x + %y"; boşsa boş dize', () => {
    expect(iskontoYaz([10, 5])).toBe('%10 + %5')
    expect(iskontoYaz([0, 7.5])).toBe('%7,5')
    expect(iskontoYaz([])).toBe('')
    expect(iskontoYaz([0])).toBe('')
  })

  it('miktarYaz: TR virgül, EN nokta', () => {
    expect(miktarYaz(2, 'tr')).toBe('2')
    expect(miktarYaz(2.5, 'tr')).toBe('2,5')
    expect(miktarYaz(2.5, 'en')).toBe('2.5')
  })
})

describe('TO-27: secimKaydiCoz', () => {
  it('geçerli kayıt DS verisine çevrilir (hat, kaydedildi, sürüm taşınmaz)', () => {
    expect(secimKaydiCoz(GECERLI_SECIM)).toEqual({
      yontem: 'egri',
      debiM3h: 4200,
      basincPa: 180,
      kademe: '2',
      calismaNoktasi: { q: 4350, p: 172 },
      hukum: 'yeter',
    })
  })

  it('"girilmedi", kayıtsız, bozuk ve sıkılığı bozan kayıt null (hiçbir şey çizilmez)', () => {
    expect(secimKaydiCoz(GIRILMEDI_SECIM)).toBeNull()
    expect(secimKaydiCoz(null)).toBeNull()
    expect(secimKaydiCoz(undefined)).toBeNull()
    expect(secimKaydiCoz({ ...GECERLI_SECIM, fiyat: 1 })).toBeNull()
    expect(secimKaydiCoz({ ...GECERLI_SECIM, surum: 2 })).toBeNull()
    expect(secimKaydiCoz({ ...GECERLI_SECIM, debiM3h: null })).toBeNull()
    expect(secimKaydiCoz('{"yontem":"egri"}')).toBeNull()
  })
})

describe('müşteri yüzü: gizli alan yok (TO-5)', () => {
  it('model tipi maliyet, kâr, alış ve iç not alanı TAŞIMAZ (kaynak taraması)', () => {
    const kaynak = readFileSync(path.join(burasi, 'gorunum.ts'), 'utf8')
    // Yorumlar ayıklanır: tip bildirimindeki alan adlarına bakılır, açıklama metnine değil.
    const kod = kaynak.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
    for (const yasak of ['maliyet', 'cost', 'kar', 'profit', 'margin', 'alis', 'purchase', 'ic_not', 'icNot', 'internal', 'not_ic']) {
      expect(new RegExp(`\\b${yasak}\\b`, 'i').test(kod), yasak).toBe(false)
    }
    // Bekçi çalışıyor: yasak adı taşıyan bir tip bildirimi yakalanırdı.
    expect(/\bmaliyet\b/i.test('interface X { maliyet: number }')).toBe(true)
  })

  it('örnek model gerçek biçimde yalnız satış alanlarını taşır', () => {
    expect(Object.keys(ORNEK.kalemler[0]!).sort()).toEqual(['aciklama', 'ad', 'fiyat', 'iskontolar', 'miktar', 'tutar'])
  })
})

describe('teklifOku sınırı (sağlayıcı bu PR\'da bağlı değil)', () => {
  const girdi = { no: 'TK-2026-0001', belirtec: 'k1', dil: 'tr' as const }

  it('sağlayıcı bağlı değil: HER istekte yok (sayfa 404); bağlı sağlayıcı yok', async () => {
    expect(bagliSaglayici()).toBeNull()
    expect(await teklifOku(girdi)).toEqual({ tur: 'yok' })
  })

  it('ağ çağrısı yapmaz (fetch hiç çağrılmaz)', async () => {
    const fetchSahte = vi.fn()
    vi.stubGlobal('fetch', fetchSahte)
    try {
      await teklifOku(girdi)
      expect(fetchSahte).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('TASARIM: sağlayıcı verilirse bulunan model döner; belirteç ve dil sağlayıcıya iletilir', async () => {
    const oku = vi.fn(async () => ({ tur: 'bulundu' as const, gorunum: ORNEK }))
    const saglayici: TeklifSaglayici = { oku }
    expect(await teklifOku(girdi, saglayici)).toEqual({ tur: 'bulundu', gorunum: ORNEK })
    expect(oku).toHaveBeenCalledWith(girdi)
  })

  it('geçersiz numara, boş ya da aşırı uzun belirteç sağlayıcıya HİÇ gitmez', async () => {
    const oku = vi.fn(async () => ({ tur: 'bulundu' as const, gorunum: ORNEK }))
    const saglayici: TeklifSaglayici = { oku }
    for (const kotu of ['', 'a b', '../x', 'a/b', 'x'.repeat(41), 'TK;DROP', 'çğ']) {
      expect(await teklifOku({ ...girdi, no: kotu }, saglayici), kotu).toEqual({ tur: 'yok' })
    }
    expect(await teklifOku({ ...girdi, belirtec: '' }, saglayici)).toEqual({ tur: 'yok' })
    expect(await teklifOku({ ...girdi, belirtec: 'k'.repeat(BELIRTEC_EN_UZUN + 1) }, saglayici)).toEqual({ tur: 'yok' })
    expect(oku).not.toHaveBeenCalled()
    expect(TEKLIF_NO_KALIBI.test('TK-2026-0001')).toBe(true)
  })

  it('sağlayıcı fırlatırsa yok döner (ham hata dışarı çıkmaz); sunucu günlüğüne TEK satır yazılır, belirteç ve hata iletisi içermez', async () => {
    const yazilan: string[] = []
    const yaz = vi.spyOn(process.stderr, 'write').mockImplementation((parca: string | Uint8Array) => {
      yazilan.push(String(parca))
      return true
    })
    try {
      const saglayici: TeklifSaglayici = { oku: () => Promise.reject(new Error('veritabani-ham-hata k1')) }
      expect(await teklifOku({ ...girdi, belirtec: 'gizli-belirtec-k1' }, saglayici)).toEqual({ tur: 'yok' })
    } finally {
      yaz.mockRestore()
    }
    expect(yazilan).toHaveLength(1)
    expect(yazilan[0]!.trim().split('\n')).toHaveLength(1)
    expect(yazilan[0]).not.toContain('gizli-belirtec')
    expect(yazilan[0]).not.toContain('veritabani-ham-hata')
  })

  it('çıktı strict doğrulamadan geçer: maliyet, kâr, alış, iç not ve bilinmeyen alan hiçbir yolda taşınmaz (üst, kalem, toplam, kabul, iletişim)', async () => {
    const kirli = {
      ...ORNEK,
      maliyet: 1,
      kar: 2,
      alis: 3,
      ic_not: 'GIZLI-IC-NOT',
      kalemler: ORNEK.kalemler.map((k) => ({ ...k, maliyet: 4, kar: 5, alis_fiyati: 6, ic_not: 'KALEM-GIZLI' })),
      toplamlar: { ...ORNEK.toplamlar, kar: 7 },
      iletisim: { tel: '+90 555 000 00 00', eposta: null, whatsapp: null, ic_not: 'ILETISIM-GIZLI' },
    }
    const saglayici: TeklifSaglayici = { oku: async () => ({ tur: 'bulundu', gorunum: kirli }) }
    const sonuc = await teklifOku(girdi, saglayici)
    expect(sonuc.tur).toBe('bulundu')
    const metin = JSON.stringify(sonuc)
    for (const sir of ['GIZLI', 'maliyet', 'alis', '"kar"', 'ic_not']) expect(metin, sir).not.toContain(sir)
    expect(sonuc.tur === 'bulundu' ? sonuc.gorunum.iletisim : null).toEqual({ tel: '+90 555 000 00 00', eposta: null, whatsapp: null })
  })

  it('bozuk model yok döner: genel toplam sayı değil, dolu geçerlilik çözülemiyor, bilinmeyen durum, eksik alan', async () => {
    const bozuklar: unknown[] = [
      { ...ORNEK, toplamlar: { ...ORNEK.toplamlar, genel: Number.NaN } },
      { ...ORNEK, toplamlar: { ...ORNEK.toplamlar, genel: Number.POSITIVE_INFINITY } },
      { ...ORNEK, gecerlilik: 'yarın' },
      { ...ORNEK, durum: 'bilinmeyen' },
      { ...ORNEK, kalemler: 'yok' },
      { ...ORNEK, surum: undefined },
      null,
      'metin',
    ]
    for (const ham of bozuklar) {
      const saglayici: TeklifSaglayici = { oku: async () => ({ tur: 'bulundu', gorunum: ham as typeof ORNEK }) }
      expect(await teklifOku(girdi, saglayici), JSON.stringify(ham)).toEqual({ tur: 'yok' })
    }
  })

  it('okuma sınırı dosyası sır, service_role ya da ağ çağrısı içermez (sağlayıcı ayrı kart)', () => {
    const kaynak = readFileSync(path.join(burasi, 'oku.ts'), 'utf8')
    const kod = kaynak.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
    for (const yasak of ['service_role', 'SERVICE_ROLE', 'fetch(', 'supabase', 'process.env', 'cookies(', 'headers(']) {
      expect(kod.includes(yasak), yasak).toBe(false)
    }
  })
})

describe('bayraklar', () => {
  it('onay uçları ve talep gönderimi KAPALI; iki bayrak ayrıdır', () => {
    expect(ONAY_UCLARI_ACIK).toBe(false)
    expect(TALEP_GONDERIMI_ACIK).toBe(false)
  })
})
