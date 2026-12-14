// @vitest-environment node
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'
import { z } from 'zod'

import { ELEMAN_PA } from '../../components/ds/data/basinc'
import { hukum } from '../../components/ds/data/fanEgrisi'
import {
  HAT_EN_COK_PARCA,
  HAT_PARCA_KIMLIKLERI,
  KADEME_EN_UZUN,
  KADEME_HTML_OZEL_KARAKTERLER,
  KADEME_YASAKLI_KARAKTER_KALIBI,
  KAYDEDILDI_KALIBI,
  KAYIT_BAYT_SINIRI,
  SECIM_BAGLAMI_SURUMU,
  SECIM_HUKUMLERI,
  SECIM_YONTEMLERI,
  secimBaglamiSemasi,
  type SecimBaglami,
} from './secim-baglami'

/**
 * INV-SECIM-BAGLAMI-2 (STS-3) · teklif kalemi seçim bağlamının zod şeması.
 *
 * İKİ ALT KAPI:
 *  (1) şema ↔ ORTAK ÖRNEKLER (secim-baglami.ornekler.json): her örneğin `zod` beklentisi şemayla birebir. Aynı dosyayı kök bekçi
 *      (src/__tests__/conformance/secim-baglami.test.ts) migration CHECK dallarına bağlar; Edge doğrulayıcısı (PR-2) da aynı
 *      dosyaya karşı sınanacak. Üç doğrulayıcının (zod, Edge, CHECK) ayrışmaması için TEK örnek kümesi vardır.
 *  (2) şema SABİTLERİ ↔ migration CHECK metni: yöntem ve hüküm kümeleri, kademe uzunluğu, zaman damgası kalıbı, sürüm, boyut
 *      sınırı iki yerde yazılıdır (TS sabiti, SQL); biri değişip öteki kalırsa kırmızı. Beklenen değerler SQL dosyasından okunur.
 *
 * Beklenen değerler örnek dosyasından ve elle yazılmış sınır örneklerinden gelir; şemanın kendi sabitinden TÜRETİLEN beklenti
 * yalnız "her sabit kabul edilir" türündedir ve karşısında bağımsız ret örnekleri durur.
 */

const ORNEK_DOSYASI = fileURLToPath(new URL('./secim-baglami.ornekler.json', import.meta.url))
const MIGRATION_DIZINI = fileURLToPath(new URL('../../../../supabase/migrations/', import.meta.url))

const ornekDosyasiSemasi = z.object({
  ornekler: z.array(
    z.object({
      ad: z.string().min(1),
      neden: z.string().min(20),
      zod: z.boolean(),
      db: z.boolean(),
      kural: z.string().min(1),
      deger: z.unknown(),
    }),
  ),
})
const ORNEKLER = ornekDosyasiSemasi.parse(JSON.parse(fs.readFileSync(ORNEK_DOSYASI, 'utf8'))).ornekler

const TABAN: SecimBaglami = {
  surum: 1,
  yontem: 'egri',
  debiM3h: 4200,
  basincPa: 180,
  kademe: '2',
  calismaNoktasi: { q: 4350, p: 172 },
  hat: { elemanlar: ['kanal', 'menfez'], emniyetYuzde: 15 },
  hukum: 'yeter',
  kaydedildi: '2026-12-14T11:13:08.123Z',
}

const gecerliMi = (deger: unknown): boolean => secimBaglamiSemasi.safeParse(deger).success

/**
 * Postgres `jsonb`nin SAYI metni: numeric tam ONDALIK açılır (üslü gösterim yok): `5e-324` → `0.` + 323 sıfır + `5` (326 karakter), en büyük çift
 * `1.7976931348623157e+308` → 309 hane. Postgres 17.4 çıktısıyla birebir doğrulandı (14 Aralık 2026); aşağıdaki "emülatör" testi ölçülmüş
 * değerleri sabit yazar.
 */
function tamOndalik(sayi: number): string {
  const e = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(JSON.stringify(sayi))
  if (e === null) throw new Error(`sayı biçimi tanınmadı: ${String(sayi)}`)
  const eksi = e[1] ?? ''
  const tam = e[2] ?? ''
  const us = Number(e[4] ?? '0')
  let rakamlar = tam + (e[3] ?? '')
  let nokta = tam.length + us
  if (nokta <= 0) {
    rakamlar = '0'.repeat(-nokta) + rakamlar
    nokta = 0
  } else if (nokta > rakamlar.length) {
    rakamlar += '0'.repeat(nokta - rakamlar.length)
  }
  const ic = rakamlar.slice(0, nokta).replace(/^0+(?=\d)/, '') || '0'
  const kesir = rakamlar.slice(nokta).replace(/0+$/, '')
  return eksi + ic + (kesir === '' ? '' : `.${kesir}`)
}

/**
 * `jsonb::text` çıktısı: anahtarlar önce bayt uzunluğuna, sonra bayt sırasına göre dizilir; ayraçlar `", "` ve `": "` (JSON.stringify'ın `","`
 * ve `":"`sinden UZUN); sayılar tam ondalık. DB CHECK boyutu bu metnin UTF-8 bayt sayısıyla (`octet_length(selection_context::text)`) ölçer.
 */
function jsonbMetni(deger: unknown): string {
  if (deger === null) return 'null'
  if (typeof deger === 'number') return tamOndalik(deger)
  if (typeof deger === 'boolean') return String(deger)
  if (typeof deger === 'string') return JSON.stringify(deger)
  if (Array.isArray(deger)) return `[${deger.map((oge: unknown) => jsonbMetni(oge)).join(', ')}]`
  if (typeof deger === 'object') {
    const girdiler: Array<[string, unknown]> = Object.entries(deger)
    girdiler.sort(([a], [b]) => Buffer.byteLength(a) - Buffer.byteLength(b) || Buffer.compare(Buffer.from(a), Buffer.from(b)))
    return `{${girdiler.map(([anahtar, deg]) => `${JSON.stringify(anahtar)}: ${jsonbMetni(deg)}`).join(', ')}}`
  }
  throw new Error('jsonb metni: desteklenmeyen değer')
}
const jsonbBayti = (deger: unknown): number => Buffer.byteLength(jsonbMetni(deger), 'utf8')

describe('INV-SECIM-BAGLAMI-2 · ortak örnek dosyası sağlam', () => {
  it('BOŞ EVREN MUHAFIZI: dosya okundu, yeterince örnek var, adlar tekil', () => {
    expect(ORNEKLER.length).toBeGreaterThanOrEqual(30)
    expect(new Set(ORNEKLER.map((o) => o.ad)).size).toBe(ORNEKLER.length)
  })

  it('her yöntem için en az bir kabul edilen örnek ve her `kural` etiketi ASCII kebab-case', () => {
    for (const yontem of SECIM_YONTEMLERI) {
      const bulundu = ORNEKLER.some((o) => {
        const sonuc = secimBaglamiSemasi.safeParse(o.deger)
        return o.zod && sonuc.success && sonuc.data.yontem === yontem
      })
      expect(bulundu, `kabul edilen ${yontem} örneği yok`).toBe(true)
    }
    for (const o of ORNEKLER) expect(o.kural, o.ad).toMatch(/^[a-z]+(?:-[a-z]+)*$/)
  })

  it("DEĞİŞMEZ: zod kabul ediyorsa DB de kabul eder (CHECK, zod'dan gevşektir; Edge-geçerli kayıt teklifi düşüremez)", () => {
    const ihlal = ORNEKLER.filter((o) => o.zod && !o.db).map((o) => o.ad)
    expect(ihlal).toEqual([])
  })
})

describe('INV-SECIM-BAGLAMI-2 · zod şeması ortak örneklerle birebir', () => {
  it.each(ORNEKLER.map((o) => [o.ad, o] as const))('%s', (_ad, ornek) => {
    const sonuc = secimBaglamiSemasi.safeParse(ornek.deger)
    expect(sonuc.success, ornek.neden).toBe(ornek.zod)
    // Kabul edilen kayıt AYNEN döner: şema dönüştürmez, kırpmaz, varsayılan eklemez (saklanan = gönderilen).
    if (sonuc.success) expect(sonuc.data).toEqual(ornek.deger)
  })
})

describe('INV-SECIM-BAGLAMI-2 · sınırlar ve kapalı kümeler (elle yazılmış örnekler)', () => {
  it('taban kayıt geçerli', () => {
    expect(gecerliMi(TABAN)).toBe(true)
  })

  it('hüküm: fanEgrisi.hukum() fonksiyonunun ürettiği her değer kabul edilir; bilinmeyen ve boş dize reddedilir', () => {
    // r = çalışma debisi / ihtiyaç: 1,5 → buyuk · 1 → yeter · 0,95 → sinirda · 0,5 → yetmez · null (kesişim yok) → yok
    const uretilen = [1.5, 1, 0.95, 0.5, null].map((r) => hukum(r))
    expect(uretilen).toEqual(['buyuk', 'yeter', 'sinirda', 'yetmez', 'yok'])
    for (const h of uretilen) expect(gecerliMi({ ...TABAN, hukum: h }), h).toBe(true)
    expect([...SECIM_HUKUMLERI].sort()).toEqual([...uretilen].sort())
    for (const kotu of ['mukemmel', '', 'YETER', 5]) expect(gecerliMi({ ...TABAN, hukum: kotu })).toBe(false)
  })

  it('yöntem: dört değer kabul, büyük harf ve boş dize ret', () => {
    for (const y of ['egri', 'debi', 'maks_debi', 'girilmedi']) {
      // Her yöntem için ölçü alanları kendi tutarlılığıyla kurulur (egri tabandır; diğerleri ölçüsüz geçerli kayıttır).
      const kayit =
        y === 'egri'
          ? TABAN
          : { ...TABAN, yontem: y, basincPa: null, calismaNoktasi: null, hat: null, hukum: null, debiM3h: y === 'girilmedi' ? null : 100 }
      expect(gecerliMi(kayit), y).toBe(true)
    }
    for (const kotu of ['EGRI', '', 'maksDebi', 'egri ']) expect(gecerliMi({ ...TABAN, yontem: kotu })).toBe(false)
  })

  it('sayılar: debi sıfırdan büyük, basınç sıfır dahil; NaN, sonsuz ve dize ret; emniyet payı yalnız sayı', () => {
    expect(gecerliMi({ ...TABAN, debiM3h: 0.0001 })).toBe(true)
    expect(gecerliMi({ ...TABAN, debiM3h: 0 })).toBe(false)
    expect(gecerliMi({ ...TABAN, debiM3h: -1 })).toBe(false)
    expect(gecerliMi({ ...TABAN, basincPa: 0 })).toBe(true)
    expect(gecerliMi({ ...TABAN, basincPa: -0.5 })).toBe(false)
    for (const kotu of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, '10', null, undefined]) {
      expect(gecerliMi({ ...TABAN, debiM3h: kotu }), String(kotu)).toBe(false)
    }
    for (const kotu of [Number.NaN, Number.POSITIVE_INFINITY, '15', null]) {
      expect(gecerliMi({ ...TABAN, hat: { elemanlar: [], emniyetYuzde: kotu } }), String(kotu)).toBe(false)
    }
    expect(gecerliMi({ ...TABAN, hat: { elemanlar: [], emniyetYuzde: 15.5 } })).toBe(true)
    for (const kotu of [Number.NaN, '1', null]) {
      expect(gecerliMi({ ...TABAN, calismaNoktasi: { q: kotu, p: 10 } }), String(kotu)).toBe(false)
      expect(gecerliMi({ ...TABAN, calismaNoktasi: { q: 10, p: kotu } }), String(kotu)).toBe(false)
    }
  })

  it('kademe: 1..40 karakter dize ya da null; boş dize ve 41 karakter ret', () => {
    expect(KADEME_EN_UZUN).toBe(40)
    expect(gecerliMi({ ...TABAN, kademe: 'a' })).toBe(true)
    expect(gecerliMi({ ...TABAN, kademe: 'a'.repeat(40) })).toBe(true)
    expect(gecerliMi({ ...TABAN, kademe: 'a'.repeat(41) })).toBe(false)
    expect(gecerliMi({ ...TABAN, kademe: '' })).toBe(false)
    expect(gecerliMi({ ...TABAN, kademe: null })).toBe(true)
  })

  it('zaman damgası: ISO-8601 biçimleri kabul; tarih-only, boşluklu ve geçersiz ay ret', () => {
    for (const iyi of ['2026-12-14T11:13:08Z', '2026-12-14T11:13:08.1Z', '2026-12-14T11:13:08.123456Z', '2026-12-14T14:13:08+03:00', '2026-12-14T11:13:08-05:30']) {
      expect(gecerliMi({ ...TABAN, kaydedildi: iyi }), iyi).toBe(true)
    }
    const kotuler = [
      '2026-12-14',
      '2026-12-14 11:13:08Z',
      '2026-13-14T11:13:08Z',
      '2026-12-14T24:00:00Z',
      '2026-12-14T11:13:08',
      '2026-12-14T11:13:08.1234567Z',
      ' 2026-12-14T11:13:08Z',
      '2026-12-14T11:13:08Z\n',
      20261214,
      null,
    ]
    for (const kotu of kotuler) expect(gecerliMi({ ...TABAN, kaydedildi: kotu }), String(kotu)).toBe(false)
    expect(KAYDEDILDI_KALIBI.flags).toBe('')
  })

  it('sürüm: yalnız sayı 1', () => {
    expect(SECIM_BAGLAMI_SURUMU).toBe(1)
    for (const kotu of [0, 2, '1', true, null]) expect(gecerliMi({ ...TABAN, surum: kotu })).toBe(false)
  })

  it('SIKI nesne: bilinmeyen anahtar (kök, çalışma noktası, hat) ret', () => {
    expect(gecerliMi({ ...TABAN, ekstra: 1 })).toBe(false)
    expect(gecerliMi({ ...TABAN, calismaNoktasi: { q: 1, p: 1, i: 0 } })).toBe(false)
    expect(gecerliMi({ ...TABAN, hat: { elemanlar: [], emniyetYuzde: 1, kanalBoyu: 3 } })).toBe(false)
  })

  it('her anahtar ZORUNLU (boşluk açıkça null): eksik anahtar ret', () => {
    for (const anahtar of Object.keys(TABAN)) {
      const eksik = Object.fromEntries(Object.entries(TABAN).filter(([k]) => k !== anahtar))
      expect(Object.keys(eksik)).toHaveLength(Object.keys(TABAN).length - 1)
      expect(gecerliMi(eksik), `${anahtar} eksik`).toBe(false)
    }
  })

  it('kök değer nesne değilse ret: null, dizi, dize, sayı, tanımsız', () => {
    for (const kotu of [null, [], 'egri', 1, undefined, true]) expect(gecerliMi(kotu)).toBe(false)
  })

  it('tutarlılık: her yöntemin kuralı iki yönde sınanır (kabul eden kol + reddeden kol)', () => {
    // egri: debi + basınç dolu; çalışma noktası dolu YA DA (boş ve hüküm 'yok')
    expect(gecerliMi({ ...TABAN, calismaNoktasi: null, hukum: 'yok' })).toBe(true)
    expect(gecerliMi({ ...TABAN, calismaNoktasi: null, hukum: 'yeter' })).toBe(false)
    expect(gecerliMi({ ...TABAN, calismaNoktasi: null, hukum: null })).toBe(false)
    expect(gecerliMi({ ...TABAN, debiM3h: null })).toBe(false)
    expect(gecerliMi({ ...TABAN, basincPa: null })).toBe(false)
    // debi ve maks_debi: basınç boş olmak zorunda
    for (const y of ['debi', 'maks_debi']) {
      const iyi = { ...TABAN, yontem: y, basincPa: null, calismaNoktasi: null, hat: null, hukum: null }
      expect(gecerliMi(iyi), y).toBe(true)
      expect(gecerliMi({ ...iyi, basincPa: 10 }), `${y} + basınç`).toBe(false)
    }
    // girilmedi: ölçü alanlarının HEPSİ boş
    const bos = { ...TABAN, yontem: 'girilmedi', debiM3h: null, basincPa: null, calismaNoktasi: null, hat: null, hukum: null }
    expect(gecerliMi(bos)).toBe(true)
    expect(gecerliMi({ ...bos, kademe: '3' }), 'kademe girilmedi yönteminde serbest').toBe(true)
    const doluAlanlar = [{ debiM3h: 1 }, { basincPa: 0 }, { calismaNoktasi: { q: 1, p: 1 } }, { hat: { elemanlar: [], emniyetYuzde: 0 } }, { hukum: 'yok' }]
    for (const dolu of doluAlanlar) expect(gecerliMi({ ...bos, ...dolu }), JSON.stringify(dolu)).toBe(false)
  })
})

describe('INV-SECIM-BAGLAMI-2 · hat parçaları KAPALI listeden (DS basinc.ts ELEMAN_PA + kanal)', () => {
  const hatli = (elemanlar: unknown) => ({ ...TABAN, hat: { elemanlar, emniyetYuzde: 15 } })

  it("DS tablosundaki her eleman kimliği ve `kanal` kabul edilir (liste kopyalanmadı, DS'ten türetilir)", () => {
    expect(HAT_PARCA_KIMLIKLERI).toContain('kanal')
    for (const kimlik of Object.keys(ELEMAN_PA)) {
      expect(HAT_PARCA_KIMLIKLERI, kimlik).toContain(kimlik)
      expect(gecerliMi(hatli([kimlik])), kimlik).toBe(true)
    }
    expect(HAT_PARCA_KIMLIKLERI).toHaveLength(Object.keys(ELEMAN_PA).length + 1)
  })

  it("elle yazılmış kabul örnekleri (DS'ten bağımsız): menfez, f7Filtre, davlumbaz, kanal", () => {
    expect(gecerliMi(hatli(['kanal', 'menfez', 'f7Filtre', 'davlumbaz']))).toBe(true)
  })

  it('listede olmayan, büyük harfli, boş ve nesne-prototip adları ret (`in` operatörü tuzağı)', () => {
    for (const kotu of ['sihirliParca', 'MENFEZ', 'Menfez', '', ' menfez', 'constructor', '__proto__', 'toString', 'hasOwnProperty', 7, null]) {
      expect(gecerliMi(hatli([kotu])), String(kotu)).toBe(false)
    }
  })

  it('en çok 32 parça: 32 kabul, 33 ret', () => {
    expect(HAT_EN_COK_PARCA).toBe(32)
    expect(gecerliMi(hatli(Array.from({ length: 32 }, () => 'kanal')))).toBe(true)
    expect(gecerliMi(hatli(Array.from({ length: 33 }, () => 'kanal')))).toBe(false)
  })

})

describe('INV-SECIM-BAGLAMI-2 · boyut: DB CHECK jsonb METİN baytını ölçer (octet_length(selection_context::text) <= 4096)', () => {
  /** Postgres 17.4'te `select octet_length('<kayıt>'::jsonb::text)` ile ölçüldü (14 Aralık 2026); bu testin bağımsız doğruluk kaynağıdır. */
  const TABAN_JSONB_METNI =
    '{"hat": {"elemanlar": ["kanal", "menfez"], "emniyetYuzde": 15}, "hukum": "yeter", "surum": 1, "kademe": "2", "yontem": "egri", ' +
    '"debiM3h": 4200, "basincPa": 180, "kaydedildi": "2026-12-14T11:13:08.123Z", "calismaNoktasi": {"p": 172, "q": 4350}}'
  const EN_KOTU_KAYIT_PG_BAYTI = 2746

  const enUzunParca = [...HAT_PARCA_KIMLIKLERI].sort((a, b) => b.length - a.length)[0] ?? 'kanal'
  const enUzunHukum = [...SECIM_HUKUMLERI].sort((a, b) => b.length - a.length)[0] ?? 'yetmez'
  // 5e-324 (en küçük pozitif çift) jsonb'de 326 karakterdir (eksi işaretiyle 327): kayıtta beş sayı alanı var.
  const kucuk = Number.MIN_VALUE
  const enKotuHat = { elemanlar: Array.from({ length: HAT_EN_COK_PARCA }, () => enUzunParca), emniyetYuzde: -kucuk }
  /** zod'un geçirdiği EN KÖTÜ kayıt: bütün alanlar dolu, en uzun parça × 32, en çok bayt tutan 40 karakterlik kademe (4 baytlık, BMP dışı), en çok hane tutan sayılar. */
  const enKotu: SecimBaglami = {
    surum: 1,
    yontem: 'egri',
    debiM3h: kucuk,
    basincPa: kucuk,
    kademe: '😀'.repeat(KADEME_EN_UZUN),
    calismaNoktasi: { q: -kucuk, p: -kucuk },
    hat: enKotuHat,
    hukum: enUzunHukum,
    kaydedildi: '2026-12-14T11:13:08.123456+03:00',
  }

  it('EMÜLATÖR DOĞRULUĞU: jsonb metni Postgres çıktısıyla birebir (ölçülmüş sabitler)', () => {
    expect(jsonbMetni(TABAN)).toBe(TABAN_JSONB_METNI)
    // Postgres 17.4 ölçümü: bu iki kayıt TABAN'a sayı alanları eklenerek kurulur ve octet_length 1843 ve 1758 verdi.
    const sayilar = (n: number): SecimBaglami => ({
      ...TABAN,
      debiM3h: Math.abs(n),
      basincPa: Math.abs(n),
      calismaNoktasi: { q: -Math.abs(n), p: -Math.abs(n) },
      hat: { elemanlar: [], emniyetYuzde: -Math.abs(n) },
    })
    expect(tamOndalik(5e-324)).toHaveLength(326)
    expect(tamOndalik(-5e-324)).toHaveLength(327)
    expect(tamOndalik(Number.MAX_VALUE)).toHaveLength(309)
    expect(jsonbBayti(sayilar(5e-324))).toBe(1843)
    expect(jsonbBayti(sayilar(Number.MAX_VALUE))).toBe(1758)
    // Üslü yazılan sayılar tam ondalığa açılır.
    expect(tamOndalik(1e21)).toBe('1000000000000000000000')
    expect(tamOndalik(1e-7)).toBe('0.0000001')
    expect(tamOndalik(-1234.5)).toBe('-1234.5')
  })

  it('YAPI KANITI: şemayı geçen EN KÖTÜ kayıt jsonb METİN boyutunda sınırın ALTINDA (2746 bayt, Postgres 17.4 ölçümü)', () => {
    expect(gecerliMi(enKotu)).toBe(true)
    const bayt = jsonbBayti(enKotu)
    expect(bayt).toBe(EN_KOTU_KAYIT_PG_BAYTI)
    expect(bayt).toBeLessThan(KAYIT_BAYT_SINIRI)
    // JSON.stringify ile ölçmek yanıltırdı: aynı kayıt orada çok daha kısa görünür (ayraçlar ve üslü sayılar).
    expect(Buffer.byteLength(JSON.stringify(enKotu), 'utf8')).toBeLessThan(bayt / 2)
  })

  it('rakip adaylar en kötüden uzun DEĞİL: büyük sayılar, 4 baytlık kademe, ters bölü kademe, diğer yöntemler', () => {
    const buyuk = Number.MAX_VALUE
    const adaylar: Array<[string, SecimBaglami]> = [
      ['en büyük çift sayılar', { ...enKotu, debiM3h: buyuk, basincPa: buyuk, calismaNoktasi: { q: -buyuk, p: -buyuk }, hat: { ...enKotuHat, emniyetYuzde: -buyuk } }],
      ['3 baytlık kademe (40 × BMP CJK)', { ...enKotu, kademe: '日'.repeat(KADEME_EN_UZUN) }],
      ['ters bölü kademe (jsonb metninde iki bayta çıkar)', { ...enKotu, kademe: '\\'.repeat(KADEME_EN_UZUN) }],
      ['maks_debi (basınç, çalışma noktası ve hüküm boş)', { ...enKotu, yontem: 'maks_debi', basincPa: null, calismaNoktasi: null, hukum: null }],
      ['en kısa hüküm', { ...enKotu, hukum: 'yok' }],
    ]
    for (const [ad, aday] of adaylar) {
      expect(gecerliMi(aday), ad).toBe(true)
      expect(jsonbBayti(aday), ad).toBeLessThanOrEqual(EN_KOTU_KAYIT_PG_BAYTI)
    }
  })

  it('ORTAK ÖRNEKLER boyutla tutarlı: db:true örnek sınırın İÇİNDE, kural `boyut` örnek sınırın DIŞINDA; sınır çifti tam 4096 ve 4097 bayt', () => {
    for (const o of ORNEKLER) {
      if (o.deger === null) continue
      const bayt = jsonbBayti(o.deger)
      if (o.db) expect(bayt, o.ad).toBeLessThanOrEqual(KAYIT_BAYT_SINIRI)
      if (o.kural === 'boyut') expect(bayt, o.ad).toBeGreaterThan(KAYIT_BAYT_SINIRI)
    }
    const sinirda = ORNEKLER.find((o) => o.ad === 'boyut-tam-4096-bayt')
    const asan = ORNEKLER.find((o) => o.ad === 'boyut-4097-bayt')
    expect([sinirda?.db, sinirda?.zod, asan?.db, asan?.zod]).toEqual([true, false, false, false])
    expect(jsonbBayti(sinirda?.deger)).toBe(KAYIT_BAYT_SINIRI)
    expect(jsonbBayti(asan?.deger)).toBe(KAYIT_BAYT_SINIRI + 1)
  })

  it('ölçü sınırı gerçekten ayırır: 4096 bayttan uzun şişirilmiş kayıt sınırı aşar (zod SIKI nesneyle de reddeder)', () => {
    const sisik = { ...TABAN, yorum: 'x'.repeat(KAYIT_BAYT_SINIRI) }
    expect(gecerliMi(sisik)).toBe(false)
    expect(jsonbBayti(sisik)).toBeGreaterThan(KAYIT_BAYT_SINIRI)
  })
})

describe('INV-SECIM-BAGLAMI-2 · kademe adı karakter kümesi: HTML-özel, kontrol ve eşsiz vekil reddedilir', () => {
  const kademeli = (kademe: unknown) => ({ ...TABAN, kademe })
  const kodNoktasi = (n: number) => `U+${n.toString(16).toUpperCase().padStart(4, '0')}`

  it('HTML-özel altı karakter (< > & " \' ve ters tırnak) her konumda reddedilir', () => {
    expect([...KADEME_HTML_OZEL_KARAKTERLER].sort()).toEqual(['"', '&', "'", '<', '>', '`'])
    for (const c of KADEME_HTML_OZEL_KARAKTERLER) {
      for (const kademe of [c, `${c}2`, `2${c}`, `2${c}3`, `<b>${c}`]) {
        expect(gecerliMi(kademeli(kademe)), JSON.stringify(kademe)).toBe(false)
      }
    }
    expect(gecerliMi(kademeli('2<script>alert(1)</script>'))).toBe(false)
  })

  it('kontrol karakterleri reddedilir: U+0000-U+001F ve U+007F-U+009F, her kod noktası ayrı (NUL dahil)', () => {
    for (let n = 0; n <= 0x9f; n += 1) {
      const ch = String.fromCodePoint(n)
      const kontrol = n <= 0x1f || n >= 0x7f
      expect(gecerliMi(kademeli(`a${ch}b`)), kodNoktasi(n)).toBe(!kontrol && !KADEME_HTML_OZEL_KARAKTERLER.includes(ch))
    }
    // Sınırın hemen dışı kabul: U+00A0 (bölünmez boşluk) ve U+00A1 kontrol değildir.
    for (const n of [0xa0, 0xa1]) expect(gecerliMi(kademeli(`a${String.fromCodePoint(n)}b`)), kodNoktasi(n)).toBe(true)
  })

  it('NUL ve eşsiz vekil: zod reddeder. DB beklentisi: "jsonb GİRİŞİ reddeder" (kısıta hiç ulaşmaz)', () => {
    // Postgres 17.4: '{"k":"a\\u0000b"}'::jsonb → "unsupported Unicode escape sequence"; '{"k":"\\ud800"}'::jsonb ve '\\udc00' → "invalid input
    // syntax for type json". Bu değerler örnek JSON dosyasına KONAMAZ (dosyadan jsonb'ye giren sınama betiği de düşerdi), bu yüzden yalnız burada.
    // Zod geçirseydi PostgREST kalem INSERT'i düşer ve ticari talep kaybolurdu (zod'un kabul ettiği her kayıt DB'den de geçmek zorunda).
    for (const kotu of ['a\u0000b', '\u0000', '\ud800', 'x\udc00', 'a\udc00\ud800b', 'ab\ud83d']) {
      expect(gecerliMi(kademeli(kotu)), JSON.stringify(kotu)).toBe(false)
    }
    // JSON.parse'tan gelen kaçışlı yazım da aynı: Edge gövdeyi JSON.parse ile çözer.
    for (const metin of ['"a\\u0000b"', '"\\ud800"', '"x\\udc00"', '"\\u003c"', '"\\u0060"']) {
      expect(gecerliMi(kademeli(JSON.parse(metin) as unknown)), metin).toBe(false)
    }
  })

  it('geçerli vekil çifti (emoji) ve BMP dışı karakterler kabul; uzunluk KOD NOKTASI sayar (zod 4 ve Postgres char_length aynı: 40 emoji kabul, 41 ret)', () => {
    expect(gecerliMi(kademeli('😀'))).toBe(true)
    expect(gecerliMi(kademeli('2😀3'))).toBe(true)
    expect(gecerliMi(kademeli('😀'.repeat(KADEME_EN_UZUN)))).toBe(true)
    expect(gecerliMi(kademeli('😀'.repeat(KADEME_EN_UZUN + 1)))).toBe(false)
  })

  it('gerçek kademe adları kabul: rakam, harf, boşluk, noktalama ve Türkçe karakter', () => {
    for (const iyi of ['2', 'I', 'III', 'Hız 3', 'Kademe 2', '3. Hız', 'Yüksek (II)', 'ç', 'İ-2 / 3', '日本語', 'a\\b', '2 - 3 %', 'Kademe: 2;']) {
      expect(gecerliMi(kademeli(iyi)), iyi).toBe(true)
    }
  })

  it('kalıp bayrağı u ve sabit durumsuz (test() ardışık çağrıda aynı sonucu verir)', () => {
    expect(KADEME_YASAKLI_KARAKTER_KALIBI.flags).toBe('u')
    expect(KADEME_YASAKLI_KARAKTER_KALIBI.global).toBe(false)
    for (let i = 0; i < 3; i += 1) expect(KADEME_YASAKLI_KARAKTER_KALIBI.test('a<b')).toBe(true)
  })
})

describe('INV-SECIM-BAGLAMI-2 · şema sabitleri = migration CHECK metni', () => {
  const dosyalar = fs.readdirSync(MIGRATION_DIZINI).filter((a) => /^\d{14}_secim_baglami\.sql$/.test(a))
  const ham = dosyalar[0] === undefined ? '' : fs.readFileSync(`${MIGRATION_DIZINI}${dosyalar[0]}`, 'utf8')

  /** `--` satır yorumlarını sıyırır (tek tırnaklı dizgelerin içine dokunmaz) ve boşlukları tek aralığa indirir. BÜYÜK/küçük harf korunur (zaman kalıbı büyük harf taşır). */
  function sadelestir(sql: string): string {
    let cikti = ''
    let i = 0
    while (i < sql.length) {
      const c = sql.charAt(i)
      if (c === '-' && sql.charAt(i + 1) === '-') {
        while (i < sql.length && sql.charAt(i) !== '\n' && sql.charAt(i) !== '\r') i += 1
      } else if (c === "'") {
        let j = i + 1
        while (j < sql.length) {
          if (sql.charAt(j) === "'") {
            if (sql.charAt(j + 1) === "'") {
              j += 2
              continue
            }
            j += 1
            break
          }
          j += 1
        }
        cikti += sql.slice(i, j)
        i = j
      } else {
        cikti += c
        i += 1
      }
    }
    return cikti.replace(/\s+/g, ' ').trim()
  }
  const sql = sadelestir(ham)
  const liste = (govde: string | undefined): string[] => [...(govde ?? '').matchAll(/'([^']+)'/g)].map((m) => m[1] ?? '')

  it('BOŞLUK MUHAFIZI: tek migration dosyası bulundu ve CHECK gövdesi okundu', () => {
    expect(dosyalar).toHaveLength(1)
    expect(sql).toContain('venthub_quote_items_selection_context_check')
  })

  it('yöntem kümesi (sıra dahil) = SECIM_YONTEMLERI', () => {
    expect(liste(/\(selection_context ->> 'yontem'\) in \(([^)]*)\)/.exec(sql)?.[1])).toEqual([...SECIM_YONTEMLERI])
  })

  it('hüküm kümesi (sıra dahil) = SECIM_HUKUMLERI', () => {
    expect(liste(/\(selection_context ->> 'hukum'\) in \(([^)]*)\)/.exec(sql)?.[1])).toEqual([...SECIM_HUKUMLERI])
  })

  it('kademe uzunluk sınırı = KADEME_EN_UZUN (alt sınır 1: boş dize reddedilir)', () => {
    expect(/char_length\(selection_context ->> 'kademe'\) between 1 and (\d+)/.exec(sql)?.[1]).toBe(String(KADEME_EN_UZUN))
  })

  it("zaman damgası kalıbı SQL'de ve TS'te karakter karakter AYNI", () => {
    expect(/\(selection_context ->> 'kaydedildi'\) ~ '([^']*)'/.exec(sql)?.[1]).toBe(KAYDEDILDI_KALIBI.source)
  })

  it('sürüm ve boyut sınırı = SECIM_BAGLAMI_SURUMU ve KAYIT_BAYT_SINIRI; boyut ölçüsü jsonb METNİNİN baytıdır (pg_column_size değil)', () => {
    expect(/\(selection_context -> 'surum'\) is not distinct from '(\d+)'::jsonb/.exec(sql)?.[1]).toBe(String(SECIM_BAGLAMI_SURUMU))
    expect(/octet_length\(selection_context::text\) <= (\d+)/.exec(sql)?.[1]).toBe(String(KAYIT_BAYT_SINIRI))
    // pg_column_size saklama biçimini ölçer (sıkıştırma ve TOAST'a bağlı): aynı kayıt için tutarlı sayı vermez.
    expect(sql).not.toContain('pg_column_size')
  })

  describe('kademe karakter sınıfı: SQL kalıbı = HTML-özel altı + açık kontrol aralığı; davranışı zod ile hizalı', () => {
    /** SQL dizge hâli (`''` = bir tek tırnak) ve JS RegExp hâli. Kalıp ARE ile JS'te aynı yazılır: yalnız bracket, \xHH ve düz karakter içerir. */
    const sqlSinifi = /\(selection_context ->> 'kademe'\) !~ '((?:[^']|'')*)'/.exec(sql)?.[1] ?? ''
    const sqlRegex = new RegExp(sqlSinifi.replaceAll("''", "'"))
    const kademeli = (kademe: string) => ({ ...TABAN, kademe })

    it('BOŞLUK MUHAFIZI: kalıp bulundu', () => {
      expect(sqlSinifi.length).toBeGreaterThan(10)
    })

    it('kalıp = KADEME_HTML_OZEL_KARAKTERLER + açık aralık; [:cntrl:] DEĞİL (yerel ayara bağlı: ICU ve glibc farklı karar verir)', () => {
      expect(sqlSinifi).toBe(`[${KADEME_HTML_OZEL_KARAKTERLER.replaceAll("'", "''")}\\x01-\\x1f\\x7f-\\x9f]`)
      expect(sql).not.toContain('[:cntrl:]')
    })

    it('⭐zod reddettiği ⊇ DB reddettiği: U+0000-U+02FF her kod noktasında iki karar aynı (tek fark NUL: jsonb girişinde zaten düşer)', () => {
      for (let n = 0; n <= 0x2ff; n += 1) {
        const ch = String.fromCodePoint(n)
        const dbReddeder = sqlRegex.test(`a${ch}b`)
        const zodReddeder = !gecerliMi(kademeli(`a${ch}b`))
        if (n === 0) {
          expect(dbReddeder, 'NUL kısıta ulaşmaz').toBe(false)
          expect(zodReddeder, 'NUL zod reddeder').toBe(true)
        } else {
          expect(zodReddeder, `U+${n.toString(16).toUpperCase().padStart(4, '0')}`).toBe(dbReddeder)
        }
      }
    })

    it('DB sınıfı yerel ayara bağlı olmadığından U+2028, biçim karakterleri ve NBSP her ortamda aynı karar: kısıtta GEÇER, zod da geçirir', () => {
      for (const ch of [' ', ' ', '­', '​', ' ']) {
        expect(sqlRegex.test(`a${ch}b`), JSON.stringify(ch)).toBe(false)
        expect(gecerliMi(kademeli(`a${ch}b`)), JSON.stringify(ch)).toBe(true)
      }
    })
  })
})
