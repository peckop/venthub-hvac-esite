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

  it('YAPI KANITI: şemayı geçen EN KÖTÜ kayıt (en uzun parça × 32, en uzun kademe, en büyük sayılar) boyut sınırının yarısının altında', () => {
    // DB CHECK boyutu pg_column_size <= 4096 ile keser; zod'un geçirdiği hiçbir kayıt buna takılamaz (aksi hâlde Edge-geçerli kayıt teklifi düşürürdü).
    const enUzun = [...HAT_PARCA_KIMLIKLERI].sort((a, b) => b.length - a.length)[0] ?? 'kanal'
    const buyuk = Number.MAX_VALUE
    const enKotu: SecimBaglami = {
      surum: 1,
      yontem: 'egri',
      debiM3h: buyuk,
      basincPa: buyuk,
      kademe: 'ç'.repeat(KADEME_EN_UZUN),
      calismaNoktasi: { q: -buyuk, p: -buyuk },
      hat: { elemanlar: Array.from({ length: HAT_EN_COK_PARCA }, () => enUzun), emniyetYuzde: -buyuk },
      hukum: 'yetmez',
      kaydedildi: '2026-12-14T11:13:08.123456+03:00',
    }
    expect(gecerliMi(enKotu)).toBe(true)
    expect(Buffer.byteLength(JSON.stringify(enKotu), 'utf8')).toBeLessThan(KAYIT_BAYT_SINIRI / 2)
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

  it('sürüm ve boyut sınırı = SECIM_BAGLAMI_SURUMU ve KAYIT_BAYT_SINIRI', () => {
    expect(/\(selection_context -> 'surum'\) is not distinct from '(\d+)'::jsonb/.exec(sql)?.[1]).toBe(String(SECIM_BAGLAMI_SURUMU))
    expect(/pg_column_size\(selection_context\) <= (\d+)/.exec(sql)?.[1]).toBe(String(KAYIT_BAYT_SINIRI))
  })
})
