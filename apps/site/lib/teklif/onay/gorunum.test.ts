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

  it('tarihYaz: gg.aa.yyyy; boş ve bozuk girdi boş dize', () => {
    expect(tarihYaz('2026-12-22')).toBe('22.12.2026')
    expect(tarihYaz('2026-12-22T10:00:00Z')).toBe('22.12.2026')
    expect(tarihYaz(null)).toBe('')
    expect(tarihYaz('abc')).toBe('')
  })
})

describe('para ve sayı yazımı (TO-5, TO-6)', () => {
  it('paraYaz: tr-TR, iki ondalık, simge sonda', () => {
    expect(paraYaz(14976.58, 'TRY', 'tr')).toBe('14.976,58 ₺')
    expect(paraYaz(6240.24, 'TRY', 'tr')).toBe('6.240,24 ₺')
    expect(paraYaz(0, 'TRY', 'tr')).toBe('0,00 ₺')
    expect(paraYaz(1234567.5, 'USD', 'tr')).toBe('1.234.567,50 $')
    expect(paraYaz(10, 'EUR', 'tr')).toBe('10,00 €')
    expect(paraYaz(14976.58, 'TRY', 'en')).toBe('14,976.58 ₺')
  })

  it('paraYaz: sonsuz ya da sayı olmayan tutar 0 yazılır, "NaN" ekrana çıkmaz', () => {
    expect(paraYaz(Number.NaN, 'TRY', 'tr')).toBe('0,00 ₺')
    expect(paraYaz(Number.POSITIVE_INFINITY, 'TRY', 'tr')).toBe('0,00 ₺')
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
    expect(await teklifOku({ ...girdi, belirtec: null })).toEqual({ tur: 'yok' })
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

  it('sağlayıcı fırlatırsa yok döner (ham hata dışarı çıkmaz)', async () => {
    const saglayici: TeklifSaglayici = { oku: () => Promise.reject(new Error('veritabani-ham-hata')) }
    expect(await teklifOku(girdi, saglayici)).toEqual({ tur: 'yok' })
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
